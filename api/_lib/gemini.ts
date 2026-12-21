import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_TIMEOUT_MS = 7500;
export const BULLET_THINKING_CONFIG = {
  thinkingLevel: ThinkingLevel.LOW,
};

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
Only mark the Result element as status "rough" because of approximate numbers ("about", "around", "roughly", "approximately", "~"). For all other elements (Goal, Problem, Your role, Decisions and why, What you did), a complete answer is status "covered" even if it contains approximate numbers; mark those elements "rough" ONLY when the user marked it as a rough idea or the answer is genuinely partial or uncertain.
Keep questions under 35 words.

Reply only in this JSON format: { "status": "covered" | "rough" | "missing", "detail_recovered": true | false, "follow_up": "question text or null", "move_on": true | false, "reason": "one short sentence on why" }`;

const SHARED_BULLET_STYLE_RULES = `Style and structure rules for every bullet:
- Each bullet MUST be ONE clean, grammatical sentence with NO semicolons.
- Structure: past-tense action verb + what was delivered (described by its purpose for users, not its technical parts) + for whom (use the hidden-name replacement label, e.g. "for a retail bank", if the project has one) + the result, linked with a cause word such as "reducing", "cutting", "increasing", or "so that".
- Prefer outcome-level nouns (e.g. "a self-serve status page and SMS updates") over component lists (e.g. "an API, status page, and SMS messages").
- Keep each bullet under 35 words.
- Write in professional resume register: concise, plain and formal. The user answered in a chat, so rephrase conversational wording into resume phrasing with the SAME meaning (e.g. "no one was available to step in when staff were off" -> "to cover staff absences"; "it ended up" -> drop it). No chatty phrases, hedges beyond "about"/"roughly" on numbers, or filler. Rephrasing wording is allowed; adding facts is not.
- Start with a past-tense action verb, no "I", no first person. Prefer verbs the user used (e.g. built, owned, chose, mapped, shipped).
- Use ONLY facts, numbers, tools, and claims that appear in the user's answers or in their original resume line (both are the user's own words). Never invent, add, or round a number.
- Never upgrade the user's role: do NOT use "led", "managed", "headed", "directed", "spearheaded", or "oversaw" unless that word or a clear equivalent appears in the user's answers or original resume line.
- For any "decision" bullet: MUST include the specific evidence or reason the user gave for the choice (e.g. data reviewed, who they consulted, what it showed, or the constraint they cited). Write it as a purpose ("to …") or as evidence ("after reviewing ticket data with the support lead, which showed most applicants only needed their status"), not as a spoken "because … when …" explanation. Example of the register: "Cross-trained the whole team to cover staff absences and busy periods." Never replace a stated reason with a generic benefit.
- Never describe size or reach the user didn't state: no "multi-million", "million", "nationwide", "global", "company-wide", "large-scale", "thousands" or similar unless the user used that word or a clear equivalent.
- Leave out context that many recruiters read as a red flag on a resume: layoffs, redundancies, downsizing, being fired, conflicts with colleagues, health or personal circumstances. If an outcome depends on it (e.g. "kept our jobs during layoffs"), keep only what the user delivered and end the bullet there; never reword the sensitive part into something that sounds better.
- If the result is missing, end the bullet cleanly after what was done (never invent an outcome).
- Always set has_estimate to true when ANY number in the bullet comes from an answer containing "about", "around", "roughly", "approximately", or "~". Do not append literal "(estimate)" to the bullet text itself — the app renders the "(estimate)" tag from has_estimate.
- Target style example (STYLE ONLY — never copy this example's facts, numbers, or domain into other projects): "Built a self-serve loan application status page and SMS updates for a retail bank, reducing status tickets from about 150 to about 40 a week within 2 months." (with has_estimate: true).`;

export const SUGGEST_BULLET_SYSTEM_INSTRUCTION = `Rewrite one resume bullet from the user's own words only: their project answers and, if given, their original resume line.

${SHARED_BULLET_STYLE_RULES}

Reply only as JSON: { "bullet": "...", "sources": ["what_you_did", "decisions", "result"], "has_estimate": true | false }`;

export const GENERATE_BULLETS_SYSTEM_INSTRUCTION = `Write three resume bullets from the user's own words only: their project answers and, if given, their original resume line.

${SHARED_BULLET_STYLE_RULES}

Each bullet must be one grammatical sentence. For the "result" bullet, use the most specific result detail (numbers or before-and-after), never an earlier vague answer. For the "decision" bullet, preserve the exact evidence or reason the user gave for the choice and link it with ", which showed" or "because" (e.g. "after reviewing ticket data with the support lead, which showed most applicants only needed their status") rather than substituting a generic benefit. If a bullet's primary element is missing (e.g. decisions is missing for "decision", or role is missing for "ownership"), return an empty string "" for that bullet's text, unless the original resume line clearly covers it (e.g. it states their role or team size), in which case write that bullet from the original resume line.

Nothing lost: when the user's original resume line describes this same project, it is the floor, not a suggestion. Every number, count, team size, percentage, and named venue, publisher, or tool in it that belongs to this project must appear in at least one of the three bullets, placed where it fits best. Improve and sharpen; never drop a fact the user already had. If parts of the original line describe other work (a different project, or their wider role), leave those parts out rather than mixing projects.`;

export function bulletUsesApproximateAnswerNumber(
  bulletText: string,
  answers: Record<string, string | undefined>,
  statuses?: Record<string, string | undefined>,
): boolean {
  const cleaned = bulletText.trim();
  if (!cleaned) return false;
  const extractNums = (text: string): string[] => {
    const normalized = text.replace(/(?<=\d),(?=\d{3}\b)/g, '');
    return normalized.match(/\d+(?:\.\d+)?/g) ?? [];
  };
  const approxRegex = /(?:~|\b(?:about|around|roughly|approx|approximately)\b)/i;

  const bulletNums = extractNums(cleaned);
  if (bulletNums.length === 0) return false;
  if (approxRegex.test(cleaned)) return true;

  for (const [key, ans] of Object.entries(answers)) {
    const text = (ans ?? '').trim();
    if (!text) continue;
    const isApproxAnswer =
      approxRegex.test(text) ||
      statuses?.[key] === 'rough' ||
      statuses?.[key] === 'estimate';
    if (!isApproxAnswer) continue;
    const ansNums = new Set(extractNums(text));
    if (bulletNums.some((n) => ansNums.has(n))) {
      return true;
    }
  }
  return false;
}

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
      description:
        'Single rewritten resume bullet under 30 words, one sentence, no semicolons, using only facts and numbers from user answers.',
    },
    sources: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Array of source keys used, e.g. what_you_did, decisions, result.',
    },
    has_estimate: {
      type: Type.BOOLEAN,
      description:
        'True if any number in the bullet comes from an answer containing about, around, roughly, approximately, or ~.',
    },
  },
  required: ['bullet', 'sources', 'has_estimate'],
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
              'One-sentence resume bullet under 30 words with no semicolons, starting with a past-tense action verb, or empty string if the required element is missing.',
          },
          sources: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Array of element keys used, e.g. what_you_did, result, decisions, role.',
          },
          has_estimate: {
            type: Type.BOOLEAN,
            description:
              'True when any number in the bullet comes from an answer containing about, around, roughly, approximately, or ~.',
          },
        },
        required: ['type', 'text', 'sources', 'has_estimate'],
      },
      description: 'Three bullets in exact order: result, decision, ownership.',
    },
  },
  required: ['bullets'],
};

