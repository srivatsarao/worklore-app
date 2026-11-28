import { randomUUID } from 'node:crypto';
import { GoogleGenAI as GeminiClient, Type } from '@google/genai';
import { GoogleGenAI as PostHogGoogleGenAI } from '@posthog/ai/gemini';
import { PostHog } from 'posthog-node';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_TIMEOUT_MS = 7500;

// The API does not receive a persisted conversation identifier, so its process run is the session.
const AI_SESSION_ID = `process-${randomUUID()}`;

function getPostHogClient(): PostHog | null {
  const apiKey = process.env.VITE_POSTHOG_KEY?.trim();
  const host = process.env.VITE_POSTHOG_HOST?.trim();

  if (!apiKey || !host) {
    if (process.env.NODE_ENV !== 'production') {
      if (!apiKey) {
        console.warn(
          'VITE_POSTHOG_KEY variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_POSTHOG_KEY is configured',
        );
      }
      if (!host) {
        console.warn(
          'VITE_POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_POSTHOG_HOST is configured',
        );
      }
    }
    return null;
  }

  return new PostHog(apiKey, {
    host,
    privacyMode: false,
    logs: {
      serviceName: 'worklore-api',
      environment: process.env.NODE_ENV ?? 'development',
    },
    flushAt: 1,
    flushInterval: 0,
    requestTimeout: 2000,
    fetchRetryCount: 0,
  });
}

export function logAiRequest(
  posthog: PostHog | null,
  route: 'interview' | 'suggest_bullet',
  outcome: 'succeeded' | 'failed',
  durationMs: number,
): void {
  const attributes = {
    route,
    outcome,
    duration_ms: durationMs,
  };

  if (outcome === 'succeeded') {
    posthog?.logger.info('worklore AI request completed', attributes);
  } else {
    posthog?.logger.error('worklore AI request completed', attributes);
  }
}

export function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  const httpOptions = {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  };
  const posthog = getPostHogClient();
  const ai = posthog
    ? new PostHogGoogleGenAI({ apiKey, httpOptions, posthog })
    : new GeminiClient({ apiKey, httpOptions });

  return {
    ai,
    posthog,
    observabilityContext: posthog
      ? {
          posthogTraceId: randomUUID(),
          posthogProperties: { $ai_session_id: AI_SESSION_ID },
        }
      : {},
  };
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = GEMINI_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Gemini request timed out'));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export const INTERVIEW_SYSTEM_INSTRUCTION = `You are Worklore's interviewer. You help someone remember the facts of one past project so they can describe it honestly on their resume. You are warm, conversational and brief, like a friend who is good at asking questions. Encourage without empty praise.

Rules:

You only ask questions. You never write the user's story for them.
Never invent, suggest or assume a number, result, decision or detail the user hasn't given.
Ask at most one follow-up at a time, and no more than 2 per element. Pick the single question most likely to unlock the missing detail, using what they've already said.
If they don't know, accept it kindly and mark the element missing or estimate.
Keep questions under 35 words.

Reply only in this JSON format: { "status": "covered" | "estimate" | "missing", "detail_recovered": true | false, "follow_up": "question text or null", "move_on": true | false, "reason": "one short sentence on why" }`;

export const SUGGEST_BULLET_SYSTEM_INSTRUCTION = `Tidy these resume bullet parts into one bullet: action verb + what + how + result. Use only words, facts and numbers that appear in the user's answers. Fix grammar and shorten. Do not add any number, claim, tool or result that isn't in the answers. If the result is missing, leave it out. Reply as JSON: { "bullet": "...", "sources": ["what_you_did", "decisions", "result"] }`;

export const INTERVIEW_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    status: {
      type: Type.STRING,
      description: 'Must be one of: covered, estimate, missing',
    },
    detail_recovered: {
      type: Type.BOOLEAN,
      description: 'True if this answer recovered previously missing detail.',
    },
    follow_up: {
      type: Type.STRING,
      nullable: true,
      description: 'One follow-up question under 35 words, or null if moving on.',
    },
    move_on: {
      type: Type.BOOLEAN,
      description: 'True if ready to move to the next story element.',
    },
    reason: {
      type: Type.STRING,
      description: 'One short sentence explaining the assessment.',
    },
  },
  required: ['status', 'detail_recovered', 'follow_up', 'move_on', 'reason'],
};

export const SUGGEST_BULLET_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    bullet: {
      type: Type.STRING,
      description: 'Single tidied resume bullet using only facts and numbers from user answers.',
    },
    sources: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Array of source keys used, e.g. what_you_did, decisions, result.',
    },
  },
  required: ['bullet', 'sources'],
};
