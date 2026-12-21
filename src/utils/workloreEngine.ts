import {
  ActionVerb,
  BulletType,
  ChatMessage,
  ElementKey,
  ElementStatus,
  HiddenNameRule,
  ResumeBullet,
  StoryElementState,
  WorkloreProject,
} from '../types/worklore';

export interface ElementDefinition {
  key: ElementKey;
  label: string;
  shortLabel: string;
  question: string;
  placeholder: string;
}

export const ELEMENT_DEFINITIONS: ElementDefinition[] = [
  {
    key: 'goal',
    label: 'Goal',
    shortLabel: 'Goal',
    question:
      "Let's start with the big picture. What was this project trying to achieve? Who asked for it, and why then?",
    placeholder: 'What was it meant to achieve? Rough is fine…',
  },
  {
    key: 'problem',
    label: 'Problem',
    shortLabel: 'Problem',
    question:
      "What wasn't working before you started? Who felt it, and how did you know?",
    placeholder: 'What wasn’t working before, and who felt it?',
  },
  {
    key: 'role',
    label: 'Your role',
    shortLabel: 'Your role',
    question:
      'Which part was yours? Who else was involved, and what did you own from start to finish?',
    placeholder: 'What was yours, and who else was involved?',
  },
  {
    key: 'decisions',
    label: 'Decisions and why',
    shortLabel: 'Decisions',
    question:
      'Think of one call you made or pushed for. What were the other options, and why did you go this way?',
    placeholder: 'What did you choose, and why that over the alternatives?',
  },
  {
    key: 'actions',
    label: 'What you did',
    shortLabel: 'What you did',
    question:
      'Walk me through what you actually did, step by step. Rough order is fine.',
    placeholder: 'The main things you did, in any order…',
  },
  {
    key: 'result',
    label: 'Result',
    shortLabel: 'Result',
    question:
      'What changed after it went live? Users, time saved, errors, adoption, money: anything. A rough number or a before-and-after works.',
    placeholder: 'What changed? A rough number or before-and-after works.',
  },
];

/**
 * Stopping rule: how many follow-ups each part may get.
 * Bullets are built from role, decisions, what you did and result, so those
 * get one follow-up (result gets two, because recovering the number is the
 * point). Goal and problem are context only: one answer each, no probing.
 */
export const FOLLOW_UP_LIMITS: Record<ElementKey, number> = {
  goal: 0,
  problem: 0,
  role: 1,
  decisions: 1,
  actions: 1,
  result: 2,
};

export function getFollowUpLimit(key: ElementKey): number {
  return FOLLOW_UP_LIMITS[key] ?? 1;
}

export const ELEMENT_MAP: Record<ElementKey, ElementDefinition> =
  ELEMENT_DEFINITIONS.reduce(
    (acc, def) => {
      acc[def.key] = def;
      return acc;
    },
    {} as Record<ElementKey, ElementDefinition>,
  );

export const BULLET_ORDER: BulletType[] = ['result', 'decision', 'ownership'];

export const BULLET_META: Record<
  BulletType,
  { title: string; subtitle: string; sourceKeys: ElementKey[]; placeholder: string }
> = {
  result: {
    title: 'Result',
    subtitle: 'What you did + Result',
    sourceKeys: ['actions', 'result'],
    placeholder: 'Write this bullet using the answers below',
  },
  decision: {
    title: 'Decision',
    subtitle: 'Decisions and why',
    sourceKeys: ['decisions'],
    placeholder: 'Write this bullet using the answers below',
  },
  ownership: {
    title: 'Ownership',
    subtitle: 'Your role + What you did',
    sourceKeys: ['role', 'actions'],
    placeholder: 'Write this bullet using the answers below',
  },
};

export const MEMORY_NUDGE_PROMPT =
  'Who would remember this? Did it come up in a status update, a demo or a review?';

export const RESULT_ESTIMATE_PROMPT =
  "Even a rough number or a before-and-after would help. What's your best estimate?";

