import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { Check, X } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { ExperiencesScreen } from './components/ExperiencesScreen';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomepageScreen } from './components/HomepageScreen';
import { InterviewScreen } from './components/InterviewScreen';
import { PrivacyModal } from './components/PrivacyModal';
import { ReviewScreen } from './components/ReviewScreen';
import { SignInScreen } from './components/SignInScreen';
import { StartScreen } from './components/StartScreen';
import {
  consumeInternalAnalyticsToast,
  consumePendingOAuthSignIn,
  identifyUser,
  resetAnalytics,
  trackEvent,
} from './lib/analytics';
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
  applyHiddenNamesPlainText,
  clearProjectStorage,
  createEmptyProject,
  createOpeningMessages,
  ELEMENT_DEFINITIONS,
  getStorySummaryStats,
  loadProject,
  makeId,
  persistInterviewScrollY,
  saveProject,
} from './utils/workloreEngine';

const PENDING_SAVE_STORAGE_KEY = 'worklore.pendingSaveAfterAuth';
const POST_AUTH_DESTINATION_KEY = 'worklore.postAuthDestination';

export default function App() {
  const [project, setProject] = useState<WorkloreProject>(() => loadProject());
  const projectRef = useRef<WorkloreProject>(project);
  projectRef.current = project;

  const [user, setUser] = useState<User | null>(null);
  const [signInPageOpen, setSignInPageOpen] = useState(false);
  const signInPageOpenRef = useRef(signInPageOpen);
  signInPageOpenRef.current = signInPageOpen;

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<'save_project' | 'header'>(
    'header',
  );
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);

  const [experiences, setExperiences] = useState<SavedExperienceRecord[]>([]);
  const [experiencesLoading, setExperiencesLoading] = useState(false);
  const [experiencesError, setExperiencesError] = useState<string | null>(null);

  const [isSavingProject, setIsSavingProject] = useState(false);
  const [saveToast, setSaveToast] = useState<'success' | 'error' | null>(null);
  const [analyticsToast, setAnalyticsToast] = useState<string | null>(() =>
    consumeInternalAnalyticsToast(),
  );

  useEffect(() => {
    if (!analyticsToast) return;
    const timer = window.setTimeout(() => setAnalyticsToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [analyticsToast]);

  useEffect(() => {
    if (saveToast !== 'success') return;
    const timer = window.setTimeout(() => setSaveToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [saveToast]);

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

  const performSaveToCloud = useCallback(
    async (userId: string, navigateToExperiences: boolean) => {
      const current = projectRef.current;
      setIsSavingProject(true);
      setSaveToast(null);
      try {
        const saved = await saveExperienceToCloud(userId, current);
        trackEvent('project_saved');
        setProject((prev) => ({
          ...prev,
          cloudId: saved.id,
          screen: navigateToExperiences ? 'experiences' : prev.screen,
        }));
        setSaveToast('success');
        if (navigateToExperiences) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        await refreshExperiences(userId);
      } catch {
        setSaveToast('error');
      } finally {
        setIsSavingProject(false);
      }
    },
    [refreshExperiences],
  );

  // Hydrate Supabase auth session and route post-sign-in actions while preserving localStorage
  useEffect(() => {
    if (!supabase) return;

    const handleAuthenticatedUser = async (activeUser: User) => {
      setUser(activeUser);
      identifyUser(activeUser.id);

      const pendingOAuth = consumePendingOAuthSignIn();
      if (pendingOAuth === 'google') {
        const createdAtMs = activeUser.created_at
          ? new Date(activeUser.created_at).getTime()
          : 0;
        const lastSignInMs = activeUser.last_sign_in_at
          ? new Date(activeUser.last_sign_in_at).getTime()
          : Date.now();
        if (
          createdAtMs > 0 &&
          Math.abs(lastSignInMs - createdAtMs) < 60_000
        ) {
          trackEvent('signup_completed', { method: 'google' });
        }
      }

      const pendingSave =
        window.localStorage.getItem(PENDING_SAVE_STORAGE_KEY) === '1';
      const postAuthDestination = window.localStorage.getItem(
        POST_AUTH_DESTINATION_KEY,
      );

      if (pendingSave) {
        window.localStorage.removeItem(PENDING_SAVE_STORAGE_KEY);
        window.localStorage.removeItem(POST_AUTH_DESTINATION_KEY);
        setAuthModalOpen(false);
        setSignInPageOpen(false);
        await performSaveToCloud(activeUser.id, true);
        return;
      }

      if (
        postAuthDestination === 'experiences' ||
        signInPageOpenRef.current
      ) {
        window.localStorage.removeItem(POST_AUTH_DESTINATION_KEY);
        setSignInPageOpen(false);
        setAuthModalOpen(false);
        setProject((prev) => ({ ...prev, screen: 'experiences' }));
        window.scrollTo({ top: 0, behavior: 'smooth' });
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
          setUser(null);
          setExperiences([]);
          resetAnalytics();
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
    setSignInPageOpen(false);
    updateProject((prev) => ({ ...prev, screen: 'home' }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToSection = (sectionId: string) => {
    const scrollToSection = () => {
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    if (!signInPageOpen && activeScreen === 'home') {
      scrollToSection();
      return;
    }

    setSignInPageOpen(false);
    updateProject((prev) => ({ ...prev, screen: 'home' }));
    // Wait for the homepage to render before scrolling
    window.setTimeout(scrollToSection, 80);
  };

  const handleStartNewFromHome = () => {
    setSignInPageOpen(false);
    if (hasResumableDraft) {
      clearProjectStorage();
      setProject({ ...createEmptyProject(), screen: 'start' });
    } else {
      updateProject((prev) => ({ ...prev, screen: 'start' }));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResumeDraft = () => {
    setSignInPageOpen(false);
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
      trackEvent('interview_started');
      // Retention signal: a signed-in user starting another project
      const otherSaved = experiences.filter((e) => e.id !== project.cloudId).length;
      if (user && otherSaved >= 1) {
        trackEvent('second_project_started', { saved_projects: otherSaved });
      }
    }

    updateProject((prev) => {
      const existing = prev.messages.length > 0;
      const rules = data.hiddenNames;
      return {
        ...prev,
        projectTitle: applyHiddenNamesPlainText(data.projectTitle, rules),
        roleAtTime: applyHiddenNamesPlainText(data.roleAtTime, rules),
        pastedNotes: applyHiddenNamesPlainText(data.pastedNotes, rules),
        hiddenNames: rules,
        screen: 'interview',
        currentElementIndex: existing ? prev.currentElementIndex : 0,
        interviewScrollY: existing ? prev.interviewScrollY : null,
        messages: existing ? prev.messages : createOpeningMessages('goal'),
      };
    });

    if (!hasExistingInterview) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleFinishToReview = () => {
    const current = projectRef.current;
    if (!current.bulletsSeeded) {
      if (current.currentElementIndex < ELEMENT_DEFINITIONS.length) {
        trackEvent('record_completed', {
          story_strength: getStorySummaryStats(current.elements)
            .coveredOrEstimateCount,
          questions_asked: current.messages.filter((m) => m.sender === 'interviewer')
            .length,
        });
      }
    }

    updateProject((prev) => ({
      ...prev,
      screen: 'review',
    }));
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
    setProject({ ...createEmptyProject(), screen: 'start' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveThisProject = async () => {
    trackEvent('save_clicked', { signed_in: Boolean(user) });
    setSaveToast(null);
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
      setSignInPageOpen(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setSignInPageOpen(false);
    updateProject((prev) => ({ ...prev, screen: 'experiences' }));
    void refreshExperiences(user.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = async () => {
    window.localStorage.removeItem(PENDING_SAVE_STORAGE_KEY);
    window.localStorage.removeItem(POST_AUTH_DESTINATION_KEY);
    if (supabase) {
      await supabase.auth.signOut();
    }
    resetAnalytics();
    setUser(null);
    setExperiences([]);
    setSaveToast(null);
    setSignInPageOpen(false);
    if (project.screen === 'experiences') {
      updateProject((prev) => ({ ...prev, screen: 'home' }));
    }
  };

  const handleContinueExperience = (record: SavedExperienceRecord) => {
    const hydrated = recordToWorkloreProject(record);
    setSignInPageOpen(false);
    setProject(hydrated);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteExperience = async (experienceId: string) => {
    if (!user) return;
    await deleteExperienceFromCloud(user.id, experienceId);
    setExperiences((prev) => prev.filter((item) => item.id !== experienceId));
    if (project.cloudId === experienceId) {
      setProject((prev) => ({ ...prev, cloudId: null }));
    }
  };

  const handleAuthSuccess = () => {
    setAuthModalOpen(false);
    setSignInPageOpen(false);
    // onAuthStateChange handles saving if pendingSave was set, or navigating to experiences
  };

  const activeScreen =
    project.screen === 'experiences' && !user ? 'home' : project.screen;

  return (
    <div className="relative flex min-h-screen flex-col bg-[#FBF7F4] text-[#2A1A24]">
      <Header
        userEmail={user?.email ?? null}
        activeScreen={signInPageOpen ? 'signin' : activeScreen}
        onGoHome={user ? handleGoExperiences : handleGoHome}
        onOpenSignIn={() => {
          setSignInPageOpen(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onGoExperiences={handleGoExperiences}
        onSignOut={() => void handleSignOut()}
      />

      <div className="relative z-10 flex-1">
        {signInPageOpen && (
          <SignInScreen
            onBack={() => setSignInPageOpen(false)}
            onSuccess={handleAuthSuccess}
            onBeforeOAuthRedirect={() => {
              window.localStorage.setItem(
                POST_AUTH_DESTINATION_KEY,
                'experiences',
              );
            }}
          />
        )}

        {!signInPageOpen && activeScreen === 'home' && (
          <HomepageScreen
            onStartNew={handleStartNewFromHome}
            hasResumableDraft={hasResumableDraft}
            resumableTitle={project.projectTitle}
            resumableScreen={project.bulletsSeeded ? 'review' : 'interview'}
            onResumeDraft={handleResumeDraft}
          />
        )}

        {!signInPageOpen && activeScreen === 'start' && (
          <StartScreen
            initialTitle={project.projectTitle}
            initialRole={project.roleAtTime}
            initialNotes={project.pastedNotes}
            initialHiddenNames={project.hiddenNames}
            onBack={handleGoHome}
            onStartInterview={handleStartInterview}
          />
        )}

        {!signInPageOpen && activeScreen === 'interview' && (
          <InterviewScreen
            project={project}
            onUpdateProject={updateProject}
            onEditSetup={() =>
              updateProject((prev) => ({ ...prev, screen: 'start' }))
            }
            onFinishToReview={handleFinishToReview}
          />
        )}

        {!signInPageOpen && activeScreen === 'review' && (
          <ReviewScreen
            project={project}
            isSavingProject={isSavingProject}
            onUpdateProject={updateProject}
            onEditAnswers={() =>
              updateProject((prev) => ({ ...prev, screen: 'interview' }))
            }
            onAnswerMissingElement={handleAnswerMissingElement}
            onSaveProject={() => void handleSaveThisProject()}
            onRebuildAnother={handleRebuildAnother}
          />
        )}

        {!signInPageOpen && activeScreen === 'experiences' && user && (
          <ExperiencesScreen
            experiences={experiences}
            userEmail={user.email ?? null}
            loading={experiencesLoading}
            error={experiencesError}
            onAddExperience={handleRebuildAnother}
            onContinueExperience={handleContinueExperience}
            onDeleteExperience={handleDeleteExperience}
          />
        )}
      </div>

      <div className="relative z-10">
        <Footer
          onOpenPrivacy={() => setPrivacyModalOpen(true)}
          onGoToSection={handleGoToSection}
          isSignedIn={Boolean(user)}
          hasDraft={hasResumableDraft}
          onStartNew={handleStartNewFromHome}
          onResumeDraft={handleResumeDraft}
          onOpenSignIn={() => {
            setSignInPageOpen(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onGoExperiences={handleGoExperiences}
          variant={!signInPageOpen && activeScreen === 'home' ? 'full' : 'compact'}
        />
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

      {saveToast === 'success' && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3 text-sm font-medium text-[#2A1A24] shadow-[0_14px_36px_rgba(42,26,36,0.16)] sm:w-auto"
        >
          <span className="inline-flex items-center gap-2">
            <Check
              className="h-4 w-4 shrink-0 text-[#5B2147]"
              aria-hidden="true"
            />
            <span>Saved to your account</span>
          </span>
          <button
            type="button"
            onClick={() => setSaveToast(null)}
            aria-label="Close notification"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {saveToast === 'error' && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-6 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3 text-sm font-medium text-[#2A1A24] shadow-[0_14px_36px_rgba(42,26,36,0.16)] sm:w-auto"
        >
          <span className="text-[#B91C1C]">Couldn&apos;t save. Try again.</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isSavingProject}
              onClick={() => void handleSaveThisProject()}
              className="rounded-[8px] bg-[#5B2147] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {isSavingProject ? 'Saving…' : 'Retry'}
            </button>
            <button
              type="button"
              onClick={() => setSaveToast(null)}
              aria-label="Close notification"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {analyticsToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-[10px] bg-[#2A1A24] px-4 py-2.5 text-xs font-medium text-[#FBF7F4] shadow-[0_12px_28px_rgba(42,26,36,0.22)]"
        >
          {analyticsToast}
        </div>
      )}
    </div>
  );
}
