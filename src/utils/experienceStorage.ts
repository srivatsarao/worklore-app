import { supabase } from '../lib/supabase';
import {
  ElementKey,
  ElementStatus,
  SavedExperienceRecord,
  WorkloreProject,
} from '../types/worklore';
import {
  createBlankBullets,
  createInitialElements,
  createOpeningMessages,
  ELEMENT_DEFINITIONS,
  getStorySummaryStats,
  makeId,
} from './workloreEngine';

export async function fetchExperiences(
  userId: string,
): Promise<SavedExperienceRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('experiences')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as SavedExperienceRecord[];
}

export async function saveExperienceToCloud(
  userId: string,
  project: WorkloreProject,
): Promise<SavedExperienceRecord> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }

  const stats = getStorySummaryStats(project.elements);

  const answers: Record<ElementKey, string> = {
    goal: project.elements.goal.answerText,
    problem: project.elements.problem.answerText,
    role: project.elements.role.answerText,
    decisions: project.elements.decisions.answerText,
    actions: project.elements.actions.answerText,
    result: project.elements.result.answerText,
  };

  const statuses: Record<ElementKey, ElementStatus> = {
    goal: project.elements.goal.status,
    problem: project.elements.problem.status,
    role: project.elements.role.status,
    decisions: project.elements.decisions.status,
    actions: project.elements.actions.status,
    result: project.elements.result.status,
  };

  const payload = {
    user_id: userId,
    project_name: project.projectTitle.trim() || 'Untitled project',
    role: project.roleAtTime.trim() || 'Team member',
    pasted_notes: project.pastedNotes,
    hidden_names: project.hiddenNames,
    answers,
    statuses,
    story_strength: stats.coveredOrEstimateCount,
    missing_elements: stats.missingNames,
    elements_state: project.elements,
    messages: project.messages,
    bullets: project.bullets,
    bullets_seeded: project.bulletsSeeded,
    updated_at: new Date().toISOString(),
  };

  if (project.cloudId) {
    const { data: updated, error: updateError } = await supabase
      .from('experiences')
      .update(payload)
      .eq('id', project.cloudId)
      .eq('user_id', userId)
      .select()
      .maybeSingle();

    if (updateError) {
      throw new Error(updateError.message);
    }

    if (updated) {
      return updated as SavedExperienceRecord;
    }
  }

  const { data: inserted, error: insertError } = await supabase
    .from('experiences')
    .insert(payload)
    .select()
    .single();

  if (insertError) {
    throw new Error(insertError.message);
  }

  return inserted as SavedExperienceRecord;
}

export async function deleteExperienceFromCloud(
  userId: string,
  experienceId: string,
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }

  const { error } = await supabase
    .from('experiences')
    .delete()
    .eq('id', experienceId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function joinProWaitlist(
  email: string,
  source: 'pricing_pro' | 'experiences_limit' = 'pricing_pro',
): Promise<{ alreadyJoined: boolean }> {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error('Please enter a valid email address.');
  }

  if (!supabase) {
    throw new Error(
      'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to save waitlist signups.',
    );
  }

  // Insert only (no .select()) because waitlist RLS forbids SELECT for anon/authenticated
  const { error } = await supabase.from('waitlist').insert({
    email: normalized,
    source,
  });

  if (error) {
    if (error.code === '23505') {
      return { alreadyJoined: true };
    }
    throw new Error(error.message);
  }

  return { alreadyJoined: false };
}

export function recordToWorkloreProject(
  record: SavedExperienceRecord,
): WorkloreProject {
  const baseElements = createInitialElements();
  for (const def of ELEMENT_DEFINITIONS) {
    const savedState = record.elements_state?.[def.key];
    const answerText =
      savedState?.answerText ?? record.answers?.[def.key] ?? '';
    const status = savedState?.status ?? record.statuses?.[def.key] ?? 'missing';
    baseElements[def.key] = {
      key: def.key,
      answerText,
      status,
      followUpCount: savedState?.followUpCount ?? 0,
      isEstimateFlagged: savedState?.isEstimateFlagged ?? status === 'estimate',
      skippedOrNotSure: savedState?.skippedOrNotSure ?? false,
    };
  }

  const bullets =
    Array.isArray(record.bullets) && record.bullets.length > 0
      ? record.bullets
      : createBlankBullets();

  const messages =
    Array.isArray(record.messages) && record.messages.length > 0
      ? record.messages
      : createOpeningMessages('goal');

  const firstUnansweredIndex = ELEMENT_DEFINITIONS.findIndex(
    (def) => baseElements[def.key].status === 'missing',
  );

  return {
    version: 1,
    screen: record.bullets_seeded ? 'review' : 'interview',
    cloudId: record.id,
    projectTitle: record.project_name,
    roleAtTime: record.role,
    pastedNotes: record.pasted_notes ?? '',
    hiddenNames:
      Array.isArray(record.hidden_names) && record.hidden_names.length > 0
        ? record.hidden_names
        : [{ id: makeId('name'), original: '', replacement: '' }],
    currentElementIndex:
      firstUnansweredIndex === -1
        ? ELEMENT_DEFINITIONS.length
        : firstUnansweredIndex,
    activeFollowUpPrompt: null,
    elements: baseElements,
    messages,
    bullets,
    bulletsSeeded: Boolean(record.bullets_seeded),
    interviewScrollY: null,
    updatedAt: Date.parse(record.updated_at) || Date.now(),
  };
}