const STORAGE_KEY = 'worklore.project.v1';

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export function normalizeStatus(status?: string | null): ElementStatus {
  if (status === 'covered') return 'covered';
  if (status === 'rough' || status === 'estimate') return 'rough';
  return 'missing';
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function hasEstimateWording(text: string): boolean {
  if (!text.trim()) return false;
  return /(?:~|\b(?:about|around|roughly|approx|approximately)\b)/i.test(text);
}

export function hasNumber(text: string): boolean {
  return /\d/.test(text);
}

export function hasBeforeAfterWording(text: string): boolean {
  if (!text.trim()) return false;
  if (/\bfrom\b.+\bto\b/i.test(text)) return true;
  return /(?:\bbefore\b|\bafter\b|\bdropped\b|\breduced\b|\bcut\b|\bincreased\b|\bgrew\b|\bfewer\b|\bx\s*faster\b|%)/i.test(
    text,
  );
}

export function hasResultMetricOrBeforeAfter(text: string): boolean {
  if (!text.trim()) return false;
  if (hasNumber(text)) return true;
  return hasBeforeAfterWording(text);
}

export function bulletHasApproximateNumber(
  text: string,
  hasEstimateFlag = false,
): boolean {
  if (!hasNumber(text)) return false;
  return Boolean(hasEstimateFlag) || hasEstimateWording(text);
}

export function bulletUsesNumberFromApproximateAnswer(
  bulletText: string,
  elements: Record<ElementKey, StoryElementState>,
  hiddenNames: HiddenNameRule[],
): boolean {
  const cleaned = bulletText.trim();
  if (!cleaned) return false;
  const bulletNums = extractNormalizedNumbers(cleaned);
  if (bulletNums.length === 0) return false;
  if (hasEstimateWording(cleaned)) return true;

  for (const def of ELEMENT_DEFINITIONS) {
    const el = elements[def.key];
    const combined = applyHiddenNamesPlainText(
      getCombinedElementAnswer(el),
      hiddenNames,
    );
    if (!combined) continue;
    const isApproxElement =
      el.isEstimateFlagged ||
      normalizeStatus(el.status) === 'rough' ||
      hasEstimateWording(combined);
    if (!isApproxElement) continue;
    const elNums = new Set(extractNormalizedNumbers(combined));
    if (bulletNums.some((n) => elNums.has(n))) {
      return true;
    }
  }
  return false;
}

function normalizeSentenceKey(sentence: string): string {
  return sentence
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoSentences(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const rawParts = cleaned
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return rawParts.length > 0 ? rawParts : [cleaned];
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

function areNearExactSentences(a: string, b: string): boolean {
  const na = normalizeSentenceKey(a);
  const nb = normalizeSentenceKey(b);
  if (!na || !nb) return true;
  if (na === nb) return true;

  // Never treat two sentences with different numbers as duplicates
  const numsA = extractNormalizedNumbers(na);
  const numsB = extractNormalizedNumbers(nb);
  if (numsA.join(',') !== numsB.join(',')) {
    return false;
  }

  const tokensA = na.split(' ').filter(Boolean);
  const tokensB = nb.split(' ').filter(Boolean);
  if (Math.min(tokensA.length, tokensB.length) >= 4) {
    const setA = new Set(tokensA);
    const setB = new Set(tokensB);
    let intersection = 0;
    for (const token of setA) {
      if (setB.has(token)) intersection += 1;
    }
    const dice = (2 * intersection) / (setA.size + setB.size);
    if (dice >= 0.88) return true;
  }

  const maxLen = Math.max(na.length, nb.length);
  if (maxLen >= 12 && Math.abs(na.length - nb.length) <= Math.ceil(maxLen * 0.15)) {
    const dist = levenshteinDistance(na, nb);
    if (dist / maxLen <= 0.12) return true;
  }

  return false;
}

export function dedupeElementAnswers(answers: string[]): string[] {
  const seenSentences: string[] = [];
  const cleanedChunks: string[] = [];

  for (const rawAnswer of answers) {
    const trimmed = rawAnswer.trim();
    if (!trimmed) continue;
    const sentences = splitIntoSentences(trimmed);
    const keptInChunk: string[] = [];
    for (const sentence of sentences) {
      const isDuplicate = seenSentences.some((prev) =>
        areNearExactSentences(prev, sentence),
      );
      if (!isDuplicate) {
        seenSentences.push(sentence);
        keptInChunk.push(sentence);
      }
    }
    if (keptInChunk.length > 0) {
      cleanedChunks.push(keptInChunk.join(' '));
    }
  }

  return cleanedChunks;
}

export function mergeElementAnswers(answers: string[]): string {
  return dedupeElementAnswers(answers).join(' ');
}

export function getCombinedElementAnswer(element: StoryElementState): string {
  if (Array.isArray(element.answers) && element.answers.length > 0) {
    return mergeElementAnswers(element.answers);
  }
  const raw = element.answerText.trim();
  return raw ? mergeElementAnswers([raw]) : '';
}

/**
 * Display helper for Project story: keeps all answers stored on the element,
 * but when an element has a detailed follow-up answer (>= 6 words), drops
 * earlier short answers (< 6 words, e.g. "To help customers.", "Built it.")
 * from the displayed story text.
 */
export function getDisplayedElementAnswer(element: StoryElementState): string {
  const chunks =
    Array.isArray(element.answers) && element.answers.length > 0
      ? dedupeElementAnswers(element.answers)
      : element.answerText.trim()
        ? dedupeElementAnswers([element.answerText.trim()])
        : [];

  if (chunks.length === 0) return '';
  if (chunks.length === 1) return chunks[0];

  const filtered = chunks.filter((chunk, idx) => {
    if (countWords(chunk) >= 6) return true;
    const hasLaterDetailedFollowUp = chunks
      .slice(idx + 1)
      .some((later) => countWords(later) >= 6);
    return !hasLaterDetailedFollowUp;
  });

  return (filtered.length > 0 ? filtered : chunks).join(' ');
}

export function getPreferredResultAnswer(element: StoryElementState): string {
  const rawList =
    Array.isArray(element.answers) && element.answers.length > 0
      ? dedupeElementAnswers(element.answers)
      : element.answerText.trim()
        ? dedupeElementAnswers([element.answerText.trim()])
        : [];

  if (rawList.length === 0) return '';

  // Evaluate individual answers first, and if only 1 multi-sentence answer exists,
  // also evaluate individual sentences so an earlier vague sentence never wins over a specific one.
  const candidates: string[] =
    rawList.length > 1
      ? rawList
      : splitIntoSentences(rawList[0]);

  if (candidates.length === 1) return candidates[0];

  // 1. Prefer the latest answer/sentence with both a number and before/after wording
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    if (hasNumber(candidates[i]) && hasBeforeAfterWording(candidates[i])) {
      return candidates[i];
    }
  }
  // 2. Next prefer the latest answer/sentence containing any number
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    if (hasNumber(candidates[i])) {
      return candidates[i];
    }
  }
  // 3. Next prefer the latest answer/sentence containing before/after wording
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    if (hasBeforeAfterWording(candidates[i])) {
      return candidates[i];
    }
  }
  return mergeElementAnswers(rawList);
}

export function evaluateElementStatus(
  key: ElementKey,
  answerText: string,
  isEstimateFlagged: boolean,
  skippedOrNotSure: boolean,
): ElementStatus {
  const words = countWords(answerText);
  if (words === 0) {
    return 'missing';
  }

  if (key === 'result') {
    const estimatePhrase = hasEstimateWording(answerText);
    if (isEstimateFlagged || estimatePhrase) {
      if (hasResultMetricOrBeforeAfter(answerText) || isEstimateFlagged) {
        return 'rough';
      }
      return 'missing';
    }
    if (words >= 10) {
      return hasResultMetricOrBeforeAfter(answerText) ? 'covered' : 'missing';
    }
    return 'missing';
  }

  // Non-Result elements: approximate numbers alone do NOT mark as Rough;
  // only an explicit "Rough idea" flag makes the status Rough here.
  if (isEstimateFlagged) {
    return 'rough';
  }

  if (words >= 10) {
    return 'covered';
  }

  if (skippedOrNotSure) {
    return 'missing';
  }

  return 'missing';
}

