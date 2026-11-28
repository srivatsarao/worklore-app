import {
  GEMINI_MODEL,
  getGeminiClient,
  INTERVIEW_RESPONSE_SCHEMA,
  logAiRequest,
  INTERVIEW_SYSTEM_INSTRUCTION,
  withTimeout,
} from './_lib/gemini.js';

interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
}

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
  earlierAnswers?: EarlierAnswerPayload[];
}

export interface InterviewGeminiResponse {
  status: 'covered' | 'estimate' | 'missing';
  detail_recovered: boolean;
  follow_up: string | null;
  move_on: boolean;
  reason: string;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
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

  const gemini = getGeminiClient();
  if (!gemini) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured' });
    return;
  }
  const { ai, observabilityContext, posthog } = gemini;
  const requestStartedAt = Date.now();
  let outcome: 'succeeded' | 'failed' = 'failed';

  const followUpCount =
    typeof body.followUpCount === 'number' && Number.isFinite(body.followUpCount)
      ? body.followUpCount
      : 0;

  const earlierContext = Array.isArray(body.earlierAnswers)
    ? body.earlierAnswers
        .filter((item) => item && typeof item.answer === 'string' && item.answer.trim())
        .map((item) => `- ${item.label} (${item.status}): ${item.answer.trim()}`)
        .join('\n')
    : '';

  const prompt = [
    `Project: ${(body.projectTitle ?? '').slice(0, 120)}`,
    `Role at the time: ${(body.roleAtTime ?? '').slice(0, 100)}`,
    `Current story element: ${body.currentElementLabel} (previous status: ${body.previousStatus ?? 'missing'})`,
    `Follow-ups already asked for this element: ${followUpCount} of 2 maximum`,
    `Question asked: ${body.questionAsked}`,
    `User's latest answer: ${body.userAnswer.slice(0, 2000)}`,
    body.combinedAnswer && body.combinedAnswer !== body.userAnswer
      ? `Combined answer for this element so far: ${body.combinedAnswer.slice(0, 2500)}`
      : '',
    earlierContext ? `Earlier answers for context:\n${earlierContext}` : 'Earlier answers for context: None yet.',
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
        ...observabilityContext,
      }),
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response from Gemini' });
      return;
    }

    const parsed = JSON.parse(rawText) as Partial<InterviewGeminiResponse>;
    const validStatus =
      parsed.status === 'covered' ||
      parsed.status === 'estimate' ||
      parsed.status === 'missing'
        ? parsed.status
        : null;

    if (!validStatus || typeof parsed.move_on !== 'boolean') {
      res.status(502).json({ error: 'Invalid JSON schema from Gemini' });
      return;
    }

    const rawFollowUp =
      typeof parsed.follow_up === 'string' &&
      parsed.follow_up.trim() !== '' &&
      parsed.follow_up.trim().toLowerCase() !== 'null'
        ? parsed.follow_up.trim()
        : null;

    // Enforce maximum 2 follow-ups per element
    const reachedMaxFollowUps = followUpCount >= 2;
    const moveOn = reachedMaxFollowUps ? true : parsed.move_on;
    const followUp = moveOn ? null : rawFollowUp;

    const normalized: InterviewGeminiResponse = {
      status: validStatus,
      detail_recovered: Boolean(parsed.detail_recovered),
      follow_up: followUp,
      move_on: moveOn || followUp === null,
      reason: typeof parsed.reason === 'string' ? parsed.reason.trim() : '',
    };

    outcome = 'succeeded';
    res.status(200).json(normalized);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    res.status(504).json({ error: message });
  } finally {
    logAiRequest(posthog, 'interview', outcome, Date.now() - requestStartedAt);
    await posthog?.shutdown(3000).catch(() => {});
  }
}
