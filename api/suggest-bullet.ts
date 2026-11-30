import {
  BULLET_THINKING_CONFIG,
  bulletUsesApproximateAnswerNumber,
  GEMINI_MODEL,
  getGeminiClient,
  SUGGEST_BULLET_RESPONSE_SCHEMA,
  SUGGEST_BULLET_SYSTEM_INSTRUCTION,
  withTimeout,
} from './_lib/gemini.js';
import {
  enforceApiSecurity,
  exceedsMaxChars,
  MAX_ELEMENT_ANSWER_CHARS,
  MAX_LABEL_CHARS,
  SecurityRequest,
  SecurityResponse,
} from './_lib/security.js';

interface SuggestBulletRequestBody {
  projectTitle?: string;
  roleAtTime?: string;
  hiddenNameLabels?: string[];
  pastedNotes?: string;
  verb?: string;
  bulletType?: string;
  currentText?: string;
  what?: string;
  how?: string;
  result?: string;
  answers?: {
    goal?: string;
    problem?: string;
    role?: string;
    decisions?: string;
    what_you_did?: string;
    result?: string;
  };
  statuses?: {
    goal?: string;
    problem?: string;
    role?: string;
    decisions?: string;
    what_you_did?: string;
    result?: string;
  };
}

export interface SuggestBulletGeminiResponse {
  bullet: string;
  sources: string[];
  has_estimate: boolean;
}

