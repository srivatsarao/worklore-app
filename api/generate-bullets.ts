import {
  BULLET_THINKING_CONFIG,
  bulletUsesApproximateAnswerNumber,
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
  hiddenNameLabels?: string[];
  pastedNotes?: string;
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
    hiddenNameLabels.length > 0
      ? `Hidden-name client/organization label(s) to use for "for whom" where helpful: ${hiddenNameLabels.join(', ')}`
      : '',
    pastedNotes
      ? `User's original resume line (their own words; every fact here is theirs and may be used, including team size and verbs like "led"):\n${pastedNotes}`
      : '',
    '',
    pastedNotes
      ? 'Merged user answers by element (use ONLY facts, numbers, tools, and domain context from these and the original resume line):'
      : 'Merged user answers by element (use ONLY facts, numbers, tools, and domain context from these):',
    formatEntry('goal', 'goal'),
    formatEntry('problem', 'problem'),
    formatEntry('role', 'role'),
    formatEntry('decisions', 'decisions'),
    formatEntry('what_you_did', 'what_you_did'),
    formatEntry('result', 'result'),
    '',
    'Write exactly 3 bullets in this exact order (each ONE grammatical sentence, no semicolons, under 35 words):',
    '1. type "result": from what_you_did + result (past-tense action verb + outcome-level deliverable described by its purpose for users + hidden-name label for whom if present + specific result linked with a cause word like "reducing", "cutting", "increasing", or "so that"; if result is missing, end after what was delivered).',
    '2. type "decision": from decisions (past-tense action verb + the choice made + the specific evidence or reason the user gave, linked cleanly with ", which showed" or "because" — e.g. "after reviewing ticket data with the support lead, which showed most applicants only needed their status" — never replace a stated reason with a generic benefit; if decisions is missing, return empty text "").',
    '3. type "ownership": from role + what_you_did (past-tense action verb + what they owned in outcome-level terms + scope or collaborators; if role is missing, return empty text "").',
    pastedNotes
      ? 'Nothing lost: every number, count, team size, percentage, and named venue, publisher or tool in the original resume line that belongs to THIS project must appear in at least one bullet. Ignore parts of the original line that describe other projects or the wider role; never mix projects. If role is missing but the original line states the role or team for this project, write the ownership bullet from it.'
      : '',
    'Never fill a missing gap. Prefer specific numbers or before-and-after wording from result. Set has_estimate true whenever any number in the bullet comes from an answer containing "about", "around", "roughly", "approximately", or "~".',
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
          thinkingConfig: BULLET_THINKING_CONFIG,
        },
      }),
      25000,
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
      const rawBulletText =
        matched && typeof matched.text === 'string' ? matched.text.trim() : '';
      const hadEstimateTag = /\(estimate\)\s*$/i.test(rawBulletText);
      const cleanedText = rawBulletText.replace(/\s*\(estimate\)\s*$/i, '').trim();
      // Drop fragments (e.g. a single word) so the client can fall back cleanly
      const text =
        cleanedText.split(/\s+/).filter(Boolean).length < 5 ? '' : cleanedText;
      const sources =
        matched && Array.isArray(matched.sources)
          ? matched.sources.filter((s): s is string => typeof s === 'string')
          : [];
      const hasEstimate =
        Boolean(matched?.has_estimate) ||
        hadEstimateTag ||
        bulletUsesApproximateAnswerNumber(text, answers, statuses);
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
