import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { AuthModal } from './components/AuthModal';
import { ExperiencesScreen } from './components/ExperiencesScreen';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomepageScreen } from './components/HomepageScreen';
import { InterviewScreen } from './components/InterviewScreen';
import { PrivacyModal } from './components/PrivacyModal';
import { ReviewScreen } from './components/ReviewScreen';
import { StartScreen } from './components/StartScreen';
import posthog from './lib/posthog';
import { supabase } from './lib/supabase';
import {
  HiddenNameRule,
  SavedExperienceRecord,
  WorkloreProject,
} from './types/worklore';
import {
  deleteExperienceFromCloud,
  fetchExperiences,
  recordToWorkloreProject,
  saveExperienceToCloud,
} from './utils/experienceStorage';
import {
  clearProjectStorage,
  createEmptyProject,
  createOpeningMessages,
  ELEMENT_DEFINITIONS,
  loadProject,
  makeId,
  persistInterviewScrollY,
  saveProject,
  seedBulletsFromElements,
} from './utils/workloreEngine';

const PENDING_SAVE_STORAGE_KEY = 'worklore.pendingSaveAfterAuth';
const MIGRATED_USERS_STORAGE_KEY = 'worklore.migratedUsers.v1';

function hasMigratedUser(userId: string): boolean {
  try {
    const raw = window.localStorage.getItem(MIGRATED_USERS_STORAGE_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) && list.includes(userId);
  } catch {
    return false;
  }
}

function markUserMigrated(userId: string): void {
  try {
    const raw = window.localStorage.getItem(MIGRATED_USERS_STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!Array.isArray(list)) return;
    if (!list.includes(userId)) {
      window.localStorage.setItem(
        MIGRATED_USERS_STORAGE_KEY,
        JSON.stringify([...list, userId]),
      );
    }
  } catch {
    // Ignore
  }
}