export function createInitialElements(): Record<ElementKey, StoryElementState> {
  return {
    goal: {
      key: 'goal',
      answerText: '',
      answers: [],
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    problem: {
      key: 'problem',
      answerText: '',
      answers: [],
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    role: {
      key: 'role',
      answerText: '',
      answers: [],
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    decisions: {
      key: 'decisions',
      answerText: '',
      answers: [],
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    actions: {
      key: 'actions',
      answerText: '',
      answers: [],
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    result: {
      key: 'result',
      answerText: '',
      answers: [],
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
  };
}

export function createBlankBullets(): ResumeBullet[] {
  return BULLET_ORDER.map((type) => ({
    id: makeId('bullet'),
    type,
    verb: '',
    text: '',
    what: '',
    how: '',
    result: '',
    isActive: true,
    source: 'fallback',
    userEdited: false,
    hasEstimate: false,
    acceptedBullet: null,
    acceptedSources: undefined,
  }));
}

export function normalizeBullet(
  raw: Partial<ResumeBullet>,
  index: number,
): ResumeBullet {
  const type: BulletType =
    raw.type === 'result' || raw.type === 'decision' || raw.type === 'ownership'
      ? raw.type
      : BULLET_ORDER[index] ?? 'result';

  let text = typeof raw.text === 'string' ? raw.text : '';
  if (!text && typeof raw.acceptedBullet === 'string' && raw.acceptedBullet.trim()) {
    text = raw.acceptedBullet.trim();
  }
  if (!text) {
    const legacyClauses = [raw.what, raw.how, raw.result]
      .map((c) => (typeof c === 'string' ? c.trim().replace(/[.!?]+$/, '') : ''))
      .filter(Boolean);
    if (legacyClauses.length > 0) {
      const legacyVerb =
        typeof raw.verb === 'string' && raw.verb.trim() && raw.verb !== 'Led'
          ? `${raw.verb.trim()} `
          : '';
      text = `${legacyVerb}${legacyClauses.join(', ')}.`;
    }
  }

  const verb =
    typeof raw.verb === 'string'
      ? raw.verb === 'Led' && !text.startsWith('Led ')
        ? ''
        : raw.verb
      : '';

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : makeId('bullet'),
    type,
    verb,
    text,
    what: typeof raw.what === 'string' ? raw.what : '',
    how: typeof raw.how === 'string' ? raw.how : '',
    result: typeof raw.result === 'string' ? raw.result : '',
    isActive: typeof raw.isActive === 'boolean' ? raw.isActive : true,
    source: raw.source === 'ai' ? 'ai' : 'fallback',
    userEdited: Boolean(raw.userEdited),
    hasEstimate: bulletHasApproximateNumber(text, Boolean(raw.hasEstimate)),
    acceptedBullet: raw.acceptedBullet ?? null,
    acceptedSources: Array.isArray(raw.acceptedSources)
      ? raw.acceptedSources
      : undefined,
    guardNote: typeof raw.guardNote === 'string' ? raw.guardNote : null,
  };
}

export function createEmptyProject(): WorkloreProject {
  return {
    version: 1,
    screen: 'home',
    cloudId: null,
    projectTitle: '',
    roleAtTime: '',
    pastedNotes: '',
    hiddenNames: [{ id: makeId('name'), original: '', replacement: '' }],
    currentElementIndex: 0,
    activeFollowUpPrompt: null,
    elements: createInitialElements(),
    messages: [],
    bullets: createBlankBullets(),
    bulletsSeeded: false,
    interviewScrollY: null,
    updatedAt: Date.now(),
  };
}

export interface MaskedSegment {
  text: string;
  isHidden: boolean;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function applyHiddenNames(
  text: string,
  rules: HiddenNameRule[],
): MaskedSegment[] {
  if (!text) return [];
  const validRules = rules
    .map((r) => ({
      original: r.original.trim(),
      replacement: r.replacement.trim() || 'a company',
    }))
    .filter((r) => r.original.length > 0)
    .sort((a, b) => b.original.length - a.original.length);

  if (validRules.length === 0) {
    return [{ text, isHidden: false }];
  }

  const escapedNames = validRules.map((r) => escapeRegExp(r.original)).join('|');
  const regex = new RegExp(
    `(?:\\b(?:the|an|a)\\s+)?(${escapedNames})(?:(['’]s)\\b|(['’])(?=\\s|$|[.,;:!?\\)\\]]))?`,
    'gi',
  );

  const segments: MaskedSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const matchStart = match.index;
    const matchedName = match[1];
    const possessiveWithS = match[2];
    const trailingQuote = match[3];

    if (matchStart > lastIndex) {
      segments.push({
        text: text.slice(lastIndex, matchStart),
        isHidden: false,
      });
    }

    const matchedRule = validRules.find(
      (r) => r.original.toLowerCase() === matchedName.toLowerCase(),
    );
    const baseLabel = matchedRule ? matchedRule.replacement : matchedName;

    // A trailing apostrophe without "s" is a possessive unless it closes a single-quoted phrase
    const prevChar = matchStart > 0 ? text[matchStart - 1] : '';
    const isClosingSingleQuote =
      Boolean(trailingQuote) && (prevChar === "'" || prevChar === '‘');
    const isPossessive =
      Boolean(possessiveWithS) ||
      (Boolean(trailingQuote) && !isClosingSingleQuote);

    // Keep sentence-start capitalisation ("The Acme team" -> "A software firm team")
    const before = text.slice(0, matchStart);
    const startsSentence = before.trim() === '' || /[.!?]\s+$|\n\s*$/.test(before);
    const label =
      startsSentence && /^[a-z]/.test(baseLabel)
        ? baseLabel.charAt(0).toUpperCase() + baseLabel.slice(1)
        : baseLabel;

    const maskedText = isPossessive
      ? /['’]s$/i.test(label)
        ? label
        : `${label}'s`
      : label;

    segments.push({ text: maskedText, isHidden: true });

    if (isClosingSingleQuote && trailingQuote) {
      segments.push({ text: trailingQuote, isHidden: false });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), isHidden: false });
  }

  return segments;
}

export function applyHiddenNamesPlainText(
  text: string,
  rules: HiddenNameRule[],
): string {
  return applyHiddenNames(text, rules)
    .map((seg) => seg.text)
    .join('');
}

/**
 * Replaces all listed hidden names across every stored text field before
 * writing to localStorage or Supabase, while preserving hiddenNames rules so
 * future answers can continue to be masked automatically.
 */
export function sanitizeProjectForStorage(
  project: WorkloreProject,
): WorkloreProject {
  const rules = project.hiddenNames ?? [];
  const mask = (value: string) => applyHiddenNamesPlainText(value, rules);

  const sanitizedElements = {} as Record<ElementKey, StoryElementState>;
  for (const def of ELEMENT_DEFINITIONS) {
    const el = project.elements[def.key];
    const rawAnswers =
      Array.isArray(el.answers) && el.answers.length > 0
        ? el.answers
        : el.answerText.trim()
          ? [el.answerText.trim()]
          : [];
    const maskedAnswers = dedupeElementAnswers(rawAnswers.map((a) => mask(a)));
    const maskedCombined =
      maskedAnswers.length > 0
        ? mergeElementAnswers(maskedAnswers)
        : mask(el.answerText);

    sanitizedElements[def.key] = {
      ...el,
      answerText: maskedCombined,
      answers: maskedAnswers,
      status: normalizeStatus(el.status),
    };
  }

  const sanitizedMessages = (project.messages ?? []).map((msg) => ({
    ...msg,
    text: mask(msg.text),
  }));

  const sanitizedBullets = (project.bullets ?? []).map((b) => ({
    ...b,
    text: mask(b.text ?? ''),
    what: mask(b.what ?? ''),
    how: mask(b.how ?? ''),
    result: mask(b.result ?? ''),
    acceptedBullet: b.acceptedBullet ? mask(b.acceptedBullet) : b.acceptedBullet,
  }));

  return {
    ...project,
    projectTitle: mask(project.projectTitle),
    roleAtTime: mask(project.roleAtTime),
    pastedNotes: mask(project.pastedNotes),
    hiddenNames: project.hiddenNames,
    elements: sanitizedElements,
    messages: sanitizedMessages,
    bullets: sanitizedBullets,
  };
}

export function loadProject(): WorkloreProject {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyProject();
    const parsed = JSON.parse(raw) as Partial<WorkloreProject>;
    if (!parsed || parsed.version !== 1) return createEmptyProject();
    const base = createEmptyProject();

    const normalizedElements = createInitialElements();
    for (const def of ELEMENT_DEFINITIONS) {
      const saved = parsed.elements?.[def.key] as
        | (Partial<StoryElementState> & { status?: string })
        | undefined;
      if (saved) {
        const rawAnswers =
          Array.isArray(saved.answers) && saved.answers.length > 0
            ? saved.answers.filter((a): a is string => typeof a === 'string')
            : typeof saved.answerText === 'string' && saved.answerText.trim()
              ? [saved.answerText.trim()]
              : [];
        const answers = dedupeElementAnswers(rawAnswers);
        const answerText =
          answers.length > 0
            ? mergeElementAnswers(answers)
            : typeof saved.answerText === 'string'
              ? saved.answerText
              : '';
        const status = normalizeStatus(saved.status);
        normalizedElements[def.key] = {
          key: def.key,
          answerText,
          answers,
          status,
          followUpCount:
            typeof saved.followUpCount === 'number' ? saved.followUpCount : 0,
          isEstimateFlagged:
            typeof saved.isEstimateFlagged === 'boolean'
              ? saved.isEstimateFlagged
              : status === 'rough',
          skippedOrNotSure: Boolean(saved.skippedOrNotSure),
        };
      }
    }

    const normalizedBullets =
      Array.isArray(parsed.bullets) && parsed.bullets.length > 0
        ? parsed.bullets.map((b, idx) => normalizeBullet(b, idx))
        : base.bullets;

    return {
      ...base,
      ...parsed,
      cloudId: typeof parsed.cloudId === 'string' ? parsed.cloudId : null,
      hiddenNames:
        Array.isArray(parsed.hiddenNames) && parsed.hiddenNames.length > 0
          ? parsed.hiddenNames
          : base.hiddenNames,
      elements: normalizedElements,
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      bullets: normalizedBullets,
      interviewScrollY:
        typeof parsed.interviewScrollY === 'number' &&
        Number.isFinite(parsed.interviewScrollY) &&
        parsed.interviewScrollY >= 0
          ? parsed.interviewScrollY
          : null,
    };
  } catch {
    return createEmptyProject();
  }
}

export function saveProject(project: WorkloreProject): void {
  try {
    let resolvedScrollY = project.interviewScrollY;
    if (project.screen === 'interview' && resolvedScrollY === null) {
      const existingRaw = window.localStorage.getItem(STORAGE_KEY);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw) as Partial<WorkloreProject>;
        if (
          typeof existing.interviewScrollY === 'number' &&
          Number.isFinite(existing.interviewScrollY) &&
          existing.interviewScrollY >= 0
        ) {
          resolvedScrollY = existing.interviewScrollY;
        }
      }
    }

    const sanitized = sanitizeProjectForStorage(project);

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...sanitized,
        interviewScrollY: resolvedScrollY,
        updatedAt: Date.now(),
      }),
    );
  } catch {
    // Ignore quota or storage restriction errors cleanly
  }
}

