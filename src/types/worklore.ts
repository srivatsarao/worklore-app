export type ScreenId = 'home' | 'start' | 'interview' | 'review' | 'experiences';

export type ElementKey =
  | 'goal'
  | 'problem'
  | 'role'
  | 'decisions'
  | 'actions'
  | 'result';

export type ElementStatus = 'covered' | 'estimate' | 'missing';

export interface HiddenNameRule {
  id: string;
  original: string;
  replacement: string;
}

export interface StoryElementState {
  key: ElementKey;
  answerText: string;
  status: ElementStatus;
  followUpCount: number;
  isEstimateFlagged: boolean;
  skippedOrNotSure: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'interviewer' | 'user';
  elementKey: ElementKey;
  text: string;
  kind: 'question' | 'followUp' | 'ack' | 'answer' | 'chip';
  timestamp: number;
}

export const ACTION_VERBS = [
  'Led',
  'Built',
  'Redesigned',
  'Launched',
  'Reduced',
  'Increased',
  'Improved',
  'Streamlined',
  'Owned',
  'Drove',
] as const;

export type ActionVerb = (typeof ACTION_VERBS)[number];

export interface ResumeBullet {
  id: string;
  verb: ActionVerb;
  what: string;
  how: string;
  result: string;
  isActive: boolean;
  acceptedBullet?: string | null;
  acceptedSources?: string[];
}

export interface WorkloreProject {
  version: 1;
  screen: ScreenId;
  cloudId: string | null;
  projectTitle: string;
  roleAtTime: string;
  pastedNotes: string;
  hiddenNames: HiddenNameRule[];
  currentElementIndex: number;
  activeFollowUpPrompt: string | null;
  elements: Record<ElementKey, StoryElementState>;
  messages: ChatMessage[];
  bullets: ResumeBullet[];
  bulletsSeeded: boolean;
  interviewScrollY: number | null;
  updatedAt: number;
}

export interface SavedExperienceRecord {
  id: string;
  user_id: string;
  project_name: string;
  role: string;
  pasted_notes: string;
  hidden_names: HiddenNameRule[];
  answers: Record<ElementKey, string>;
  statuses: Record<ElementKey, ElementStatus>;
  story_strength: number;
  missing_elements: string[];
  elements_state: Record<ElementKey, StoryElementState>;
  messages: ChatMessage[];
  bullets: ResumeBullet[];
  bullets_seeded: boolean;
  created_at: string;
  updated_at: string;
}
