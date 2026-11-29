import { GoogleGenAI, Type } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_TIMEOUT_MS = 7500;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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
Stay strictly on the current story element. A follow-up must only ask about the current element — never ask about a different story element (for example, when on Goal, ask only about the goal, never about the problem, role, decisions, actions or result).
If the user's answer is already clear or covers the current element, set "move_on" to true and "follow_up" to null. Never ask another follow-up when your reason says the answer is clear or covered.
If they don't know, accept it kindly and mark the element missing or rough.
Treat approximate, uncertain, or rough answers as status "rough".
Keep questions under 35 words.

Reply only in this JSON format: { "status": "covered" | "rough" | "missing", "detail_recovered": true | false, "follow_up": "question text or null", "move_on": true | false, "reason": "one short sentence on why" }`;

export const SUGGEST_BULLET_SYSTEM_INSTRUCTION = `Tidy this resume bullet using only facts, numbers, tools and claims that appear in the user's answers. Start with a past-tense action verb, no 'I', no first person. Fix grammar and shorten under 30 words. Never add or round a number. Never upgrade the user's role: do not use 'led', 'managed', 'headed', 'directed', 'spearheaded' or 'oversaw' unless that word or a clear equivalent appears in the user's answers. If the result is missing, leave it out. Reply as JSON: { "bullet": "...", "sources": ["what_you_did", "decisions", "result"] }`;

export const GENERATE_BULLETS_SYSTEM_INSTRUCTION = `Write three resume bullets from the user's own answers only. Use resume style: start with a past-tense action verb, no 'I', no first person. Use only facts, numbers, tools and claims that appear in the answers. Never add or round a number. Never upgrade the user's role: do not use 'led', 'managed', 'headed', 'directed', 'spearheaded' or 'oversaw' unless that word or a clear equivalent appears in the user's answers. Prefer verbs the user used (built, owned, chose, mapped, shipped). Keep each bullet under 30 words. If the result is missing, end the bullet after what was done. Mark has_estimate true if any number is approximate ('about', 'around', 'roughly', '~').`;

export const INTERVIEW_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    status: {
      type: Type.STRING,
      enum: ['covered', 'rough', 'missing'],
      description: 'Must be one of: covered, rough, missing',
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

export const GENERATE_BULLETS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    bullets: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            description: 'Must be one of: result, decision, ownership',
          },
          text: {
            type: Type.STRING,
            description:
              'Concise resume bullet under 30 words starting with a past-tense action verb, or empty string if the required element is missing.',
          },
          sources: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Array of element keys used, e.g. what_you_did, result, decisions, role.',
          },
          has_estimate: {
            type: Type.BOOLEAN,
            description:
              'True only if the bullet contains an approximate number (about, around, roughly, ~).',
          },
        },
        required: ['type', 'text', 'sources', 'has_estimate'],
      },
      description: 'Three bullets in exact order: result, decision, ownership.',
    },
  },
  required: ['bullets'],
};
