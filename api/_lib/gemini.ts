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
