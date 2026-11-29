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
  dedupeElementAnswers,
  ELEMENT_DEFINITIONS,
  getCombinedElementAnswer,
  getStorySummaryStats,
  makeId,
  mergeElementAnswers,
  normalizeBullet,
  normalizeStatus,
  sanitizeProjectForStorage,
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

export function buildExperienceCloudPayload(
  userId: string,
  project: WorkloreProject,
) {
  // Replace all hidden names in every stored text field BEFORE saving to Supabase,
  // while keeping hidden_names intact so new answers can still be hidden.
  const sanitized = sanitizeProjectForStorage(project);
  const stats = getStorySummaryStats(sanitized.elements);

  const answers: Record<ElementKey, string> = {
    goal: getCombinedElementAnswer(sanitized.elements.goal),
    problem: getCombinedElementAnswer(sanitized.elements.problem),
    role: getCombinedElementAnswer(sanitized.elements.role),
    decisions: getCombinedElementAnswer(sanitized.elements.decisions),
    actions: getCombinedElementAnswer(sanitized.elements.actions),
    result: getCombinedElementAnswer(sanitized.elements.result),
  };

  const statuses: Record<ElementKey, ElementStatus> = {
    goal: normalizeStatus(sanitized.elements.goal.status),
    problem: normalizeStatus(sanitized.elements.problem.status),
    role: normalizeStatus(sanitized.elements.role.status),
    decisions: normalizeStatus(sanitized.elements.decisions.status),
    actions: normalizeStatus(sanitized.elements.actions.status),
    result: normalizeStatus(sanitized.elements.result.status),
  };

  return {
    user_id: userId,
    project_name: sanitized.projectTitle.trim() || 'Untitled project',
    role: sanitized.roleAtTime.trim() || 'Team member',
    pasted_notes: sanitized.pastedNotes,
    hidden_names: project.hiddenNames,
    answers,
    statuses,
    story_strength: stats.coveredOrEstimateCount,
    missing_elements: stats.missingNames,
    elements_state: sanitized.elements,
    messages: sanitized.messages,
    bullets: sanitized.bullets,
    bullets_seeded: sanitized.bulletsSeeded,
    updated_at: new Date().toISOString(),
  };
}

export async function saveExperienceToCloud(
  userId: string,
  project: WorkloreProject,
): Promise<SavedExperienceRecord> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }

  const payload = buildExperienceCloudPayload(userId, project);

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
    const rawSavedAnswers =
      Array.isArray(savedState?.answers) && savedState.answers.length > 0
        ? savedState.answers.filter((a): a is string => typeof a === 'string')
        : (savedState?.answerText ?? record.answers?.[def.key] ?? '').trim()
          ? [(savedState?.answerText ?? record.answers?.[def.key] ?? '').trim()]
          : [];
    const savedAnswers = dedupeElementAnswers(rawSavedAnswers);
    const answerText =
      savedAnswers.length > 0
        ? mergeElementAnswers(savedAnswers)
        : savedState?.answerText ?? record.answers?.[def.key] ?? '';
    const status = normalizeStatus(
      savedState?.status ?? record.statuses?.[def.key] ?? 'missing',
    );
    baseElements[def.key] = {
      key: def.key,
      answerText,
      answers: savedAnswers,
      status,
      followUpCount: savedState?.followUpCount ?? 0,
      isEstimateFlagged: savedState?.isEstimateFlagged ?? status === 'rough',
      skippedOrNotSure: savedState?.skippedOrNotSure ?? false,
    };
  }

  const bullets =
    Array.isArray(record.bullets) && record.bullets.length > 0
      ? record.bullets.map((b, idx) => normalizeBullet(b, idx))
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
