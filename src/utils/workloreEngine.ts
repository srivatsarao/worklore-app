import {
  ACTION_VERBS,
  ActionVerb,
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
    placeholder: 'e.g. Leadership wanted to cut onboarding drop-off before Q3...',
  },
  {
    key: 'problem',
    label: 'Problem',
    shortLabel: 'Problem',
    question:
      "What wasn't working before you started? Who felt it, and how did you know?",
    placeholder: 'e.g. Support teams were logging 40+ tickets a week because...',
  },
  {
    key: 'role',
    label: 'Your role',
    shortLabel: 'Your role',
    question:
      'Which part was yours? Who else was involved, and what did you own from start to finish?',
    placeholder: 'e.g. I partnered with two designers and owned the API rollout...',
  },
  {
    key: 'decisions',
    label: 'Decisions and why',
    shortLabel: 'Decisions',
    question:
      'Think of one call you made or pushed for. What were the other options, and why did you go this way?',
    placeholder: 'e.g. We chose a phased CSV import instead of a full sync because...',
  },
  {
    key: 'actions',
    label: 'What you did',
    shortLabel: 'What you did',
    question:
      'Walk me through what you actually did, step by step. Rough order is fine.',
    placeholder: 'e.g. First I interviewed five account managers, then mapped...',
  },
  {
    key: 'result',
    label: 'Result',
    shortLabel: 'Result',
    question:
      'What changed after it went live? Users, time saved, errors, adoption, money: anything. A rough number or a before-and-after works.',
    placeholder: 'e.g. Weekly manual checks dropped from 6 hours to 45 minutes...',
  },
];

export const ELEMENT_MAP: Record<ElementKey, ElementDefinition> =
  ELEMENT_DEFINITIONS.reduce(
    (acc, def) => {
      acc[def.key] = def;
      return acc;
    },
    {} as Record<ElementKey, ElementDefinition>,
  );

export const MEMORY_NUDGE_PROMPT =
  'Who would remember this? Did it come up in a status update, a demo or a review?';

export const RESULT_ESTIMATE_PROMPT =
  "Even a rough number or a before-and-after would help. What's your best estimate?";

export const ESTIMATE_FOLLOWUP_PROMPT =
  "Got it — we'll mark this as an estimate. What's your rough best guess?";

const STORAGE_KEY = 'worklore.project.v1';

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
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

