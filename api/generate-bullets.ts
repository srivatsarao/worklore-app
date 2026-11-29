import {
  GEMINI_MODEL,
  GENERATE_BULLETS_RESPONSE_SCHEMA,
  GENERATE_BULLETS_SYSTEM_INSTRUCTION,
  getGeminiClient,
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

interface GenerateBulletsRequestBody {
  projectTitle?: string;
  roleAtTime?: string;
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

export interface GeneratedBulletItem {
  type: 'result' | 'decision' | 'ownership';
  text: string;
  sources: string[];
  has_estimate: boolean;
}

export interface GenerateBulletsResponse {
  bullets: GeneratedBulletItem[];
}

export default async function handler(
  req: SecurityRequest,
  res: SecurityResponse,
) {
  if (!enforceApiSecurity(req, res)) {
    return;
  }

  const body = (req.body ?? {}) as GenerateBulletsRequestBody;
  if (!body.answers || typeof body.answers !== 'object') {
    res.status(400).json({ error: 'Missing user answers payload' });
    return;
  }

  const { answers, statuses } = body;

  if (
    exceedsMaxChars(body.projectTitle, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.roleAtTime, MAX_LABEL_CHARS) ||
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
    console.error('[api/generate-bullets] GEMINI_API_KEY is not configured');
    res.status(503).json({ error: 'AI unavailable' });
    return;
  }

  const formatEntry = (
    key: keyof NonNullable<GenerateBulletsRequestBody['answers']>,
    label: string,
  ) => {
    const status = statuses?.[key] ?? (answers[key]?.trim() ? 'covered' : 'missing');
    const text = status === 'missing' ? '' : (answers[key] ?? '').trim();
    return `- ${label} (${status}): ${text || '(missing)'}`;
  };

  const prompt = [
    body.projectTitle?.trim() ? `Project title: ${body.projectTitle.trim()}` : '',
    body.roleAtTime?.trim() ? `User's role title: ${body.roleAtTime.trim()}` : '',
    '',
    'Merged user answers by element (use ONLY facts, numbers, tools, and domain context from these):',
    formatEntry('goal', 'goal'),
    formatEntry('problem', 'problem'),
    formatEntry('role', 'role'),
    formatEntry('decisions', 'decisions'),
    formatEntry('what_you_did', 'what_you_did'),
    formatEntry('result', 'result'),
    '',
    'Write exactly 3 bullets in this exact order:',
    '1. type "result": from what_you_did + result (action verb + what was built or done + result; include brief domain context like industry if in the answers; if result is missing, end after what was done).',
    '2. type "decision": from decisions (action verb + the choice made + why; if decisions is missing, return empty text "").',
    '3. type "ownership": from role + what_you_did (action verb + what they owned + scope or context; if role is missing, return empty text "").',
    'Never fill a missing gap. Prefer specific numbers or before-and-after wording from result.',
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction: GENERATE_BULLETS_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: GENERATE_BULLETS_RESPONSE_SCHEMA,
        },
      }),
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      console.error('[api/generate-bullets] Empty response from Gemini');
      res.status(502).json({ error: 'AI unavailable' });
      return;
    }

    const parsed = JSON.parse(rawText) as Partial<GenerateBulletsResponse>;
    if (!Array.isArray(parsed.bullets)) {
      console.error('[api/generate-bullets] Invalid JSON from Gemini:', rawText);
      res.status(502).json({ error: 'AI unavailable' });
      return;
    }

    const expectedOrder: Array<'result' | 'decision' | 'ownership'> = [
      'result',
      'decision',
      'ownership',
    ];

    const normalized: GeneratedBulletItem[] = expectedOrder.map((type, idx) => {
      const matched =
        parsed.bullets?.find((b) => b && b.type === type) ??
        parsed.bullets?.[idx];
      const text =
        matched && typeof matched.text === 'string' ? matched.text.trim() : '';
      const sources =
        matched && Array.isArray(matched.sources)
          ? matched.sources.filter((s): s is string => typeof s === 'string')
          : [];
      const hasEstimate = Boolean(matched?.has_estimate);
      return {
        type,
        text,
        sources,
        has_estimate: hasEstimate,
      };
    });

    res.status(200).json({ bullets: normalized });
  } catch (err) {
    console.error('[api/generate-bullets] Gemini error:', err);
    res.status(504).json({ error: 'AI unavailable' });
  }
}