export default async function handler(
  req: SecurityRequest,
  res: SecurityResponse,
) {
  if (!enforceApiSecurity(req, res)) {
    return;
  }

  const body = (req.body ?? {}) as SuggestBulletRequestBody;
  if (!body.answers || typeof body.answers !== 'object') {
    res.status(400).json({ error: 'Missing user answers payload' });
    return;
  }

  const { answers, statuses } = body;
  const pastedNotes =
    typeof body.pastedNotes === 'string' ? body.pastedNotes.trim().slice(0, 1000) : '';
  const hiddenNameLabels = Array.isArray(body.hiddenNameLabels)
    ? body.hiddenNameLabels
        .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
        .map((l) => l.trim().slice(0, MAX_LABEL_CHARS))
        .slice(0, 6)
    : [];

  if (
    exceedsMaxChars(body.projectTitle, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.roleAtTime, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.pastedNotes, MAX_ELEMENT_ANSWER_CHARS) ||
    exceedsMaxChars(body.verb, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.bulletType, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.currentText, 1000) ||
    exceedsMaxChars(body.what, 1000) ||
    exceedsMaxChars(body.how, 1000) ||
    exceedsMaxChars(body.result, 1000) ||
    exceedsMaxChars(answers.goal, MAX_ELEMENT_ANSWER_CHARS) ||
    exceedsMaxChars(answers.problem, MAX_ELEMENT_ANSWER_CHARS) ||
    exceedsMaxChars(answers.role, MAX_ELEMENT_ANSWER_CHARS) ||
    exceedsMaxChars(answers.decisions, MAX_ELEMENT_ANSWER_CHARS) ||
    exceedsMaxChars(answers.what_you_did, MAX_ELEMENT_ANSWER_CHARS) ||
    exceedsMaxChars(answers.result, MAX_ELEMENT_ANSWER_CHARS)
  ) {
    res.status(413).json({ error: 'Request field exceeds allowed length' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    console.error('[api/suggest-bullet] GEMINI_API_KEY is not configured');
    res.status(503).json({ error: 'AI unavailable' });
    return;
  }

  const bulletFocusInstruction =
    body.bulletType === 'decision'
      ? 'Focus: "decision" bullet from decisions (one grammatical sentence: past-tense action verb + the choice made + the specific evidence or reason the user gave, linked cleanly with ", which showed" or "because" — e.g. "after reviewing ticket data with the support lead, which showed most applicants only needed their status" — never replace a stated reason with a generic benefit).'
      : body.bulletType === 'ownership'
        ? 'Focus: "ownership" bullet from role + what_you_did (past-tense action verb + what they owned in outcome-level terms + scope or collaborators).'
        : 'Focus: "result" bullet from what_you_did + result (past-tense action verb + outcome-level deliverable described by its purpose for users + hidden-name label for whom if present + specific result linked with a cause word like "reducing", "cutting", "increasing", or "so that"; if result is missing, end after what was delivered).';

  const verbValue = typeof body.verb === 'string' ? body.verb.trim() : '';
  const currentDraft = (body.currentText || body.what || '').trim();
  const prompt = [
    body.projectTitle?.trim() ? `Project title: ${body.projectTitle.trim()}` : '',
    body.roleAtTime?.trim() ? `User's role title: ${body.roleAtTime.trim()}` : '',
    hiddenNameLabels.length > 0
      ? `Hidden-name client/organization label(s) to use for "for whom" where helpful: ${hiddenNameLabels.join(', ')}`
      : '',
    bulletFocusInstruction,
    '',
    'Current bullet draft (rewrite cleanly into ONE grammatical sentence under 30 words with no semicolons):',
    verbValue ? `- Action verb hint: ${verbValue}` : '- Action verb: choose a strong past-tense verb from the user answers',
    currentDraft ? `- Current text: ${currentDraft}` : '- Current text: (empty — write from the relevant answers below)',
    body.how ? `- How: ${body.how}` : '',
    body.result ? `- Result: ${body.result}` : '',
    '',
    pastedNotes
      ? `User's original resume line (their own words; facts here, including team size and "led", may be used): ${pastedNotes}`
      : '',
    pastedNotes
      ? "User's project answers (use ONLY words, facts, and numbers from these and the original resume line):"
      : "User's project answers (use ONLY words, facts, and numbers from these):",
    `- what_you_did: ${answers.what_you_did?.trim() || '(missing)'}`,
    `- decisions: ${answers.decisions?.trim() || '(missing)'}`,
    `- result: ${answers.result?.trim() || '(missing)'}`,
    answers.role?.trim() ? `- role: ${answers.role.trim()}` : '',
    answers.goal?.trim() ? `- goal: ${answers.goal.trim()}` : '',
    answers.problem?.trim() ? `- problem: ${answers.problem.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction: SUGGEST_BULLET_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: SUGGEST_BULLET_RESPONSE_SCHEMA,
          thinkingConfig: BULLET_THINKING_CONFIG,
        },
      }),
      11500,
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      console.error('[api/suggest-bullet] Empty response from Gemini');
      res.status(502).json({ error: 'AI unavailable' });
      return;
    }

    const parsed = JSON.parse(rawText) as Partial<SuggestBulletGeminiResponse>;
    if (typeof parsed.bullet !== 'string' || !parsed.bullet.trim()) {
      console.error('[api/suggest-bullet] Invalid JSON from Gemini:', rawText);
      res.status(502).json({ error: 'AI unavailable' });
      return;
    }

    const rawBullet = parsed.bullet.trim();
    const hadEstimateTag = /\(estimate\)\s*$/i.test(rawBullet);
    const cleanedBullet = rawBullet.replace(/\s*\(estimate\)\s*$/i, '').trim();
    const validSources = Array.isArray(parsed.sources)
      ? parsed.sources.filter((s): s is string => typeof s === 'string')
      : [];
    const hasEstimate =
      Boolean(parsed.has_estimate) ||
      hadEstimateTag ||
      bulletUsesApproximateAnswerNumber(cleanedBullet, answers, statuses);

    res.status(200).json({
      bullet: cleanedBullet,
      sources: validSources,
      has_estimate: hasEstimate,
    });
  } catch (err) {
    console.error('[api/suggest-bullet] Gemini error:', err);
    res.status(504).json({ error: 'AI unavailable' });
  }
}
