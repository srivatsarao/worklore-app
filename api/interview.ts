import {
  GEMINI_MODEL,
  getGeminiClient,
  INTERVIEW_RESPONSE_SCHEMA,
  INTERVIEW_SYSTEM_INSTRUCTION,
  withTimeout,
} from './_lib/gemini.js';
import {
  enforceApiSecurity,
  exceedsMaxChars,
  MAX_EARLIER_ANSWER_CHARS,
  MAX_EARLIER_ANSWERS_COUNT,
  MAX_ELEMENT_ANSWER_CHARS,
  MAX_LABEL_CHARS,
  SecurityRequest,
  SecurityResponse,
} from './_lib/security.js';

interface EarlierAnswerPayload {
  key: string;
  label: string;
  status: string;
  answer: string;
}

interface InterviewRequestBody {
  projectTitle?: string;
  roleAtTime?: string;
  currentElementKey?: string;
  currentElementLabel?: string;
  questionAsked?: string;
  userAnswer?: string;
  combinedAnswer?: string;
  previousStatus?: string;
  followUpCount?: number;
  maxFollowUps?: number;
  earlierAnswers?: EarlierAnswerPayload[];
}

export interface InterviewGeminiResponse {
  status: 'covered' | 'rough' | 'missing';
  detail_recovered: boolean;
  follow_up: string | null;
  move_on: boolean;
  reason: string;
}

