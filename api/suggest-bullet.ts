import {
  GEMINI_MODEL,
  getGeminiClient,
  logAiRequest,
  SUGGEST_BULLET_RESPONSE_SCHEMA,
  SUGGEST_BULLET_SYSTEM_INSTRUCTION,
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

interface SuggestBulletRequestBody {
  verb?: string;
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

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = (req.body ?? {}) as SuggestBulletRequestBody;
  if (!body.answers || typeof body.answers !== 'object') {
    res.status(400).json({ error: 'Missing user answers payload' });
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

  const { answers } = body;
  const prompt = [
    'Current bullet draft parts:',
    `- Action verb: ${(body.verb ?? 'Led').slice(0, 40)}`,
    `- What: ${(body.what ?? '').slice(0, 500) || '(blank)'}`,
    `- How: ${(body.how ?? '').slice(0, 500) || '(blank)'}`,
    `- Result: ${(body.result ?? '').slice(0, 500) || '(missing)'}`,
    '',
    "User's project answers (use ONLY words, facts, and numbers from these):",
    `- what_you_did: ${(answers.what_you_did ?? '').slice(0, 2000) || '(missing)'}`,
    `- decisions: ${(answers.decisions ?? '').slice(0, 2000) || '(missing)'}`,
    `- result: ${(answers.result ?? '').slice(0, 2000) || '(missing)'}`,
    answers.role ? `- role: ${answers.role.slice(0, 1000)}` : '',
    answers.goal ? `- goal: ${answers.goal.slice(0, 1000)}` : '',
    answers.problem ? `- problem: ${answers.problem.slice(0, 1000)}` : '',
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
        ...observabilityContext,
      }),
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response from Gemini' });
      return;
    }

    const parsed = JSON.parse(rawText) as Partial<SuggestBulletGeminiResponse>;
    if (typeof parsed.bullet !== 'string' || !parsed.bullet.trim()) {
      res.status(502).json({ error: 'Invalid bullet suggestion from Gemini' });
      return;
    }

    const validSources = Array.isArray(parsed.sources)
      ? parsed.sources.filter((s): s is string => typeof s === 'string')
      : [];

    outcome = 'succeeded';
    res.status(200).json({
      bullet: parsed.bullet.trim(),
      sources: validSources,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    res.status(504).json({ error: message });
  } finally {
    logAiRequest(posthog, 'suggest_bullet', outcome, Date.now() - requestStartedAt);
    await posthog?.shutdown(3000).catch(() => {});
  }
}