export function persistInterviewScrollY(scrollY: number | null): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<WorkloreProject>;
    if (!parsed || parsed.version !== 1) return;
    const normalized =
      typeof scrollY === 'number' && Number.isFinite(scrollY) && scrollY >= 0
        ? Math.round(scrollY)
        : null;
    if (parsed.interviewScrollY === normalized) return;
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...parsed,
        interviewScrollY: normalized,
        updatedAt: Date.now(),
      }),
    );
  } catch {
    // Ignore storage restriction errors cleanly
  }
}

export function clearProjectStorage(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function createOpeningMessages(firstKey: ElementKey = 'goal'): ChatMessage[] {
  return [
    {
      id: makeId('msg'),
      sender: 'interviewer',
      elementKey: firstKey,
      text: ELEMENT_MAP[firstKey].question,
      kind: 'question',
      timestamp: Date.now(),
    },
  ];
}

export function extractFirstSentence(text: string): string {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const match = cleaned.match(/^.+?[.!?](?=\s|$)/);
  if (match) {
    return match[0].trim();
  }
  return cleaned;
}

export function stripLeadingFirstPerson(text: string): string {
  let cleaned = text.trim();
  if (!cleaned) return '';
  // Remove leading filler/first-person openers iteratively
  const patterns = [
    /^(?:first|then|also|initially|mainly|basically|essentially|roughly)[,\s]+/i,
    /^my\s+role\s+was\s+(?:to\s+)?/i,
    /^(?:i|we)\s+(?:was|were|did|had|have)\s+(?:responsible\s+for\s+|in\s+charge\s+of\s+|tasked\s+with\s+)?/i,
    /^(?:i've|i’ve|i'm|i’m|we've|we’ve|we're|we’re)\s+/i,
    /^(?:i|we)\s+/i,
  ];
  let prev = '';
  while (cleaned !== prev) {
    prev = cleaned;
    for (const pattern of patterns) {
      cleaned = cleaned.replace(pattern, '').trim();
    }
  }
  return cleaned;
}

function capitalizeFirst(text: string): string {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

interface LeadershipRule {
  bulletRegex: RegExp;
  allowedInAnswersRegex: RegExp;
  label: string;
}

const LEADERSHIP_RULES: LeadershipRule[] = [
  {
    label: 'led',
    bulletRegex: /\b(?:led|lead|leading|leads)\b/i,
    // Require verb usage in answers so phrases like "with the support lead" do NOT allow "Led"
    allowedInAnswersRegex:
      /\b(?:led|i\s+(?:also\s+)?lead|we\s+(?:also\s+)?lead|leading\s+(?:the|a|an|our|this))\b/i,
  },
  {
    label: 'managed',
    bulletRegex: /\b(?:managed|manage|managing|manages)\b/i,
    allowedInAnswersRegex:
      /\b(?:managed|i\s+(?:also\s+)?manage|we\s+(?:also\s+)?manage|managing)\b/i,
  },
  {
    label: 'headed',
    bulletRegex: /\b(?:headed|head|heading|heads)\b/i,
    allowedInAnswersRegex:
      /\b(?:headed|i\s+(?:also\s+)?head|we\s+(?:also\s+)?head|heading\s+up)\b/i,
  },
  {
    label: 'directed',
    bulletRegex: /\b(?:directed|direct|directing|directs)\b/i,
    allowedInAnswersRegex:
      /\b(?:directed|i\s+(?:also\s+)?direct|we\s+(?:also\s+)?direct|directing)\b/i,
  },
  {
    label: 'spearheaded',
    bulletRegex: /\b(?:spearheaded|spearhead|spearheading|spearheads)\b/i,
    allowedInAnswersRegex: /\b(?:spearheaded|spearhead|spearheading)\b/i,
  },
  {
    label: 'oversaw',
    bulletRegex: /\b(?:oversaw|oversee|overseeing|oversees)\b/i,
    allowedInAnswersRegex: /\b(?:oversaw|oversee|overseeing)\b/i,
  },
];

function extractNormalizedNumbers(text: string): string[] {
  if (!text) return [];
  // Normalize thousands separators like 1,200 -> 1200 before matching numeric tokens
  const normalized = text.replace(/(?<=\d),(?=\d{3}\b)/g, '');
  const matches = normalized.match(/\d+(?:\.\d+)?/g);
  return matches ?? [];
}

export function allNumbersExistInAnswers(
  suggestedBullet: string,
  answersText: string,
): boolean {
  const suggestionNumbers = extractNormalizedNumbers(suggestedBullet);
  if (suggestionNumbers.length === 0) return true;

  const allowedSet = new Set(extractNormalizedNumbers(answersText));
  return suggestionNumbers.every((num) => allowedSet.has(num));
}

export function containsOriginalHiddenName(
  text: string,
  hiddenNames: HiddenNameRule[],
): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  for (const rule of hiddenNames) {
    const orig = rule.original.trim();
    if (!orig) continue;
    if (lower.includes(orig.toLowerCase())) {
      return true;
    }
  }
  return false;
}

export function containsUnfoundedLeadershipVerb(
  bulletText: string,
  allAnswersText: string,
): boolean {
  // Strip literal "<word> lead" / "<word> head" noun phrases (e.g. "support lead")
  // only when that exact two-word phrase appears in the user's own answers.
  const lowerAnswers = allAnswersText.toLowerCase();
  const scrubbedBullet = bulletText.replace(
    /\b([a-z]+)\s+(lead|head)\b/gi,
    (match) => (lowerAnswers.includes(match.toLowerCase()) ? '' : match),
  );

  for (const rule of LEADERSHIP_RULES) {
    if (
      rule.bulletRegex.test(scrubbedBullet) &&
      !rule.allowedInAnswersRegex.test(allAnswersText)
    ) {
      return true;
    }
  }
  return false;
}

export function containsFirstPersonI(bulletText: string): boolean {
  const trimmed = bulletText.trim();
  if (!trimmed) return false;
  if (/^I(?:\b|['’])/.test(trimmed)) return true;
  if (/\sI(?:\s|['’]|$)/.test(trimmed)) return true;
  return false;
}

/**
 * Size claims an AI likes to add ("multi-million", "nationwide") that are not
 * numbers, so the number check alone misses them. Allowed only when the user
 * said something with the same root.
 */
const SCALE_TERMS: Array<{ pattern: RegExp; roots: string[] }> = [
  { pattern: /\bmulti-?millions?\b|\bmillions?\b/i, roots: ['million'] },
  { pattern: /\bmulti-?billions?\b|\bbillions?\b/i, roots: ['billion'] },
  { pattern: /\bnation(?:wide|al(?:ly)?)\b/i, roots: ['nation', 'country', 'countrywide'] },
  {
    pattern: /\bglobal(?:ly)?\b|\bworldwide\b|\binternational(?:ly)?\b/i,
    roots: ['global', 'worldwide', 'international', 'countries'],
  },
  {
    pattern: /\b(?:enterprise|company|organi[sz]ation|org)-?wide\b/i,
    roots: ['enterprise', 'company-wide', 'company wide', 'whole company', 'entire company', 'organisation', 'organization'],
  },
  { pattern: /\blarge-?scale\b/i, roots: ['large', 'scale'] },
  { pattern: /\bthousands\b/i, roots: ['thousand'] },
  { pattern: /\bhundreds\b/i, roots: ['hundred'] },
  { pattern: /\bfortune\s?500\b/i, roots: ['fortune'] },
];

export function findUnfoundedScaleWords(text: string, allAnswersText: string): string[] {
  const corpus = allAnswersText.toLowerCase();
  const found: string[] = [];
  for (const term of SCALE_TERMS) {
    const match = text.match(term.pattern);
    if (!match) continue;
    if (term.roots.some((root) => corpus.includes(root))) continue;
    found.push(match[0]);
  }
  return found;
}

/**
 * Topics many recruiters read as a red flag on a resume. Fine in an interview
 * story; flagged (not blocked) when they show up in a bullet.
 */
const SENSITIVE_TOPICS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\blay-?offs?\b|\blaid[\s-]+off\b/i, label: 'layoffs' },
  { pattern: /\bredundanc(?:y|ies)\b|\bmade redundant\b/i, label: 'redundancies' },
  { pattern: /\bdownsiz(?:e|ed|ing)\b/i, label: 'downsizing' },
  { pattern: /\b(?:got|was|were|being) fired\b/i, label: 'being fired' },
];

export function findSensitiveTopic(text: string): string | null {
  const hit = SENSITIVE_TOPICS.find((t) => t.pattern.test(text));
  return hit ? hit.label : null;
}

export function validateAiBullet(
  bulletText: string,
  allAnswersText: string,
  hiddenNames: HiddenNameRule[],
): {
  valid: boolean;
  reason?: 'number' | 'hidden_name' | 'leadership' | 'first_person' | 'scale';
} {
  const cleaned = bulletText.trim();
  if (!cleaned) return { valid: true };

  if (!allNumbersExistInAnswers(cleaned, allAnswersText)) {
    return { valid: false, reason: 'number' };
  }
  if (findUnfoundedScaleWords(cleaned, allAnswersText).length > 0) {
    return { valid: false, reason: 'scale' };
  }
  if (containsOriginalHiddenName(cleaned, hiddenNames)) {
    return { valid: false, reason: 'hidden_name' };
  }
  if (containsUnfoundedLeadershipVerb(cleaned, allAnswersText)) {
    return { valid: false, reason: 'leadership' };
  }
  if (containsFirstPersonI(cleaned)) {
    return { valid: false, reason: 'first_person' };
  }
  return { valid: true };
}

/**
 * Same no-invention rules as bullets, for spoken interview answers.
 * First person is allowed here ("I built…"), everything else is not:
 * no number the user didn't give, no hidden name, no upgraded role.
 */
export function validateInterviewAnswer(
  answerText: string,
  allAnswersText: string,
  hiddenNames: HiddenNameRule[],
): {
  valid: boolean;
  reason?: 'number' | 'hidden_name' | 'leadership' | 'too_short' | 'scale';
} {
  const cleaned = answerText.trim();
  if (cleaned.split(/\s+/).filter(Boolean).length < 20) {
    return { valid: false, reason: 'too_short' };
  }
  if (!allNumbersExistInAnswers(cleaned, allAnswersText)) {
    return { valid: false, reason: 'number' };
  }
  if (findUnfoundedScaleWords(cleaned, allAnswersText).length > 0) {
    return { valid: false, reason: 'scale' };
  }
  if (containsOriginalHiddenName(cleaned, hiddenNames)) {
    return { valid: false, reason: 'hidden_name' };
  }
  if (containsUnfoundedLeadershipVerb(cleaned, allAnswersText)) {
    return { valid: false, reason: 'leadership' };
  }
  return { valid: true };
}

/** Numbers in a draft that don't appear anywhere in the user's answers. */
export function findUnfoundedNumbers(text: string, allAnswersText: string): string[] {
  const allowed = new Set(extractNormalizedNumbers(allAnswersText));
  const normalized = text.replace(/(?<=\d),(?=\d{3}\b)/g, '');
  const found: string[] = [];
  const regex = /\d+(?:\.\d+)?%?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(normalized)) !== null) {
    const bare = match[0].replace('%', '');
    if (!allowed.has(bare) && !found.includes(match[0])) found.push(match[0]);
  }
  return found;
}

/** The leadership word a draft used without the user saying it, if any. */
export function findUnfoundedLeadershipWord(
  text: string,
  allAnswersText: string,
): string | null {
  if (!containsUnfoundedLeadershipVerb(text, allAnswersText)) return null;
  const match = text.match(
    /\b(led|leading|lead|managed|managing|headed|directed|spearheaded|oversaw|overseeing)\b/i,
  );
  return match ? match[1].toLowerCase() : 'led';
}

/**
 * Plain-language note for a draft the guardrail blocked, so the check is
 * visible to the user instead of silently swapping in a safer bullet.
 */
export function describeBlockedDraft(
  draft: string,
  allAnswersText: string,
  reason: 'number' | 'hidden_name' | 'leadership' | 'first_person' | 'scale' | undefined,
): string | null {
  if (reason === 'scale') {
    const words = findUnfoundedScaleWords(draft, allAnswersText);
    const shown = words.slice(0, 2).map((w) => `“${w}”`).join(' and ');
    return shown
      ? `Blocked an AI draft that called it ${shown}. You never said that.`
      : 'Blocked an AI draft that made the project sound bigger than you said.';
  }
  if (reason === 'number') {
    const nums = findUnfoundedNumbers(draft, allAnswersText);
    const shown = nums.slice(0, 2).map((n) => `“${n}”`).join(' and ');
    return shown
      ? `Blocked an AI draft that said ${shown}. You never gave ${nums.length > 1 ? 'those numbers' : 'that number'}.`
      : 'Blocked an AI draft with a number you never gave.';
  }
  if (reason === 'leadership') {
    const word = findUnfoundedLeadershipWord(draft, allAnswersText) ?? 'led';
    return `Blocked an AI draft that said you “${word}” it. You didn’t say that.`;
  }
  if (reason === 'hidden_name') {
    return 'Blocked an AI draft that used a name you asked to hide.';
  }
  return null;
}

/**
 * For each number in a bullet, the story part it came from, so the bullet can
 * show its receipts ("150 and 40 are from your Result answer").
 */
export function traceBulletNumbers(
  text: string,
  sources: Array<{ label: string; text: string }>,
): Array<{ label: string; numbers: string[] }> {
  const normalized = text.replace(/(?<=\d),(?=\d{3}\b)/g, '');
  const nums = Array.from(new Set(normalized.match(/\d+(?:\.\d+)?/g) ?? []));
  const grouped = new Map<string, string[]>();
  for (const num of nums) {
    const source = sources.find((s) =>
      extractNormalizedNumbers(s.text).includes(num),
    );
    if (!source) continue;
    grouped.set(source.label, [...(grouped.get(source.label) ?? []), num]);
  }
  return Array.from(grouped.entries()).map(([label, numbers]) => ({ label, numbers }));
}

const VERB_MATCHERS: Array<{ verb: string; regex: RegExp; isLeadership?: boolean }> = [
  { verb: 'Built', regex: /\b(?:built|build|building)\b/i },
  { verb: 'Owned', regex: /\b(?:owned|own|owning)\b/i },
  { verb: 'Chose', regex: /\b(?:chose|choose|choosing|chosen)\b/i },
  { verb: 'Mapped', regex: /\b(?:mapped|map|mapping)\b/i },
  { verb: 'Shipped', regex: /\b(?:shipped|ship|shipping)\b/i },
  { verb: 'Added', regex: /\b(?:added|add|adding)\b/i },
  { verb: 'Designed', regex: /\b(?:designed|design|designing)\b/i },
  { verb: 'Created', regex: /\b(?:created|create|creating)\b/i },
  { verb: 'Implemented', regex: /\b(?:implemented|implement|implementing)\b/i },
  { verb: 'Launched', regex: /\b(?:launched|launch|launching)\b/i },
  { verb: 'Reduced', regex: /\b(?:reduced|reduce|reducing)\b/i },
  { verb: 'Cut', regex: /\b(?:cut|cutting)\b/i },
  { verb: 'Increased', regex: /\b(?:increased|increase|increasing)\b/i },
  { verb: 'Improved', regex: /\b(?:improved|improve|improving)\b/i },
  { verb: 'Streamlined', regex: /\b(?:streamlined|streamline|streamlining)\b/i },
  { verb: 'Redesigned', regex: /\b(?:redesigned|redesign|redesigning)\b/i },
  { verb: 'Migrated', regex: /\b(?:migrated|migrate|migrating)\b/i },
  { verb: 'Automated', regex: /\b(?:automated|automate|automating)\b/i },
  { verb: 'Resolved', regex: /\b(?:resolved|resolve|resolving)\b/i },
  { verb: 'Delivered', regex: /\b(?:delivered|deliver|delivering)\b/i },
  { verb: 'Scoped', regex: /\b(?:scoped|scope|scoping)\b/i },
  { verb: 'Prioritized', regex: /\b(?:prioritized|prioritised|prioritize|prioritise)\b/i },
  { verb: 'Integrated', regex: /\b(?:integrated|integrate|integrating)\b/i },
  { verb: 'Deployed', regex: /\b(?:deployed|deploy|deploying)\b/i },
  { verb: 'Refactored', regex: /\b(?:refactored|refactor|refactoring)\b/i },
  { verb: 'Partnered', regex: /\b(?:partnered|partner|partnering)\b/i },
  { verb: 'Coordinated', regex: /\b(?:coordinated|coordinate|coordinating)\b/i },
  { verb: 'Wrote', regex: /\b(?:wrote|write|writing)\b/i },
  { verb: 'Updated', regex: /\b(?:updated|update|updating)\b/i },
  { verb: 'Fixed', regex: /\b(?:fixed|fix|fixing)\b/i },
  { verb: 'Tested', regex: /\b(?:tested|test|testing)\b/i },
  { verb: 'Analyzed', regex: /\b(?:analyzed|analysed|analyze|analyse)\b/i },
  { verb: 'Documented', regex: /\b(?:documented|document|documenting)\b/i },
  { verb: 'Maintained', regex: /\b(?:maintained|maintain|maintaining)\b/i },
  { verb: 'Supported', regex: /\b(?:supported|support|supporting)\b/i },
  { verb: 'Interviewed', regex: /\b(?:interviewed|interview|interviewing)\b/i },
  { verb: 'Evaluated', regex: /\b(?:evaluated|evaluate|evaluating)\b/i },
  { verb: 'Audited', regex: /\b(?:audited|audit|auditing)\b/i },
  { verb: 'Configured', regex: /\b(?:configured|configure|configuring)\b/i },
  { verb: 'Drove', regex: /\b(?:drove|drive|driving)\b/i },
  { verb: 'Led', regex: /\b(?:led|i\s+(?:also\s+)?lead|we\s+(?:also\s+)?lead)\b/i, isLeadership: true },
  { verb: 'Managed', regex: /\b(?:managed|i\s+(?:also\s+)?manage|we\s+(?:also\s+)?manage|managing)\b/i, isLeadership: true },
  { verb: 'Directed', regex: /\b(?:directed|i\s+(?:also\s+)?direct|we\s+(?:also\s+)?direct|directing)\b/i, isLeadership: true },
  { verb: 'Headed', regex: /\b(?:headed|i\s+(?:also\s+)?head|we\s+(?:also\s+)?head)\b/i, isLeadership: true },
  { verb: 'Spearheaded', regex: /\b(?:spearheaded|spearhead|spearheading)\b/i, isLeadership: true },
  { verb: 'Oversaw', regex: /\b(?:oversaw|oversee|overseeing)\b/i, isLeadership: true },
];

/**
 * Extracts action verbs that actually appeared in the user's answers,
 * ordered by first appearance. Never adds verbs the user didn't use.
 */
export function extractVerbsFromAnswers(allAnswersText: string): string[] {
  if (!allAnswersText.trim()) return [];
  const found: Array<{ verb: string; index: number }> = [];
  for (const item of VERB_MATCHERS) {
    const match = item.regex.exec(allAnswersText);
    if (match) {
      found.push({ verb: item.verb, index: match.index });
    }
  }
  found.sort((a, b) => a.index - b.index);
  return Array.from(new Set(found.map((f) => f.verb)));
}

export function extractLeadingVerb(bulletText: string): string {
  const firstWord = bulletText.trim().split(/\s+/)[0]?.replace(/[^A-Za-z-]/g, '') ?? '';
  if (!firstWord) return '';
  const matched = VERB_MATCHERS.find(
    (m) => m.verb.toLowerCase() === firstWord.toLowerCase(),
  );
  return matched ? matched.verb : '';
}

export function applyVerbToBulletText(
  currentText: string,
  newVerb: ActionVerb,
  previousVerb: string,
): string {
  const trimmed = currentText.trim();
  const verb = newVerb.trim();
  if (!verb) return trimmed;
  if (!trimmed) return `${verb} `;

  const firstWord = trimmed.split(/\s+/)[0]?.replace(/[^A-Za-z-]/g, '') ?? '';
  const matchesPrevious =
    previousVerb && firstWord.toLowerCase() === previousVerb.toLowerCase();
  const matchesKnownVerb = VERB_MATCHERS.some(
    (m) => m.verb.toLowerCase() === firstWord.toLowerCase(),
  );

  if (matchesPrevious || matchesKnownVerb) {
    const rest = trimmed.replace(/^\S+\s*/, '');
    return rest ? `${verb} ${rest}` : `${verb} `;
  }

  const loweredStart = /^[A-Z]{2,}/.test(trimmed)
    ? trimmed
    : trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  return `${verb} ${loweredStart}`;
}

export function isWeakBulletAnswer(text: string): boolean {
  const cleaned = text.trim().replace(/[.!?]+$/, '').trim();
  if (!cleaned) return true;
  if (countWords(cleaned) < 8) return true;

  // Reject vague filler phrases that lack any concrete numbers or specifics
  if (!hasNumber(cleaned)) {
    const vaguePatterns = [
      /^(?:tickets|things|it|everything|results?|performance|metrics?|numbers?|support|calls)\s+(?:went|got|were|was|improved|dropped|increased)\s+(?:down|up|better|well|good|great|faster|a lot|significantly|much|way better)/i,
      /^(?:built|made|did|worked on|helped with|handled|managed)\s+(?:it|that|this|the backend|the frontend|everything|a lot|stuff|things)(?:\s+(?:for the team|pretty well|very well|a lot|quickly))?$/i,
      /^(?:it was|things were|everything was)\s+(?:a big success|really good|much better|great|fine|better)/i,
    ];
    if (vaguePatterns.some((pattern) => pattern.test(cleaned))) {
      return true;
    }
  }

  return false;
}

function makeCleanStarter(rawText: string, rules: HiddenNameRule[]): string {
  const masked = applyHiddenNamesPlainText(rawText, rules).trim();
  if (!masked || isWeakBulletAnswer(masked)) return '';
  const firstSentence = extractFirstSentence(masked);
  const stripped = stripLeadingFirstPerson(firstSentence);
  if (!stripped || isWeakBulletAnswer(stripped)) return '';
  const normalized = capitalizeFirst(stripped).replace(/\s+I(?:\s|['’])/g, ' ');
  const finalStarter = normalized.endsWith('.') ? normalized : `${normalized}.`;
  return isWeakBulletAnswer(finalStarter) ? '' : finalStarter;
}

/**
 * Clean fallback bullets when AI is unavailable or a guardrail rejects an AI bullet.
 * Never prefills with answers under 8 words or vague phrases, never stitches raw
 * sentences together, never defaults to "Led", and leaves missing parts out.
 */
export function buildFallbackBulletForType(
  type: BulletType,
  elements: Record<ElementKey, StoryElementState>,
  hiddenNames: HiddenNameRule[],
): ResumeBullet {
  const actionsText =
    elements.actions.status === 'missing'
      ? ''
      : getCombinedElementAnswer(elements.actions);
  const resultText =
    elements.result.status === 'missing'
      ? ''
      : getPreferredResultAnswer(elements.result);
  const decisionsText =
    elements.decisions.status === 'missing'
      ? ''
      : getCombinedElementAnswer(elements.decisions);
  const roleText =
    elements.role.status === 'missing'
      ? ''
      : getCombinedElementAnswer(elements.role);

  let starter = '';
  let sources: ElementKey[] = [];
  let hasEstimate = false;

  if (type === 'result') {
    const resultIsSpecific =
      Boolean(resultText) &&
      hasResultMetricOrBeforeAfter(resultText) &&
      !isWeakBulletAnswer(resultText);

    if (resultIsSpecific && !actionsText) {
      starter = makeCleanStarter(resultText, hiddenNames);
      sources = ['result'];
    } else if (actionsText && !isWeakBulletAnswer(actionsText)) {
      starter = makeCleanStarter(actionsText, hiddenNames);
      sources = resultText ? ['actions', 'result'] : ['actions'];
    } else if (resultIsSpecific) {
      starter = makeCleanStarter(resultText, hiddenNames);
      sources = ['result'];
    } else {
      starter = '';
      sources = [
        ...(actionsText ? (['actions'] as ElementKey[]) : []),
        ...(resultText ? (['result'] as ElementKey[]) : []),
      ];
    }
    hasEstimate = bulletHasApproximateNumber(
      starter,
      elements.result.status === 'rough' ||
        bulletUsesNumberFromApproximateAnswer(starter, elements, hiddenNames),
    );
  } else if (type === 'decision') {
    if (decisionsText) {
      starter = makeCleanStarter(decisionsText, hiddenNames);
      sources = ['decisions'];
    }
  } else {
    if (roleText) {
      starter = makeCleanStarter(roleText, hiddenNames);
      sources = actionsText ? ['role', 'actions'] : ['role'];
    }
  }

  return {
    id: makeId('bullet'),
    type,
    verb: '',
    text: starter,
    what: '',
    how: '',
    result: '',
    isActive: true,
    source: 'fallback',
    userEdited: false,
    hasEstimate,
    acceptedBullet: null,
    acceptedSources: sources,
  };
}

export function buildFallbackBullets(
  elements: Record<ElementKey, StoryElementState>,
  hiddenNames: HiddenNameRule[],
): ResumeBullet[] {
  return BULLET_ORDER.map((type) =>
    buildFallbackBulletForType(type, elements, hiddenNames),
  );
}

export function buildAllMaskedAnswersText(
  elements: Record<ElementKey, StoryElementState>,
  hiddenNames: HiddenNameRule[],
  extras: string[] = [],
): string {
  const parts: string[] = [];
  for (const def of ELEMENT_DEFINITIONS) {
    const el = elements[def.key];
    const combined = getCombinedElementAnswer(el);
    if (combined) {
      parts.push(applyHiddenNamesPlainText(combined, hiddenNames));
    }
  }
  for (const extra of extras) {
    if (extra.trim()) {
      parts.push(applyHiddenNamesPlainText(extra, hiddenNames));
    }
  }
  return parts.join(' ');
}

export function composeBulletParts(
  bullet: ResumeBullet,
  rules: HiddenNameRule[],
): {
  plainText: string;
  copyText: string;
  segments: MaskedSegment[];
  hasContent: boolean;
  hasResult: boolean;
  hasEstimate: boolean;
} {
  let rawText = (bullet.text ?? '').trim();

  if (!rawText && bullet.acceptedBullet && bullet.acceptedBullet.trim()) {
    rawText = bullet.acceptedBullet.trim();
  }

  if (!rawText) {
    const clauses = [bullet.what, bullet.how, bullet.result]
      .map((c) => (c ?? '').trim().replace(/[.!?]+$/, ''))
      .filter(Boolean);
    if (clauses.length > 0) {
      const verbPrefix = bullet.verb?.trim() ? `${bullet.verb.trim()} ` : '';
      rawText = `${verbPrefix}${clauses.join(', ')}.`;
    }
  }

  // Strip any trailing "(estimate)" literal from rawText so we render it cleanly once
  const strippedEstimateSuffix = rawText.replace(/\s*\(estimate\)\s*$/i, '').trim();

  if (!strippedEstimateSuffix) {
    return {
      plainText: '',
      copyText: '',
      segments: [],
      hasContent: false,
      hasResult: false,
      hasEstimate: false,
    };
  }

  const plainText = applyHiddenNamesPlainText(strippedEstimateSuffix, rules);
  const segments = applyHiddenNames(strippedEstimateSuffix, rules);
  const hasEstimate = bulletHasApproximateNumber(
    plainText,
    Boolean(bullet.hasEstimate),
  );
  const copyText = hasEstimate ? `${plainText} (estimate)` : plainText;
  const hasResult =
    bullet.type === 'result'
      ? Boolean(
          hasNumber(plainText) ||
            hasBeforeAfterWording(plainText) ||
            bullet.result?.trim() ||
            bullet.acceptedSources?.includes('result'),
        )
      : true;

  return {
    plainText,
    copyText,
    segments,
    hasContent: true,
    hasResult,
    hasEstimate,
  };
}

export function getStorySummaryStats(
  elements: Record<ElementKey, StoryElementState>,
): {
  coveredOrEstimateCount: number;
  missingNames: string[];
  canFinish: boolean;
} {
  let coveredOrEstimateCount = 0;
  const missingNames: string[] = [];

  for (const def of ELEMENT_DEFINITIONS) {
    const el = elements[def.key];
    const status = normalizeStatus(el.status);
    if (status === 'covered' || status === 'rough') {
      coveredOrEstimateCount += 1;
    } else {
      missingNames.push(def.shortLabel);
    }
  }

  return {
    coveredOrEstimateCount,
    missingNames,
    canFinish: coveredOrEstimateCount >= 2,
  };
}

/**
 * "Nothing lost" check: returns short phrases from the user's original resume
 * line whose numbers don't appear in any generated bullet (e.g. "5-member team",
 * "3 research papers"). Years and date ranges are ignored.
 */
export function findMissingOriginalFacts(
  originalText: string,
  bulletTexts: string[],
): string[] {
  if (!originalText.trim()) return [];
  const normalizeNumber = (value: string) =>
    value.replace(/(?<=\d),(?=\d{3}\b)/g, '').replace(/%$/, '');
  const bulletNumbers = new Set(
    bulletTexts
      .join(' ')
      .replace(/(?<=\d),(?=\d{3}\b)/g, '')
      .match(/\d+(?:\.\d+)?/g) ?? [],
  );

  const stopWords = new Set(['and', 'or', 'the', 'a', 'an', 'to', 'of', 'in', 'at', 'for', 'with', 'by', 'on']);
  const phraseRegex =
    /(?:^|[^\w.])(\d[\d,]*(?:\.\d+)?%?)((?:-[A-Za-z]+)?)((?:\s+[A-Za-z][\w-]*){0,2})/g;
  const missing: string[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = phraseRegex.exec(originalText)) !== null) {
    const rawNumber = match[1];
    const numberValue = normalizeNumber(rawNumber);
    const isYear = /^(19|20)\d{2}$/.test(numberValue);
    if (isYear || bulletNumbers.has(numberValue) || seen.has(numberValue)) {
      continue;
    }
    seen.add(numberValue);
    const words = match[3]
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    while (words.length > 0 && stopWords.has(words[words.length - 1].toLowerCase())) {
      words.pop();
    }
    const phrase = [`${rawNumber}${match[2]}`, ...words].join(' ').trim();
    missing.push(phrase);
    if (missing.length >= 4) break;
  }

  return missing;
}