export function hasResultMetricOrBeforeAfter(text: string): boolean {
  if (!text.trim()) return false;
  if (/\d/.test(text)) return true;
  if (/\bfrom\b.+\bto\b/i.test(text)) return true;
  return /(?:\bbefore\b|\bafter\b|%|\bx\s*faster\b|\bfewer\b|\bmore\b|\breduced\b|\bincreased\b)/i.test(
    text,
  );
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

  const estimatePhrase = hasEstimateWording(answerText);
  if (isEstimateFlagged || estimatePhrase) {
    if (key === 'result') {
      if (hasResultMetricOrBeforeAfter(answerText) || isEstimateFlagged) {
        return 'estimate';
      }
      return 'missing';
    }
    return 'estimate';
  }

  if (words >= 10) {
    if (key === 'result') {
      return hasResultMetricOrBeforeAfter(answerText) ? 'covered' : 'missing';
    }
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
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    problem: {
      key: 'problem',
      answerText: '',
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    role: {
      key: 'role',
      answerText: '',
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    decisions: {
      key: 'decisions',
      answerText: '',
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    actions: {
      key: 'actions',
      answerText: '',
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
    result: {
      key: 'result',
      answerText: '',
      status: 'missing',
      followUpCount: 0,
      isEstimateFlagged: false,
      skippedOrNotSure: false,
    },
  };
}

export function createBlankBullets(): ResumeBullet[] {
  return [
    {
      id: makeId('bullet'),
      verb: 'Led',
      what: '',
      how: '',
      result: '',
      isActive: true,
    },
    {
      id: makeId('bullet'),
      verb: 'Built',
      what: '',
      how: '',
      result: '',
      isActive: true,
    },
    {
      id: makeId('bullet'),
      verb: 'Improved',
      what: '',
      how: '',
      result: '',
      isActive: true,
    },
  ];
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

export function loadProject(): WorkloreProject {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyProject();
    const parsed = JSON.parse(raw) as Partial<WorkloreProject>;
    if (!parsed || parsed.version !== 1) return createEmptyProject();
    const base = createEmptyProject();
    return {
      ...base,
      ...parsed,
      cloudId: typeof parsed.cloudId === 'string' ? parsed.cloudId : null,
      hiddenNames:
        Array.isArray(parsed.hiddenNames) && parsed.hiddenNames.length > 0
          ? parsed.hiddenNames
          : base.hiddenNames,
      elements: {
        ...base.elements,
        ...(parsed.elements ?? {}),
      },
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      bullets:
        Array.isArray(parsed.bullets) && parsed.bullets.length > 0
          ? parsed.bullets
          : base.bullets,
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

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...project,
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

  const pattern = validRules.map((r) => escapeRegExp(r.original)).join('|');
  const regex = new RegExp(`(${pattern})`, 'gi');
  const parts = text.split(regex);

  const segments: MaskedSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    const matched = validRules.find(
      (r) => r.original.toLowerCase() === part.toLowerCase(),
    );
    if (matched) {
      segments.push({ text: matched.replacement, isHidden: true });
    } else {
      segments.push({ text: part, isHidden: false });
    }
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

export function extractFirstSentence(text: string): string {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const match = cleaned.match(/^.+?[.!?](?=\s|$)/);
  if (match) {
    return match[0].trim();
  }
  return cleaned;
}

function stripTrailingSentencePunctuation(text: string): string {
  return text.trim().replace(/[.!?]+$/, '');
}

function formatClause(text: string): string {
  const cleaned = stripTrailingSentencePunctuation(text);
  if (!cleaned) return '';
  // Preserve acronyms (2+ uppercase letters) or "I ..."
  if (/^(?:[A-Z]{2,}|I\b)/.test(cleaned)) {
    return cleaned;
  }
  return cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
}

export function detectBestVerb(whatText: string): ActionVerb {
  const firstWord = whatText.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const match = ACTION_VERBS.find((v) => v.toLowerCase() === firstWord);
  return match ?? 'Led';
}

export function seedBulletsFromElements(
  elements: Record<ElementKey, StoryElementState>,
): ResumeBullet[] {
  const firstAction = extractFirstSentence(elements.actions.answerText);
  const firstDecision = extractFirstSentence(elements.decisions.answerText);
  const firstResult =
    elements.result.status === 'missing'
      ? ''
      : extractFirstSentence(elements.result.answerText);

  const suggestedVerb = detectBestVerb(firstAction);
  let trimmedAction = firstAction;
  if (
    firstAction.trim().split(/\s+/)[0]?.toLowerCase() ===
    suggestedVerb.toLowerCase()
  ) {
    trimmedAction = firstAction.trim().replace(/^\S+\s*/, '');
  }

  return [
    {
      id: makeId('bullet'),
      verb: suggestedVerb,
      what: trimmedAction,
      how: firstDecision,
      result: firstResult,
      isActive: true,
    },
    {
      id: makeId('bullet'),
      verb: 'Built',
      what: '',
      how: '',
      result: '',
      isActive: true,
    },
    {
      id: makeId('bullet'),
      verb: 'Improved',
      what: '',
      how: '',
      result: '',
      isActive: true,
    },
  ];
}

export function composeBulletParts(
  bullet: ResumeBullet,
  rules: HiddenNameRule[],
): {
  plainText: string;
  segments: MaskedSegment[];
  hasContent: boolean;
  hasResult: boolean;
} {
  if (bullet.acceptedBullet && bullet.acceptedBullet.trim()) {
    const accepted = bullet.acceptedBullet.trim();
    return {
      plainText: applyHiddenNamesPlainText(accepted, rules),
      segments: applyHiddenNames(accepted, rules),
      hasContent: true,
      hasResult: Boolean(
        bullet.result.trim() || bullet.acceptedSources?.includes('result'),
      ),
    };
  }

  const what = formatClause(bullet.what);
  const how = formatClause(bullet.how);
  const result = formatClause(bullet.result);

  const hasContent = Boolean(what || how || result);
  const hasResult = Boolean(result);

  if (!hasContent) {
    return {
      plainText: '',
      segments: [],
      hasContent: false,
      hasResult: false,
    };
  }

  const clauses: string[] = [];
  if (what) {
    clauses.push(`${bullet.verb} ${what}`);
  } else {
    clauses.push(bullet.verb);
  }
  if (how) {
    clauses.push(how);
  }
  if (result) {
    clauses.push(result);
  }

  const rawBullet = `${clauses.join(', ')}.`;
  return {
    plainText: applyHiddenNamesPlainText(rawBullet, rules),
    segments: applyHiddenNames(rawBullet, rules),
    hasContent,
    hasResult,
  };
}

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
    if (el.status === 'covered' || el.status === 'estimate') {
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
