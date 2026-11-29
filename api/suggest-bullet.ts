import {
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
}

export interface SuggestBulletGeminiResponse {
  bullet: string;
  sources: string[];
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

  const { answers } = body;

  if (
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

  const verbValue = typeof body.verb === 'string' ? body.verb.trim() : '';
  const prompt = [
    body.bulletType ? `Bullet focus: ${body.bulletType}` : '',
    'Current bullet draft:',
    verbValue ? `- Action verb: ${verbValue}` : '- Action verb: (choose from verbs used in answers)',
    body.currentText ? `- Draft text: ${body.currentText}` : '',
    body.what ? `- What: ${body.what}` : '',
    body.how ? `- How: ${body.how}` : '',
    body.result ? `- Result: ${body.result}` : '',
    '',
    "User's project answers (use ONLY words, facts, and numbers from these):",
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
        },
      }),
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

    const validSources = Array.isArray(parsed.sources)
      ? parsed.sources.filter((s): s is string => typeof s === 'string')
      : [];

    res.status(200).json({
      bullet: parsed.bullet.trim(),
      sources: validSources,
    });
  } catch (err) {
    console.error('[api/suggest-bullet] Gemini error:', err);
    res.status(504).json({ error: 'AI unavailable' });
  }
}
