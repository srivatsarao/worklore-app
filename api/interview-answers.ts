import {
  BULLET_THINKING_CONFIG,
  GEMINI_MODEL,
  getGeminiClient,
  INTERVIEW_ANSWERS_RESPONSE_SCHEMA,
  INTERVIEW_ANSWERS_SYSTEM_INSTRUCTION,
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

type AnswerKey = 'goal' | 'problem' | 'role' | 'decisions' | 'what_you_did' | 'result';

const ANSWER_KEYS: AnswerKey[] = [
  'goal',
  'problem',
  'role',
  'decisions',
  'what_you_did',
  'result',
];

interface InterviewAnswersRequestBody {
  projectTitle?: string;
  roleAtTime?: string;
  hiddenNameLabels?: string[];
  pastedNotes?: string;
  answers?: Partial<Record<AnswerKey, string>>;
  statuses?: Partial<Record<AnswerKey, string>>;
}

export interface InterviewAnswerPart {
  label: 'Situation' | 'Task' | 'Action' | 'Result';
  text: string;
  source: string;
}

export interface InterviewAnswerItem {
  question: string;
  answer: string;
  sources: string[];
  parts: InterviewAnswerPart[];
}

const STAR_LABELS: InterviewAnswerPart['label'][] = ['Situation', 'Task', 'Action', 'Result'];

export default async function handler(
  req: SecurityRequest,
  res: SecurityResponse,
) {
  if (!enforceApiSecurity(req, res)) {
    return;
  }

  const body = (req.body ?? {}) as InterviewAnswersRequestBody;
  if (!body.answers || typeof body.answers !== 'object') {
    res.status(400).json({ error: 'Missing user answers payload' });
    return;
  }

  const { answers, statuses } = body;

  if (
    exceedsMaxChars(body.projectTitle, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.roleAtTime, MAX_LABEL_CHARS) ||
    exceedsMaxChars(body.pastedNotes, MAX_ELEMENT_ANSWER_CHARS) ||
    ANSWER_KEYS.some((key) => exceedsMaxChars(answers[key], MAX_ELEMENT_ANSWER_CHARS))
  ) {
    res.status(413).json({ error: 'Request field exceeds allowed length' });
    return;
  }

  const pastedNotes =
    typeof body.pastedNotes === 'string' ? body.pastedNotes.trim().slice(0, 1000) : '';
  const hiddenNameLabels = Array.isArray(body.hiddenNameLabels)
    ? body.hiddenNameLabels
        .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
        .map((l) => l.trim().slice(0, MAX_LABEL_CHARS))
        .slice(0, 6)
    : [];

  const covered = ANSWER_KEYS.filter((key) => {
    const status = statuses?.[key];
    return status !== 'missing' && (answers[key] ?? '').trim().length > 0;
  });
  if (covered.length < 2) {
    res.status(422).json({ error: 'Not enough answers yet' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    console.error('[api/interview-answers] GEMINI_API_KEY is not configured');
    res.status(503).json({ error: 'AI unavailable' });
    return;
  }

  const formatEntry = (key: AnswerKey) => {
    const status = statuses?.[key] ?? (answers[key]?.trim() ? 'covered' : 'missing');
    const text = status === 'missing' ? '' : (answers[key] ?? '').trim();
    return `- ${key} (${status}): ${text || '(missing)'}`;
  };

  const prompt = [
    body.projectTitle?.trim() ? `Project title: ${body.projectTitle.trim()}` : '',
    body.roleAtTime?.trim() ? `User's role title: ${body.roleAtTime.trim()}` : '',
    hiddenNameLabels.length > 0
      ? `Hidden-name label(s) to use instead of real names: ${hiddenNameLabels.join(', ')}`
      : '',
    pastedNotes
      ? `User's original resume line (their own words; facts here may be used):\n${pastedNotes}`
      : '',
    'User answers by part (use ONLY these facts):',
    ...ANSWER_KEYS.map(formatEntry),
    '',
    'Write exactly 3 interview answers, each for a different question.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction: INTERVIEW_ANSWERS_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: INTERVIEW_ANSWERS_RESPONSE_SCHEMA,
          thinkingConfig: BULLET_THINKING_CONFIG,
        },
      }),
      25000,
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      console.error('[api/interview-answers] Empty response from Gemini');
      res.status(502).json({ error: 'AI unavailable' });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      answers?: Array<{ question?: unknown; parts?: Array<Partial<InterviewAnswerPart>> }>;
    };
    if (!Array.isArray(parsed.answers)) {
      console.error('[api/interview-answers] Invalid JSON from Gemini');
      res.status(502).json({ error: 'AI unavailable' });
      return;
    }

    const normalized: InterviewAnswerItem[] = parsed.answers
      .slice(0, 3)
      .map((item) => {
        const rawParts = Array.isArray(item?.parts) ? item.parts : [];
        const parts: InterviewAnswerPart[] = STAR_LABELS.map((label) => {
          const match = rawParts.find((p) => p && p.label === label);
          return {
            label,
            text: typeof match?.text === 'string' ? match.text.trim() : '',
            source: typeof match?.source === 'string' ? match.source.trim() : '',
          };
        }).filter((p) => p.text);
        return {
          question: typeof item?.question === 'string' ? item.question.trim() : '',
          answer: parts.map((p) => p.text).join(' '),
          sources: Array.from(new Set(parts.map((p) => p.source).filter(Boolean))),
          parts,
        };
      })
      .filter((item) => item.question && item.parts.length >= 3);

    res.status(200).json({ answers: normalized });
  } catch (err) {
    console.error('[api/interview-answers] Gemini error:', err);
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : undefined;
    const isTimeout = err instanceof Error && /timed out/i.test(err.message);
    if (status === 429) {
      res.status(429).json({ error: 'AI rate limited' });
    } else if (isTimeout) {
      res.status(504).json({ error: 'AI timed out' });
    } else {
      res.status(502).json({ error: 'AI unavailable' });
    }
  }
}