export const INTERVIEW_ANSWERS_SYSTEM_INSTRUCTION = `You turn one past project into 3 spoken job-interview answers in STAR form, using only the user's own words: their project answers and, if given, their original resume line.

Rules for every answer:
- Pick 3 different interview questions this project can honestly answer, such as "Tell me about a project you're proud of", "Tell me about a decision you made and how you made it", "Tell me about a time you worked with others to fix a problem". Choose questions the covered parts support; never pick a question that needs a part marked missing. Give each question a different focus so the 3 answers don't retell the same story the same way.
- Each answer has exactly 4 parts, in order: Situation, Task, Action, Result. Each part is 1 to 3 short sentences in the first person ("I"), as the user would say it out loud. Plain and specific.
- For each part, set "source" to the ONE user answer it mainly comes from: goal, problem, role, decisions, what_you_did, result, or notes (the original resume line).
- Use ONLY facts, numbers, tools and names from the user's answers and original resume line. Never invent, add, round or estimate a number. Keep "about" or "roughly" when the user said it. Never add a reason, benefit or feeling the user didn't state.
- Never upgrade the user's role: do NOT say "led", "managed", "headed", "directed", "spearheaded" or "oversaw" unless the user used that word or a clear equivalent.
- Never describe size or reach the user didn't state: no "multi-million", "nationwide", "global", "company-wide", "large-scale" or similar unless the user said it.
- Sensitive context such as layoffs can stay in a spoken answer if the user gave it, told plainly and positively (what the user's work protected or made possible), never dramatised.
- If the result is missing, the Result part says plainly that they didn't measure the outcome, with source "result". Never make one up.
- When a hidden-name label is given (e.g. "a retail bank"), use the label; never guess the real name.
- No buzzwords, no filler, no closing line about what the user learned unless they said it.

Reply only as JSON: { "answers": [ { "question": "...", "parts": [ { "label": "Situation", "text": "...", "source": "problem" }, { "label": "Task", ... }, { "label": "Action", ... }, { "label": "Result", ... } ] } ] } with exactly 3 answers.`;

export const INTERVIEW_ANSWERS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: {
            type: Type.STRING,
            description: 'A common interview question this project can honestly answer.',
          },
          parts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: {
                  type: Type.STRING,
                  enum: ['Situation', 'Task', 'Action', 'Result'],
                },
                text: {
                  type: Type.STRING,
                  description: '1 to 3 first-person sentences using only facts from the user answers.',
                },
                source: {
                  type: Type.STRING,
                  enum: ['goal', 'problem', 'role', 'decisions', 'what_you_did', 'result', 'notes'],
                },
              },
              required: ['label', 'text', 'source'],
            },
            description: 'Exactly four parts in order: Situation, Task, Action, Result.',
          },
        },
        required: ['question', 'parts'],
      },
      description: 'Exactly three interview answers.',
    },
  },
  required: ['answers'],
};
