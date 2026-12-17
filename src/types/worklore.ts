export type ScreenId = 'home' | 'start' | 'interview' | 'review' | 'experiences';

export type ElementKey =
  | 'goal'
  | 'problem'
  | 'role'
  | 'decisions'
  | 'actions'
  | 'result';

export type ElementStatus = 'covered' | 'rough' | 'missing';

export interface HiddenNameRule {
  id: string;
  original: string;
  replacement: string;
}

export interface StoryElementState {
  key: ElementKey;
  answerText: string;
  answers: string[];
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
  'Built',
  'Owned',
  'Chose',
  'Mapped',
  'Shipped',
  'Designed',
  'Created',
  'Implemented',
  'Added',
  'Launched',
  'Reduced',
  'Cut',
  'Increased',
  'Improved',
  'Streamlined',
  'Redesigned',
  'Migrated',
  'Automated',
  'Resolved',
  'Delivered',
  'Scoped',
  'Prioritized',
  'Integrated',
  'Deployed',
  'Refactored',
  'Partnered',
  'Coordinated',
  'Wrote',
  'Updated',
  'Fixed',
  'Tested',
  'Analyzed',
  'Documented',
  'Maintained',
  'Supported',
  'Interviewed',
  'Evaluated',
  'Audited',
  'Configured',
  'Drove',
  'Led',
  'Managed',
  'Directed',
  'Headed',
  'Spearheaded',
  'Oversaw',
] as const;

export type ActionVerb = string;

export type BulletType = 'result' | 'decision' | 'ownership';

export interface ResumeBullet {
  id: string;
  type: BulletType;
  verb: string;
  text: string;
  what: string;
  how: string;
  result: string;
  isActive: boolean;
  source: 'ai' | 'fallback';
  userEdited?: boolean;
  hasEstimate: boolean;
  acceptedBullet?: string | null;
  acceptedSources?: string[];
  /** Shown when the guardrail blocked an AI draft for this bullet. */
  guardNote?: string | null;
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
  statuses: Record<ElementKey, ElementStatus | 'estimate'>;
  story_strength: number;
  missing_elements: string[];
  elements_state: Record<ElementKey, StoryElementState>;
  messages: ChatMessage[];
  bullets: ResumeBullet[];
  bullets_seeded: boolean;
  created_at: string;
  updated_at: string;
}