export default function App() {
  const [project, setProject] = useState<WorkloreProject>(() => loadProject());
  const projectRef = useRef<WorkloreProject>(project);
  const identifiedUserIdRef = useRef<string | null>(null);
  projectRef.current = project;

  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<'header' | 'save_project'>(
    'header',
  );
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);

  const [experiences, setExperiences] = useState<SavedExperienceRecord[]>([]);
  const [experiencesLoading, setExperiencesLoading] = useState(false);
  const [experiencesError, setExperiencesError] = useState<string | null>(null);

  const [isSavingProject, setIsSavingProject] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [justSavedTitle, setJustSavedTitle] = useState<string | null>(null);

  useEffect(() => {
    saveProject(project);
  }, [project]);

  const updateProject = (
    updater: (prev: WorkloreProject) => WorkloreProject,
  ) => {
    setProject((prev) => updater(prev));
  };

  const refreshExperiences = useCallback(async (userId: string) => {
    setExperiencesLoading(true);
    setExperiencesError(null);
    try {
      const list = await fetchExperiences(userId);
      setExperiences(list);
    } catch (err) {
      setExperiencesError(
        err instanceof Error
          ? err.message
          : 'Could not load your saved experiences.',
      );
    } finally {
      setExperiencesLoading(false);
    }
  }, []);

  const resetPostHogIdentity = () => {
    if (identifiedUserIdRef.current) {
      posthog.reset();
      identifiedUserIdRef.current = null;
    }
  };

  const performSaveToCloud = useCallback(
    async (userId: string, navigateToExperiences: boolean) => {
      const current = projectRef.current;
      setIsSavingProject(true);
      setSaveError(null);
      try {
        const saved = await saveExperienceToCloud(userId, current);
        markUserMigrated(userId);
        setProject((prev) => ({
          ...prev,
          cloudId: saved.id,
          screen: navigateToExperiences ? 'experiences' : prev.screen,
        }));
        if (navigateToExperiences) {
          setJustSavedTitle(saved.project_name);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        posthog.capture('project_saved', {
          was_existing_project: Boolean(current.cloudId),
        });
        await refreshExperiences(userId);
      } catch (err) {
        setSaveError(
          err instanceof Error ? err.message : 'Could not save this project.',
        );
      } finally {
        setIsSavingProject(false);
      }
    },
    [refreshExperiences],
  );

  // Hydrate Supabase auth session and handle first-sign-in browser migration
  useEffect(() => {
    if (!supabase) return;

    const handleAuthenticatedUser = async (activeUser: User) => {
      if (
        identifiedUserIdRef.current &&
        identifiedUserIdRef.current !== activeUser.id
      ) {
        resetPostHogIdentity();
      }
      if (identifiedUserIdRef.current !== activeUser.id) {
        posthog.identify(
          activeUser.id,
          activeUser.email ? { email: activeUser.email } : undefined,
        );
        identifiedUserIdRef.current = activeUser.id;
      }

      setUser(activeUser);
      const pendingSave =
        window.localStorage.getItem(PENDING_SAVE_STORAGE_KEY) === '1';

      if (pendingSave) {
        window.localStorage.removeItem(PENDING_SAVE_STORAGE_KEY);
        await performSaveToCloud(activeUser.id, true);
        return;
      }

      const current = projectRef.current;
      const hasUnsavedBrowserProgress =
        current.projectTitle.trim().length > 0 &&
        current.messages.length > 0 &&
        !current.cloudId;

      if (hasUnsavedBrowserProgress && !hasMigratedUser(activeUser.id)) {
        try {
          const saved = await saveExperienceToCloud(activeUser.id, current);
          markUserMigrated(activeUser.id);
          setProject((prev) => ({ ...prev, cloudId: saved.id }));
        } catch {
          // Non-blocking if table isn't created yet
        }
      }

      await refreshExperiences(activeUser.id);
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        void handleAuthenticatedUser(data.session.user);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) {
          void handleAuthenticatedUser(session.user);
        } else {
          resetPostHogIdentity();
          setUser(null);
          setExperiences([]);
        }
      },
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [performSaveToCloud, refreshExperiences]);

  const hasResumableDraft =
    project.messages.length > 0 && project.projectTitle.trim().length > 0;

  const handleGoHome = () => {
    updateProject((prev) => ({ ...prev, screen: 'home' }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartNewFromHome = () => {
    if (hasResumableDraft) {
      clearProjectStorage();
      setProject({ ...createEmptyProject(), screen: 'start' });
    } else {
      updateProject((prev) => ({ ...prev, screen: 'start' }));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResumeDraft = () => {
    const targetScreen = project.bulletsSeeded ? 'review' : 'interview';
    updateProject((prev) => ({ ...prev, screen: targetScreen }));
    if (targetScreen !== 'interview') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleStartInterview = (data: {
    projectTitle: string;
    roleAtTime: string;
    pastedNotes: string;
    hiddenNames: HiddenNameRule[];
  }) => {
    const hasExistingInterview = project.messages.length > 0;
    if (!hasExistingInterview) {
      persistInterviewScrollY(null);
    }

    updateProject((prev) => {
      const existing = prev.messages.length > 0;
      return {
        ...prev,
        ...data,
        screen: 'interview',
        currentElementIndex: existing ? prev.currentElementIndex : 0,
        interviewScrollY: existing ? prev.interviewScrollY : null,
        messages: existing ? prev.messages : createOpeningMessages('goal'),
      };
    });

    if (!hasExistingInterview) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    const hiddenNameRuleCount = data.hiddenNames.filter(
      (rule) => rule.original.trim() || rule.replacement.trim(),
    ).length;
    const projectStartAttributes = {
      has_pasted_notes: Boolean(data.pastedNotes),
      hidden_name_rule_count: hiddenNameRuleCount,
      resumed_interview: hasExistingInterview,
    };
    posthog.capture('project_started', projectStartAttributes);
    posthog.logger.info('worklore interview started', projectStartAttributes);
  };

  const handleFinishToReview = () => {
    updateProject((prev) => {
      const bullets = prev.bulletsSeeded
        ? prev.bullets
        : seedBulletsFromElements(prev.elements);
      return {
        ...prev,
        screen: 'review',
        bullets,
        bulletsSeeded: true,
      };
    });
    posthog.capture('interview_completed');
    posthog.logger.info('worklore interview completed');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAnswerMissingElement = (elementIndex: number) => {
    const def = ELEMENT_DEFINITIONS[elementIndex];
    if (!def) return;

    persistInterviewScrollY(null);
    updateProject((prev) => {
      const lastMsg = prev.messages[prev.messages.length - 1];
      const alreadyAskingThis =
        lastMsg?.sender === 'interviewer' && lastMsg.elementKey === def.key;

      return {
        ...prev,
        screen: 'interview',
        currentElementIndex: elementIndex,
        activeFollowUpPrompt: null,
        interviewScrollY: null,
        messages: alreadyAskingThis
          ? prev.messages
          : [
              ...prev.messages,
              {
                id: makeId('msg'),
                sender: 'interviewer',
                elementKey: def.key,
                text: def.question,
                kind: 'question',
                timestamp: Date.now(),
              },
            ],
      };
    });
  };

  const handleRebuildAnother = () => {
    clearProjectStorage();
    setJustSavedTitle(null);
    setProject({ ...createEmptyProject(), screen: 'start' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveThisProject = async () => {
    setSaveError(null);
    if (!user) {
      window.localStorage.setItem(PENDING_SAVE_STORAGE_KEY, '1');
      setAuthReason('save_project');
      setAuthModalOpen(true);
      return;
    }
    await performSaveToCloud(user.id, true);
  };

  const handleGoExperiences = () => {
    if (!user) {
      setAuthReason('header');
      setAuthModalOpen(true);
      return;
    }
    setJustSavedTitle(null);
    updateProject((prev) => ({ ...prev, screen: 'experiences' }));
    void refreshExperiences(user.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = async () => {
    window.localStorage.removeItem(PENDING_SAVE_STORAGE_KEY);
    resetPostHogIdentity();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setExperiences([]);
    setJustSavedTitle(null);
    if (project.screen === 'experiences') {
      updateProject((prev) => ({ ...prev, screen: 'home' }));
    }
  };

  const handleContinueExperience = (record: SavedExperienceRecord) => {
    const hydrated = recordToWorkloreProject(record);
    setJustSavedTitle(null);
    setProject(hydrated);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteExperience = async (experienceId: string) => {
    if (!user) return;
    await deleteExperienceFromCloud(user.id, experienceId);
    posthog.capture('experience_deleted');
    setExperiences((prev) => prev.filter((item) => item.id !== experienceId));
    if (project.cloudId === experienceId) {
      setProject((prev) => ({ ...prev, cloudId: null }));
    }
  };

  const handleAuthSuccess = () => {
    setAuthModalOpen(false);
    // onAuthStateChange handles saving if pendingSave was set, or refreshing list
  };

  const activeScreen =
    project.screen === 'experiences' && !user ? 'home' : project.screen;

  return (
    <div className="relative flex min-h-screen flex-col bg-[#F7F2EA] text-[#2A1A24]">
      <div
        className="paper-grain pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
      />
      <Header
        userEmail={user?.email ?? null}
        activeScreen={activeScreen}
        onGoHome={handleGoHome}
        onOpenSignIn={() => {
          setAuthReason('header');
          setAuthModalOpen(true);
        }}
        onGoExperiences={handleGoExperiences}
        onSignOut={() => void handleSignOut()}
      />

      <div className="relative z-10 flex-1">
        {activeScreen === 'home' && (
          <HomepageScreen
            onStartNew={handleStartNewFromHome}
            hasResumableDraft={hasResumableDraft}
            resumableTitle={project.projectTitle}
            resumableScreen={project.bulletsSeeded ? 'review' : 'interview'}
            onResumeDraft={handleResumeDraft}
          />
        )}

        {activeScreen === 'start' && (
          <StartScreen
            initialTitle={project.projectTitle}
            initialRole={project.roleAtTime}
            initialNotes={project.pastedNotes}
            initialHiddenNames={project.hiddenNames}
            onBack={handleGoHome}
            onStartInterview={handleStartInterview}
          />
        )}

        {activeScreen === 'interview' && (
          <InterviewScreen
            project={project}
            onUpdateProject={updateProject}
            onEditSetup={() =>
              updateProject((prev) => ({ ...prev, screen: 'start' }))
            }
            onFinishToReview={handleFinishToReview}
          />
        )}

        {activeScreen === 'review' && (
          <ReviewScreen
            project={project}
            isSavingProject={isSavingProject}
            saveError={saveError}
            onUpdateProject={updateProject}
            onEditAnswers={() =>
              updateProject((prev) => ({ ...prev, screen: 'interview' }))
            }
            onAnswerMissingElement={handleAnswerMissingElement}
            onSaveProject={() => void handleSaveThisProject()}
            onRebuildAnother={handleRebuildAnother}
          />
        )}

        {activeScreen === 'experiences' && user && (
          <ExperiencesScreen
            experiences={experiences}
            loading={experiencesLoading}
            error={experiencesError}
            justSavedTitle={justSavedTitle}
            onDismissJustSaved={() => setJustSavedTitle(null)}
            onAddExperience={handleRebuildAnother}
            onContinueExperience={handleContinueExperience}
            onDeleteExperience={handleDeleteExperience}
          />
        )}
      </div>

      <div className="relative z-10">
        <Footer onOpenPrivacy={() => setPrivacyModalOpen(true)} />
      </div>

      <AuthModal
        open={authModalOpen}
        reason={authReason}
        onClose={() => {
          setAuthModalOpen(false);
          if (authReason === 'save_project') {
            window.localStorage.removeItem(PENDING_SAVE_STORAGE_KEY);
          }
        }}
        onSuccess={handleAuthSuccess}
        onBeforeOAuthRedirect={() => {
          if (authReason === 'save_project') {
            window.localStorage.setItem(PENDING_SAVE_STORAGE_KEY, '1');
          }
        }}
      />

      <PrivacyModal
        open={privacyModalOpen}
        onClose={() => setPrivacyModalOpen(false)}
      />
    </div>
  );
}