export default async function handler(
  req: SecurityRequest,
  res: SecurityResponse,
) {
  if (!enforceApiSecurity(req, res)) {
    return;
  }

  const body = (req.body ?? {}) as InterviewRequestBody;
  if (
    typeof body.currentElementLabel !== 'string' ||
    typeof body.questionAsked !== 'string' ||
    typeof body.userAnswer !== 'string'
  ) {
    res.status(400).json({ error: 'Invalid interview request payload' });
    return;
  }

  if (
    exceedsMaxChars(body.projectTitle, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.roleAtTime, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.currentElementKey, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.currentElementLabel, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.questionAsked, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.previousStatus, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.userAnswer, MAX_ELEMENT_ANSWER_CHARS) ||
    exceedsMaxChars(body.combinedAnswer, MAX_ELEMENT_ANSWER_CHARS * 2)
  ) {
    res.status(413).json({ error: 'Request field exceeds allowed length' });
    return;
  }

  if (Array.isArray(body.earlierAnswers)) {
    if (body.earlierAnswers.length > MAX_EARLIER_ANSWERS_COUNT) {
      res.status(413).json({ error: 'Too many earlier answers' });
      return;
    }
    for (const item of body.earlierAnswers) {
      if (
        !item ||
        exceedsMaxChars(item.key, MAX_LABEL_CHARS) ||
        exceedsMaxChars(item.label, MAX_LABEL_CHARS) ||
        exceedsMaxChars(item.status, MAX_LABEL_CHARS) ||
        exceedsMaxChars(item.answer, MAX_EARLIER_ANSWER_CHARS)
      ) {
        res.status(413).json({ error: 'Earlier answer exceeds allowed length' });
        return;
      }
    }
  }

  const ai = getGeminiClient();
  if (!ai) {
    console.error('[api/interview] GEMINI_API_KEY is not configured');
    res.status(503).json({ error: 'AI unavailable' });
    return;
  }

  const followUpCount =
    typeof body.followUpCount === 'number' && Number.isFinite(body.followUpCount)
      ? body.followUpCount
      : 0;

  // Per-part follow-up budget from the client (stopping rule), clamped to 0..2
  const maxFollowUps =
    typeof body.maxFollowUps === 'number' && Number.isFinite(body.maxFollowUps)
      ? Math.max(0, Math.min(2, Math.floor(body.maxFollowUps)))
      : 2;

  const earlierContext = Array.isArray(body.earlierAnswers)
    ? body.earlierAnswers
        .filter((item) => item && typeof item.answer === 'string' && item.answer.trim())
        .map((item) => `- ${item.label} (${item.status}): ${item.answer.trim()}`)
        .join('\n')
    : '';

  const isResultElement = body.currentElementKey === 'result';
  const statusRuleLine = isResultElement
    ? 'Status rule: For Result, mark status "rough" if the outcome relies on approximate numbers ("about", "around", "roughly", "approximately", "~") or is a rough estimate.'
    : 'Status rule: This is NOT the Result element. A complete answer is status "covered" even if it contains approximate numbers ("about", "around", "roughly", "~"). Mark "rough" ONLY if the user explicitly marked it as a rough idea or the answer is genuinely partial or uncertain.';

  const prompt = [
    `Project: ${(body.projectTitle ?? '').slice(0, 120)}`,
    `Role at the time: ${(body.roleAtTime ?? '').slice(0, 100)}`,
    `Current story element: ${body.currentElementLabel} (previous status: ${body.previousStatus ?? 'missing'})`,
    `Follow-ups already asked for this element: ${followUpCount} of ${maxFollowUps} maximum`,
    followUpCount >= maxFollowUps
      ? 'No follow-ups left for this element: set move_on to true and follow_up to null.'
      : '',
    `Constraint: Any follow-up must stay strictly on "${body.currentElementLabel}" — never ask about another element. If "${body.currentElementLabel}" is already clear or covered, set move_on to true and follow_up to null.`,
    statusRuleLine,
    `Question asked: ${body.questionAsked}`,
    `User's latest answer: ${body.userAnswer}`,
    body.combinedAnswer && body.combinedAnswer !== body.userAnswer
      ? `Combined answer for this element so far: ${body.combinedAnswer}`
      : '',
    earlierContext
      ? `Earlier answers for context:\n${earlierContext}`
      : 'Earlier answers for context: None yet.',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction: INTERVIEW_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: INTERVIEW_RESPONSE_SCHEMA,
        },
      }),
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      console.error('[api/interview] Empty response from Gemini');
      res.status(502).json({ error: 'AI unavailable' });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      status?: string;
      detail_recovered?: boolean;
      follow_up?: string | null;
      move_on?: boolean;
      reason?: string;
    };

    const normalizedStatus =
      parsed.status === 'covered'
        ? 'covered'
        : parsed.status === 'rough' || parsed.status === 'estimate'
          ? 'rough'
          : parsed.status === 'missing'
            ? 'missing'
            : null;

    if (!normalizedStatus || typeof parsed.move_on !== 'boolean') {
      console.error('[api/interview] Invalid JSON schema from Gemini:', rawText);
      res.status(502).json({ error: 'AI unavailable' });
      return;
    }

    const rawFollowUp =
      typeof parsed.follow_up === 'string' &&
      parsed.follow_up.trim() !== '' &&
      parsed.follow_up.trim().toLowerCase() !== 'null'
        ? parsed.follow_up.trim()
        : null;

    const reasonText =
      typeof parsed.reason === 'string' ? parsed.reason.trim() : '';

    // If the AI's reason says the answer is clear or covered (and does not flag a gap),
    // force move_on to true and suppress any unnecessary follow-up.
    const reasonIndicatesClearOrCovered =
      reasonText.length > 0 &&
      /\b(?:clear|clearly|covered|sufficient|sufficiently|complete|completed|well[- ]covered|enough detail)\b/i.test(
        reasonText,
      ) &&
      !/\b(?:not clear|isn't clear|is not clear|unclear|not covered|isn't covered|is not covered|not fully|partially|incomplete|missing|lacks|lacking|needs more|still needs|too vague|vague|doesn't say|does not say|doesn't specify|does not specify|no specific|no metric|no number|without a number|could be more specific|would help to know)\b/i.test(
        reasonText,
      );

    // Enforce the per-element follow-up budget and move on if reason indicates clear/covered
    const reachedMaxFollowUps = followUpCount >= maxFollowUps;
    const moveOn =
      reachedMaxFollowUps || reasonIndicatesClearOrCovered
        ? true
        : parsed.move_on;
    const followUp = moveOn ? null : rawFollowUp;

    const normalized: InterviewGeminiResponse = {
      status: normalizedStatus,
      detail_recovered: Boolean(parsed.detail_recovered),
      follow_up: followUp,
      move_on: moveOn || followUp === null,
      reason: reasonText,
    };

    res.status(200).json(normalized);
  } catch (err) {
    console.error('[api/interview] Gemini error:', err);
    res.status(504).json({ error: 'AI unavailable' });
  }
}
