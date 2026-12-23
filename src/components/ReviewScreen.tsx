import {
  KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import {
  BulletType,
  ElementKey,
  ResumeBullet,
  WorkloreProject,
} from '../types/worklore';
import {
  applyHiddenNamesPlainText,
  applyVerbToBulletText,
  buildAllMaskedAnswersText,
  buildFallbackBulletForType,
  containsOriginalHiddenName,
  describeBlockedDraft,
  findUnfoundedLeadershipWord,
  findUnfoundedNumbers,
  findUnfoundedScaleWords,
  findSensitiveTopic,
  buildFallbackBullets,
  BULLET_META,
  BULLET_ORDER,
  bulletHasApproximateNumber,
  bulletUsesNumberFromApproximateAnswer,
  composeBulletParts,
  dedupeElementAnswers,
  ELEMENT_DEFINITIONS,
  ELEMENT_MAP,
  evaluateElementStatus,
  extractFirstSentence,
  extractLeadingVerb,
  extractVerbsFromAnswers,
  getCombinedElementAnswer,
  getDisplayedElementAnswer,
  getPreferredResultAnswer,
  makeId,
  mergeElementAnswers,
  normalizeStatus,
  traceBulletNumbers,
  validateAiBullet,
  findMissingOriginalFacts,
} from '../utils/workloreEngine';
import { MaskedText } from './MaskedText';
import { StatusIndicator } from './StatusIndicator';
import { InterviewAnswers } from './InterviewAnswers';
import { AskTeammateModal } from './AskTeammateModal';

interface ReviewScreenProps {
  project: WorkloreProject;
  isSavingProject?: boolean;
  saveError?: string | null;
  onUpdateProject: (updater: (prev: WorkloreProject) => WorkloreProject) => void;
  onEditAnswers: () => void;
  onAnswerMissingElement: (elementIndex: number) => void;
  onSaveProject: () => void;
  onRebuildAnother: () => void;
}

interface GeneratedBulletPayload {
  type: BulletType;
  text: string;
  sources: string[];
  has_estimate: boolean;
}

const BULLET_FEEDBACK_REASONS = [
  'Not what I did',
  'Number is wrong',
  'Overstates my role',
  'Too vague',
  'Wording',
] as const;

type BulletFeedbackReason = (typeof BULLET_FEEDBACK_REASONS)[number];

interface BulletFeedbackState {
  rating: 'up' | 'down';
  reasons: BulletFeedbackReason[];
}

// Which bullets draw on which story answer, so edits can refresh the right ones
const ELEMENT_TO_BULLET_TYPES: Partial<Record<ElementKey, ResumeBullet['type'][]>> = {
  actions: ['result', 'ownership'],
  result: ['result'],
  decisions: ['decision'],
  role: ['ownership'],
};

export function ReviewScreen({
  project,
  isSavingProject = false,
  saveError = null,
  onUpdateProject,
  onEditAnswers,
  onAnswerMissingElement,
  onSaveProject,
  onRebuildAnother,
}: ReviewScreenProps) {
  const [editingKey, setEditingKey] = useState<ElementKey | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [highlightedKey, setHighlightedKey] = useState<ElementKey | null>(null);
  const [staleElementKey, setStaleElementKey] = useState<ElementKey | null>(null);
  const [isUpdatingStale, setIsUpdatingStale] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [askKey, setAskKey] = useState<ElementKey | null>(null);

  const hasAnyAnswer = useMemo(
    () =>
      ELEMENT_DEFINITIONS.some(
        (def) =>
          normalizeStatus(project.elements[def.key].status) !== 'missing' &&
          getCombinedElementAnswer(project.elements[def.key]).length > 0,
      ),
    [project.elements],
  );

  const shouldAutoGenerateOnOpen = useMemo(() => {
    if (!hasAnyAnswer) return false;
    if (!project.bulletsSeeded) return true;
    const active = project.bullets.filter((b) => b.isActive);
    const hasAiOrUserEdited = active.some(
      (b) => b.source === 'ai' || Boolean(b.userEdited),
    );
    return !hasAiOrUserEdited;
  }, [hasAnyAnswer, project.bullets, project.bulletsSeeded]);

  const [isGeneratingBullets, setIsGeneratingBullets] = useState(
    shouldAutoGenerateOnOpen,
  );
  const [isGeneratingSlow, setIsGeneratingSlow] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [rewriteLoadingId, setRewriteLoadingId] = useState<string | null>(null);
  const [rewriteNotices, setRewriteNotices] = useState<Record<string, string>>(
    {},
  );
  const [bulletFeedback, setBulletFeedback] = useState<
    Record<string, BulletFeedbackState>
  >({});
  const [editingBulletId, setEditingBulletId] = useState<string | null>(null);
  const [bulletEditDraft, setBulletEditDraft] = useState('');
  const [expandedSources, setExpandedSources] = useState<
    Record<string, boolean>
  >({});

  const storyRefs = useRef<Partial<Record<ElementKey, HTMLDivElement | null>>>(
    {},
  );
  const inlineBulletInputRef = useRef<HTMLTextAreaElement | null>(null);
  const editingBulletStartRef = useRef<string>('');
  const generationInFlightRef = useRef(false);
  const hasAutoTriggeredRef = useRef(false);
  const isMountedRef = useRef(true);
  const retryTimerRef = useRef<number | null>(null);
  const feedbackTimersRef = useRef<Record<string, number>>({});
  const pendingFeedbackPayloadRef = useRef<
    Record<
      string,
      {
        bullet_type: BulletType;
        rating: 'up' | 'down';
        reasons: BulletFeedbackReason[];
      }
    >
  >({});

  const allMaskedAnswersText = useMemo(
    () => buildAllMaskedAnswersText(project.elements, project.hiddenNames),
    [project.elements, project.hiddenNames],
  );

  const userAnswerVerbs = useMemo(
    () => extractVerbsFromAnswers(allMaskedAnswersText),
    [allMaskedAnswersText],
  );

  const hiddenNameLabels = useMemo(
    () =>
      Array.from(
        new Set(
          (project.hiddenNames ?? [])
            .filter((rule) => rule.original.trim().length > 0)
            .map((rule) => rule.replacement.trim() || 'a company')
            .filter(Boolean),
        ),
      ),
    [project.hiddenNames],
  );

  const buildMaskedAnswersPayload = useCallback(() => {
    const mask = (text: string) =>
      applyHiddenNamesPlainText(text, project.hiddenNames);

    const maskedPayloadAnswers = {
      goal:
        normalizeStatus(project.elements.goal.status) === 'missing'
          ? ''
          : mask(getCombinedElementAnswer(project.elements.goal)).slice(0, 2000),
      problem:
        normalizeStatus(project.elements.problem.status) === 'missing'
          ? ''
          : mask(getCombinedElementAnswer(project.elements.problem)).slice(
              0,
              2000,
            ),
      role:
        normalizeStatus(project.elements.role.status) === 'missing'
          ? ''
          : mask(getCombinedElementAnswer(project.elements.role)).slice(0, 2000),
      decisions:
        normalizeStatus(project.elements.decisions.status) === 'missing'
          ? ''
          : mask(getCombinedElementAnswer(project.elements.decisions)).slice(
              0,
              2000,
            ),
      what_you_did:
        normalizeStatus(project.elements.actions.status) === 'missing'
          ? ''
          : mask(getCombinedElementAnswer(project.elements.actions)).slice(
              0,
              2000,
            ),
      result:
        normalizeStatus(project.elements.result.status) === 'missing'
          ? ''
          : mask(getPreferredResultAnswer(project.elements.result)).slice(
              0,
              2000,
            ),
    };

    const statuses = {
      goal: normalizeStatus(project.elements.goal.status),
      problem: normalizeStatus(project.elements.problem.status),
      role: normalizeStatus(project.elements.role.status),
      decisions: normalizeStatus(project.elements.decisions.status),
      what_you_did: normalizeStatus(project.elements.actions.status),
      result: normalizeStatus(project.elements.result.status),
    };

    return { mask, maskedPayloadAnswers, statuses };
  }, [project.elements, project.hiddenNames]);

  const buildInterviewAnswersRequest = useCallback(() => {
    const { mask, maskedPayloadAnswers, statuses } = buildMaskedAnswersPayload();
    const corpus = buildAllMaskedAnswersText(project.elements, project.hiddenNames, [
      project.projectTitle,
      project.roleAtTime,
      project.pastedNotes,
      ...hiddenNameLabels,
    ]);
    const body = JSON.stringify({
      projectTitle: mask(project.projectTitle).slice(0, 300),
      roleAtTime: mask(project.roleAtTime).slice(0, 300),
      pastedNotes: mask(project.pastedNotes).slice(0, 1000),
      hiddenNameLabels,
      answers: maskedPayloadAnswers,
      statuses,
    });
    return { body, corpus };
  }, [
    buildMaskedAnswersPayload,
    hiddenNameLabels,
    project.elements,
    project.hiddenNames,
    project.pastedNotes,
    project.projectTitle,
    project.roleAtTime,
  ]);

  const classifyFallbackReason = (
    err: unknown,
    aborted: boolean,
  ): 'timeout' | 'rate_limit' | 'error' => {
    if (
      aborted ||
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.message === 'HTTP 504')
    ) {
      return 'timeout';
    }
    if (err instanceof Error && err.message === 'HTTP 429') {
      return 'rate_limit';
    }
    return 'error';
  };

  const generateBulletsFromAnswers = useCallback(async () => {
    if (generationInFlightRef.current) return;
    generationInFlightRef.current = true;
    setGenerationFailed(false);
    setIsGeneratingSlow(false);
    setIsGeneratingBullets(true);

    const { mask, maskedPayloadAnswers, statuses } =
      buildMaskedAnswersPayload();

    const validationCorpus = buildAllMaskedAnswersText(
      project.elements,
      project.hiddenNames,
      [
        project.projectTitle,
        project.roleAtTime,
        project.pastedNotes,
        ...hiddenNameLabels,
      ],
    );

    const requestBody = JSON.stringify({
      projectTitle: mask(project.projectTitle).slice(0, 300),
      roleAtTime: mask(project.roleAtTime).slice(0, 300),
      pastedNotes: mask(project.pastedNotes).slice(0, 1000),
      hiddenNameLabels,
      answers: maskedPayloadAnswers,
      statuses,
    });

    let lastReason: 'timeout' | 'rate_limit' | 'error' = 'error';
    let generatedBullets: ResumeBullet[] | null = null;

    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (!isMountedRef.current) return;

        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 30000);

        try {
          const response = await fetch('/api/generate-bullets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: requestBody,
          });

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }

          const data = (await response.json()) as {
            bullets?: GeneratedBulletPayload[];
          };

          if (!Array.isArray(data.bullets) || data.bullets.length === 0) {
            throw new Error('Malformed bullets payload');
          }

          if (!isMountedRef.current) return;

          generatedBullets = BULLET_ORDER.map((type, idx) => {
            const aiItem =
              data.bullets?.find((b) => b && b.type === type) ??
              data.bullets?.[idx];
            const rawOriginal =
              aiItem && typeof aiItem.text === 'string'
                ? aiItem.text.trim()
                : '';
            const hadEstimateTag = /\(estimate\)\s*$/i.test(rawOriginal);
            const rawText = rawOriginal
              .replace(/\s*\(estimate\)\s*$/i, '')
              .trim();

            const check = validateAiBullet(
              rawText,
              validationCorpus,
              project.hiddenNames,
            );
            // A real bullet needs a verb, an object and some context
            const isFragment =
              rawText.length > 0 && rawText.split(/\s+/).filter(Boolean).length < 5;

            if (!check.valid || isFragment) {
              const fallback = buildFallbackBulletForType(
                type,
                project.elements,
                project.hiddenNames,
              );
              if (!check.valid) {
                trackEvent('guardrail_blocked', { reason: check.reason ?? 'number' });
              }
              return check.valid
                ? fallback
                : {
                    ...fallback,
                    guardNote: describeBlockedDraft(
                      rawText,
                      validationCorpus,
                      check.reason,
                    ),
                  };
            }

            const primaryMissing =
              (type === 'result' &&
                statuses.what_you_did === 'missing' &&
                statuses.result === 'missing') ||
              (type === 'decision' && statuses.decisions === 'missing') ||
              (type === 'ownership' && statuses.role === 'missing');

            if (!rawText && !primaryMissing) {
              return buildFallbackBulletForType(
                type,
                project.elements,
                project.hiddenNames,
              );
            }

            const maskedText = mask(rawText);
            const leadingVerb = extractLeadingVerb(maskedText);
            const hasEst = bulletHasApproximateNumber(
              maskedText,
              Boolean(aiItem?.has_estimate) ||
                hadEstimateTag ||
                bulletUsesNumberFromApproximateAnswer(
                  maskedText,
                  project.elements,
                  project.hiddenNames,
                ),
            );

            return {
              id: makeId('bullet'),
              type,
              verb: leadingVerb,
              text: maskedText,
              what: '',
              how: '',
              result: '',
              isActive: true,
              source: rawText ? 'ai' : 'fallback',
              userEdited: false,
              hasEstimate: hasEst,
              acceptedBullet: null,
              acceptedSources: Array.isArray(aiItem?.sources)
                ? aiItem.sources
                : BULLET_META[type].sourceKeys,
            };
          });
          break;
        } catch (err) {
          lastReason = classifyFallbackReason(err, controller.signal.aborted);
        } finally {
          window.clearTimeout(timeoutId);
        }

        if (!generatedBullets && attempt === 0) {
          await new Promise<void>((resolve) => {
            retryTimerRef.current = window.setTimeout(() => {
              retryTimerRef.current = null;
              resolve();
            }, 2000);
          });
        }
      }

      if (generatedBullets && isMountedRef.current) {
        const finalBullets = generatedBullets;
        setGenerationFailed(false);
        onUpdateProject((prev) => ({
          ...prev,
          bullets: finalBullets,
          bulletsSeeded: true,
        }));
        trackEvent('bullets_generated');
      } else if (!generatedBullets && isMountedRef.current) {
        setGenerationFailed(true);
        const fallback = buildFallbackBullets(
          project.elements,
          project.hiddenNames,
        );
        onUpdateProject((prev) => ({
          ...prev,
          bullets: fallback,
          bulletsSeeded: true,
        }));
        trackEvent('ai_fallback_used', { reason: lastReason });
        trackEvent('bullets_generated');
      }
    } finally {
      generationInFlightRef.current = false;
      if (isMountedRef.current) {
        setIsGeneratingBullets(false);
      }
    }
  }, [
    buildMaskedAnswersPayload,
    hiddenNameLabels,
    onUpdateProject,
    project.elements,
    project.hiddenNames,
    project.pastedNotes,
    project.projectTitle,
    project.roleAtTime,
  ]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isGeneratingBullets) {
      setIsGeneratingSlow(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsGeneratingSlow(true);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [isGeneratingBullets]);

  useEffect(() => {
    if (shouldAutoGenerateOnOpen && !hasAutoTriggeredRef.current) {
      hasAutoTriggeredRef.current = true;
      void generateBulletsFromAnswers();
    }
  }, [generateBulletsFromAnswers, shouldAutoGenerateOnOpen]);

  useEffect(() => {
    if (!editingBulletId) return;
    const el = inlineBulletInputRef.current;
    if (el) {
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [editingBulletId]);

  useEffect(() => {
    if (!highlightedKey) return;
    const timer = window.setTimeout(() => setHighlightedKey(null), 2200);
    return () => window.clearTimeout(timer);
  }, [highlightedKey]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const flushPendingFeedback = useCallback(() => {
    const timers = feedbackTimersRef.current;
    const payloads = pendingFeedbackPayloadRef.current;
    Object.keys(timers).forEach((bulletId) => {
      window.clearTimeout(timers[bulletId]);
      delete timers[bulletId];
      const payload = payloads[bulletId];
      if (payload) {
        delete payloads[bulletId];
        trackEvent('bullet_feedback', payload);
      }
    });
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', flushPendingFeedback);
    return () => {
      window.removeEventListener('pagehide', flushPendingFeedback);
      flushPendingFeedback();
    };
  }, [flushPendingFeedback]);

  const scheduleDownFeedbackEvent = useCallback(
    (
      bulletId: string,
      bulletType: BulletType,
      reasons: BulletFeedbackReason[],
      delayMs: number,
    ) => {
      if (feedbackTimersRef.current[bulletId]) {
        window.clearTimeout(feedbackTimersRef.current[bulletId]);
      }
      pendingFeedbackPayloadRef.current[bulletId] = {
        bullet_type: bulletType,
        rating: 'down',
        reasons: [...reasons],
      };
      feedbackTimersRef.current[bulletId] = window.setTimeout(() => {
        delete feedbackTimersRef.current[bulletId];
        const payload = pendingFeedbackPayloadRef.current[bulletId];
        delete pendingFeedbackPayloadRef.current[bulletId];
        if (payload) {
          trackEvent('bullet_feedback', payload);
        }
      }, delayMs);
    },
    [],
  );

  const handleBulletRating = (bullet: ResumeBullet, rating: 'up' | 'down') => {
    const existing = bulletFeedback[bullet.id];

    if (rating === 'up') {
      if (feedbackTimersRef.current[bullet.id]) {
        window.clearTimeout(feedbackTimersRef.current[bullet.id]);
        delete feedbackTimersRef.current[bullet.id];
      }
      delete pendingFeedbackPayloadRef.current[bullet.id];

      if (existing?.rating === 'up') return;

      setBulletFeedback((prev) => ({
        ...prev,
        [bullet.id]: { rating: 'up', reasons: [] },
      }));
      trackEvent('bullet_feedback', {
        bullet_type: bullet.type,
        rating: 'up',
        reasons: [],
      });
      return;
    }

    if (existing?.rating === 'down') return;

    setBulletFeedback((prev) => ({
      ...prev,
      [bullet.id]: { rating: 'down', reasons: [] },
    }));
    scheduleDownFeedbackEvent(bullet.id, bullet.type, [], 1500);
  };

  const handleToggleFeedbackReason = (
    bullet: ResumeBullet,
    reason: BulletFeedbackReason,
  ) => {
    const existing = bulletFeedback[bullet.id];
    const currentReasons = existing?.reasons ?? [];
    const nextReasons = currentReasons.includes(reason)
      ? currentReasons.filter((r) => r !== reason)
      : [...currentReasons, reason];

    setBulletFeedback((prev) => ({
      ...prev,
      [bullet.id]: {
        rating: 'down',
        reasons: nextReasons,
      },
    }));

    scheduleDownFeedbackEvent(bullet.id, bullet.type, nextReasons, 800);
  };

  const scrollToStoryElement = (key: ElementKey) => {
    const target = storyRefs.current[key];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedKey(key);
    }
  };

  const handleStartEditElement = (key: ElementKey) => {
    setEditingKey(key);
    setEditDraft(getDisplayedElementAnswer(project.elements[key]));
  };

  const handleSaveElement = (key: ElementKey) => {
    const masked = applyHiddenNamesPlainText(
      editDraft.trim(),
      project.hiddenNames,
    );
    const dedupedAnswers = masked ? dedupeElementAnswers([masked]) : [];
    const dedupedCombined =
      dedupedAnswers.length > 0 ? mergeElementAnswers(dedupedAnswers) : '';
    const prevEl = project.elements[key];
    const nextStatus = evaluateElementStatus(
      key,
      dedupedCombined,
      prevEl.isEstimateFlagged,
      prevEl.skippedOrNotSure && !dedupedCombined,
    );

    onUpdateProject((prev) => ({
      ...prev,
      elements: {
        ...prev.elements,
        [key]: {
          ...prev.elements[key],
          answerText: dedupedCombined,
          answers: dedupedAnswers,
          status: nextStatus,
          skippedOrNotSure: dedupedCombined
            ? false
            : prev.elements[key].skippedOrNotSure,
        },
      },
    }));
    setEditingKey(null);
    setEditDraft('');
    if (
      dedupedCombined !== (prevEl.answerText ?? '').trim() &&
      (ELEMENT_TO_BULLET_TYPES[key]?.length ?? 0) > 0
    ) {
      setStaleElementKey(key);
    }
  };

  // A teammate's reply joins the story as its own answer, credited by role,
  // so bullets can use it and the number check accepts its numbers.
  const handleAddTeammateReply = (key: ElementKey, reply: string, who: string) => {
    const role = who.replace(/^(?:the|my|our)\s+/i, '').trim();
    const credit = role ? `the ${role}` : 'a teammate';
    const entry = applyHiddenNamesPlainText(
      `According to ${credit}: ${reply}`,
      project.hiddenNames,
    );
    const prevEl = project.elements[key];
    const existing =
      Array.isArray(prevEl.answers) && prevEl.answers.length > 0
        ? prevEl.answers
        : prevEl.answerText?.trim()
          ? [prevEl.answerText.trim()]
          : [];
    const nextAnswers = dedupeElementAnswers([...existing, entry]);
    const combined = mergeElementAnswers(nextAnswers);
    const nextStatus = evaluateElementStatus(key, combined, prevEl.isEstimateFlagged, false);

    onUpdateProject((prev) => ({
      ...prev,
      elements: {
        ...prev.elements,
        [key]: {
          ...prev.elements[key],
          answerText: combined,
          answers: nextAnswers,
          status: nextStatus,
          skippedOrNotSure: false,
        },
      },
    }));
    setAskKey(null);
    window.setTimeout(() => scrollToStoryElement(key), 50);
    if ((ELEMENT_TO_BULLET_TYPES[key]?.length ?? 0) > 0) {
      setStaleElementKey(key);
    }
  };

  const activeBullets = project.bullets.filter((b) => b.isActive);
  const inactiveBullets = project.bullets.filter((b) => !b.isActive);

  const updateBullet = (
    id: string,
    patch: Partial<
      Pick<
        ResumeBullet,
        | 'verb'
        | 'text'
        | 'hasEstimate'
        | 'source'
        | 'userEdited'
        | 'acceptedBullet'
        | 'acceptedSources'
      >
    >,
  ) => {
    onUpdateProject((prev) => ({
      ...prev,
      bullets: prev.bullets.map((b) => {
        if (b.id !== id) return b;
        const nextText = patch.text !== undefined ? patch.text : b.text;
        const nextEstimate =
          patch.hasEstimate !== undefined
            ? bulletHasApproximateNumber(nextText, patch.hasEstimate)
            : bulletHasApproximateNumber(
                nextText,
                b.hasEstimate ||
                  bulletUsesNumberFromApproximateAnswer(
                    nextText,
                    prev.elements,
                    prev.hiddenNames,
                  ),
              );
        return {
          ...b,
          ...patch,
          hasEstimate: nextEstimate,
        };
      }),
    }));
  };

  const startInlineBulletEdit = (bullet: ResumeBullet) => {
    if (rewriteLoadingId === bullet.id) return;
    editingBulletStartRef.current = bullet.text;
    setBulletEditDraft(bullet.text);
    setEditingBulletId(bullet.id);
  };

  const commitInlineBulletEdit = (bullet: ResumeBullet) => {
    if (editingBulletId !== bullet.id) return;
    const nextVal = bulletEditDraft.replace(/\r?\n/g, ' ').trim();
    const startVal = editingBulletStartRef.current.trim();
    setEditingBulletId(null);

    if (nextVal !== startVal) {
      trackEvent('bullet_edited');
      updateBullet(bullet.id, {
        text: nextVal,
        verb: extractLeadingVerb(nextVal) || bullet.verb,
        userEdited: nextVal.length > 0,
      });
    }
  };

  const cancelInlineBulletEdit = () => {
    setEditingBulletId(null);
    setBulletEditDraft('');
  };

  const handleInlineBulletKeyDown = (
    e: ReactKeyboardEvent<HTMLTextAreaElement>,
    bullet: ResumeBullet,
  ) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      commitInlineBulletEdit(bullet);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelInlineBulletEdit();
    }
  };

  const handleRewriteBullet = async (bullet: ResumeBullet) => {
    if (rewriteLoadingId || isGeneratingBullets) return;

    if (editingBulletId === bullet.id) {
      setEditingBulletId(null);
    }

    setRewriteLoadingId(bullet.id);
    setRewriteNotices((prev) => {
      const next = { ...prev };
      delete next[bullet.id];
      return next;
    });

    const { mask, maskedPayloadAnswers, statuses } =
      buildMaskedAnswersPayload();

    const validationCorpus = buildAllMaskedAnswersText(
      project.elements,
      project.hiddenNames,
      [
        bullet.text,
        project.projectTitle,
        project.roleAtTime,
        project.pastedNotes,
        ...hiddenNameLabels,
      ],
    );

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    try {
      const response = await fetch('/api/suggest-bullet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          projectTitle: mask(project.projectTitle).slice(0, 300),
          roleAtTime: mask(project.roleAtTime).slice(0, 300),
          pastedNotes: mask(project.pastedNotes).slice(0, 1000),
          hiddenNameLabels,
          bulletType: bullet.type,
          verb: bullet.verb || '',
          currentText: mask(bullet.text).slice(0, 1000),
          what: mask(bullet.text).slice(0, 1000),
          how: '',
          result:
            bullet.type === 'result'
              ? maskedPayloadAnswers.result.slice(0, 1000)
              : '',
          answers: maskedPayloadAnswers,
          statuses,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        bullet?: string;
        sources?: string[];
        has_estimate?: boolean;
      };

      if (typeof data.bullet !== 'string' || !data.bullet.trim()) {
        throw new Error('Empty rewrite');
      }

      const rawCandidate = data.bullet.trim();
      const hadEstimateTag = /\(estimate\)\s*$/i.test(rawCandidate);
      const candidate = rawCandidate.replace(/\s*\(estimate\)\s*$/i, '').trim();
      const validation = validateAiBullet(
        candidate,
        validationCorpus,
        project.hiddenNames,
      );

      const isFragment = candidate.split(/\s+/).filter(Boolean).length < 5;
      if (!validation.valid || isFragment) {
        const blockedNote = !validation.valid
          ? describeBlockedDraft(candidate, validationCorpus, validation.reason)
          : null;
        if (!validation.valid) {
          trackEvent('guardrail_blocked', { reason: validation.reason ?? 'number' });
        }
        setRewriteNotices((prev) => ({
          ...prev,
          [bullet.id]: blockedNote
            ? `Kept your bullet. ${blockedNote}`
            : 'Kept your bullet — the rewrite did not pass our accuracy check.',
        }));
        return;
      }

      const maskedBullet = mask(candidate);
      const hasEst = bulletHasApproximateNumber(
        maskedBullet,
        Boolean(data.has_estimate) ||
          hadEstimateTag ||
          bulletUsesNumberFromApproximateAnswer(
            maskedBullet,
            project.elements,
            project.hiddenNames,
          ),
      );

      trackEvent('bullet_edited');
      updateBullet(bullet.id, {
        text: maskedBullet,
        verb: extractLeadingVerb(maskedBullet),
        source: 'ai',
        userEdited: false,
        hasEstimate: hasEst,
        acceptedBullet: null,
        acceptedSources: Array.isArray(data.sources)
          ? data.sources
          : BULLET_META[bullet.type].sourceKeys,
      });

      setBulletFeedback((prev) => {
        if (!prev[bullet.id]) return prev;
        const next = { ...prev };
        delete next[bullet.id];
        return next;
      });
    } catch (err) {
      const reason = classifyFallbackReason(err, controller.signal.aborted);
      trackEvent('ai_fallback_used', { reason });
      setRewriteNotices((prev) => ({
        ...prev,
        [bullet.id]:
          'Could not rewrite right now — your bullet is unchanged.',
      }));
    } finally {
      window.clearTimeout(timeoutId);
      setRewriteLoadingId(null);
    }
  };

  const moveBullet = (activeIdx: number, direction: -1 | 1) => {
    const targetActiveIdx = activeIdx + direction;
    if (targetActiveIdx < 0 || targetActiveIdx >= activeBullets.length) return;

    const currentId = activeBullets[activeIdx].id;
    const targetId = activeBullets[targetActiveIdx].id;
    trackEvent('bullet_edited');

    onUpdateProject((prev) => {
      const next = [...prev.bullets];
      const idxA = next.findIndex((b) => b.id === currentId);
      const idxB = next.findIndex((b) => b.id === targetId);
      if (idxA === -1 || idxB === -1) return prev;
      const temp = next[idxA];
      next[idxA] = next[idxB];
      next[idxB] = temp;
      return { ...prev, bullets: next };
    });
  };

  const removeBullet = (id: string) => {
    if (activeBullets.length <= 1) return;
    trackEvent('bullet_edited');
    if (editingBulletId === id) {
      setEditingBulletId(null);
    }
    onUpdateProject((prev) => ({
      ...prev,
      bullets: prev.bullets.map((b) =>
        b.id === id ? { ...b, isActive: false } : b,
      ),
    }));
  };

  const restoreBulletSlot = () => {
    const firstInactive = inactiveBullets[0];
    if (!firstInactive) return;
    trackEvent('bullet_edited');
    onUpdateProject((prev) => ({
      ...prev,
      bullets: prev.bullets.map((b) =>
        b.id === firstInactive.id
          ? {
              ...b,
              isActive: true,
              verb: '',
              text: '',
              source: 'fallback',
              userEdited: false,
            }
          : b,
      ),
    }));
  };

  const composedActiveBullets = activeBullets.map((b) => ({
    bullet: b,
    composed: composeBulletParts(b, project.hiddenNames),
  }));

  // Live checks on the bullets as they stand now (including the user's own
  // edits), so the guardrail is visible rather than running silently.
  const liveCorpus = buildAllMaskedAnswersText(project.elements, project.hiddenNames, [
    project.projectTitle,
    project.roleAtTime,
    project.pastedNotes,
    ...hiddenNameLabels,
  ]);
  const numberSources = [
    ...ELEMENT_DEFINITIONS.map((def) => ({
      label: def.label,
      text: getCombinedElementAnswer(project.elements[def.key]),
    })),
    { label: 'original notes', text: project.pastedNotes },
  ];
  const checkedBullets = composedActiveBullets
    .map(({ composed }, i) => ({ index: i + 1, text: composed.plainText }))
    .filter((b) => b.text.trim().length > 0);
  const numberIssues = checkedBullets
    .map((b) => ({
      ...b,
      nums: [
        ...findUnfoundedNumbers(b.text, liveCorpus),
        ...findUnfoundedScaleWords(b.text, liveCorpus).map((w) => `“${w}”`),
      ],
    }))
    .filter((b) => b.nums.length > 0);
  // Red-flag topics: warn if a bullet carries one; say so if we left it out.
  const sensitiveInBullets = checkedBullets
    .map((b) => ({ ...b, topic: findSensitiveTopic(b.text) }))
    .filter((b) => b.topic);
  const sensitiveInAnswers = findSensitiveTopic(liveCorpus);
  const roleIssues = checkedBullets
    .map((b) => ({ ...b, word: findUnfoundedLeadershipWord(b.text, liveCorpus) }))
    .filter((b) => b.word);
  const nameIssues = checkedBullets.filter((b) =>
    containsOriginalHiddenName(b.text, project.hiddenNames),
  );
  const hiddenNameCount = project.hiddenNames.filter((r) => r.original.trim()).length;
  const blockedDraftCount = activeBullets.filter(
    (b) => b.guardNote && b.source === 'fallback' && !b.userEdited,
  ).length;

  const approvedCopyBullets = composedActiveBullets
    .filter((item) => item.composed.hasContent)
    .map((item) => `• ${item.composed.copyText}`);

  const handleCopyBullets = async () => {
    if (approvedCopyBullets.length === 0) return;
    const textToCopy = approvedCopyBullets.join('\n');
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      trackEvent('bullets_copied');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = textToCopy;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      trackEvent('bullets_copied');
    }
  };

  // Before/After "After" shows Bullet 1 only when it's an AI bullet that passed guardrails
  // or a bullet the user wrote or edited.
  const resultBulletItem =
    composedActiveBullets.find((item) => item.bullet.type === 'result') ??
    composedActiveBullets[0];
  const isAfterReady =
    !isGeneratingBullets &&
    Boolean(resultBulletItem?.composed.hasContent) &&
    (resultBulletItem?.bullet.source === 'ai' ||
      Boolean(resultBulletItem?.bullet.userEdited));
  const hasPastedNotes = project.pastedNotes.trim().length > 0;
  const afterBulletItems = composedActiveBullets.filter(
    (item) => item.composed.hasContent,
  );
  const missingOriginalFacts =
    hasPastedNotes && isAfterReady
      ? findMissingOriginalFacts(
          applyHiddenNamesPlainText(project.pastedNotes, project.hiddenNames),
          afterBulletItems.map((item) => item.composed.plainText),
        )
      : [];

  return (
    <main className="ph-no-capture mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      {/* Page Title & Action Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#EADFE3] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B5560]">
            <MaskedText
              text={project.roleAtTime}
              hiddenNames={project.hiddenNames}
            />
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#2A1A24] sm:text-4xl [text-wrap:balance]">
            <MaskedText
              text={project.projectTitle}
              hiddenNames={project.hiddenNames}
            />
          </h1>
          <p className="mt-2 text-sm text-[#6B5560]">
            Shape your own words into 3 clear resume bullets. Nothing is
            invented or inflated for you.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onEditAnswers}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-4 py-2.5 text-sm font-medium text-[#2A1A24] transition-colors hover:bg-[#FBF7F4] whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-[#6B5560]" aria-hidden="true" />
            <span>Edit my answers</span>
          </button>

          <button
            type="button"
            onClick={handleCopyBullets}
            disabled={approvedCopyBullets.length === 0}
            className={`inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              approvedCopyBullets.length > 0
                ? 'text-[#2A1A24] hover:bg-[#FBF7F4] cursor-pointer'
                : 'text-[#7A6A72] cursor-not-allowed'
            }`}
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#5B2147]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-[#6B5560]" aria-hidden="true" />
                <span>Copy all bullets</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isSavingProject}
            onClick={onSaveProject}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#5B2147] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] disabled:opacity-55 whitespace-nowrap cursor-pointer"
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            <span>{isSavingProject ? 'Saving…' : 'Save this project'}</span>
          </button>
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="mt-5 rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3 text-sm text-[#B91C1C]"
        >
          {saveError}
        </div>
      )}

      {/* Conditional Before and After Block */}
      {hasPastedNotes && (
        <section
          aria-label="Before and after comparison"
          className="mt-8 rounded-[12px] border border-[#EADFE3] bg-white p-5 sm:p-6"
        >
          <h2 className="font-display text-lg font-medium text-[#2A1A24]">
            Before and after
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4] p-4">
              <p className="text-xs font-medium text-[#6B5560]">Before</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#6B5560]">
                <MaskedText
                  text={project.pastedNotes}
                  hiddenNames={project.hiddenNames}
                />
              </p>
            </div>

            {isAfterReady && resultBulletItem ? (
              <div className="rounded-[10px] border border-[#EADFE3] bg-[#F5EDF1]/60 p-4">
                <p className="text-xs font-medium text-[#5B2147]">After</p>
                <ul className="mt-2 space-y-2 text-sm leading-relaxed text-[#2A1A24]">
                  {afterBulletItems.map((item) => (
                    <li key={item.bullet.id} className="flex gap-2">
                      <span aria-hidden="true" className="text-[#8E3870]">
                        •
                      </span>
                      <span>
                        <MaskedText
                          text={item.composed.plainText}
                          hiddenNames={project.hiddenNames}
                        />
                        {item.composed.hasEstimate && (
                          <>
                            {' '}
                            <span className="text-xs font-medium text-[#8A5A12]">
                              (estimate)
                            </span>
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                {missingOriginalFacts.length > 0 && (
                  <p className="mt-3 border-t border-[#EADFE3] pt-3 text-xs leading-relaxed text-[#6B5560]">
                    Your original also mentions{' '}
                    {missingOriginalFacts.map((fact, idx) => (
                      <span key={fact}>
                        <span className="font-medium text-[#2A1A24]">
                          &ldquo;{fact}&rdquo;
                        </span>
                        {idx < missingOriginalFacts.length - 2
                          ? ', '
                          : idx === missingOriginalFacts.length - 2
                            ? ' and '
                            : ''}
                      </span>
                    ))}
                    . If {missingOriginalFacts.length > 1 ? 'they belong' : 'it belongs'} to
                    this project, add {missingOriginalFacts.length > 1 ? 'them' : 'it'} to a
                    bullet below.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center px-1 py-2">
                <p className="text-sm text-[#6B5560]">
                  Your &apos;after&apos; appears once your result bullet is
                  ready.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Main Two-Column Review Layout: Bullet Builder + Project Story Card */}
      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left/Primary: Bullet Builder (7 cols) */}
        <section aria-label="Bullet builder" className="space-y-4 lg:col-span-7">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-2xl font-medium text-[#2A1A24]">
              Your resume bullets
            </h2>
            <span className="text-xs text-[#6B5560] tabular-nums">
              {isGeneratingBullets ? 3 : activeBullets.length} of 3 bullets
            </span>
          </div>

          {!isGeneratingBullets && checkedBullets.length > 0 && (
            <div
              aria-label="Accuracy checks"
              className="rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3"
            >
              <p className="flex items-center gap-1.5 text-xs font-medium text-[#2A1A24]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#5B2147]" aria-hidden="true" />
                Checked against your answers
              </p>
              <ul className="mt-2 grid gap-1.5 text-xs leading-relaxed text-[#3D2C36] sm:grid-cols-2">
                <li className="flex items-start gap-1.5">
                  {numberIssues.length === 0 ? (
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3F6212]" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A5A12]" aria-hidden="true" />
                  )}
                  <span>
                    {numberIssues.length === 0
                      ? 'Every number and size is one you gave'
                      : `Bullet ${numberIssues[0].index} has ${numberIssues[0].nums[0]}, which isn’t in your answers. Fine if it’s right; add it to your story so it’s on record.`}
                  </span>
                </li>
                <li className="flex items-start gap-1.5">
                  {roleIssues.length === 0 ? (
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3F6212]" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A5A12]" aria-hidden="true" />
                  )}
                  <span>
                    {roleIssues.length === 0
                      ? 'Your role isn’t upgraded'
                      : `Bullet ${roleIssues[0].index} says “${roleIssues[0].word}”, which you didn’t say.`}
                  </span>
                </li>
                {hiddenNameCount > 0 && (
                  <li className="flex items-start gap-1.5">
                    {nameIssues.length === 0 ? (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3F6212]" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A5A12]" aria-hidden="true" />
                    )}
                    <span>
                      {nameIssues.length === 0
                        ? `${hiddenNameCount === 1 ? '1 name' : `${hiddenNameCount} names`} hidden before anything was sent`
                        : `Bullet ${nameIssues[0].index} shows a name you asked to hide.`}
                    </span>
                  </li>
                )}
                {sensitiveInBullets.length > 0 ? (
                  <li className="flex items-start gap-1.5 sm:col-span-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A5A12]" aria-hidden="true" />
                    <span>
                      Bullet {sensitiveInBullets[0].index} mentions {sensitiveInBullets[0].topic}.
                      Many recruiters read that as a red flag on a resume. It can still
                      make a strong interview answer.
                    </span>
                  </li>
                ) : (
                  sensitiveInAnswers && (
                    <li className="flex items-start gap-1.5 sm:col-span-2">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B2147]" aria-hidden="true" />
                      <span>
                        Left out the {sensitiveInAnswers} you mentioned. Many recruiters
                        read that as a red flag on a resume, but it can make a strong
                        interview answer.
                      </span>
                    </li>
                  )
                )}
                {blockedDraftCount > 0 && (
                  <li className="flex items-start gap-1.5">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B2147]" aria-hidden="true" />
                    <span>
                      {blockedDraftCount === 1
                        ? '1 AI draft blocked for adding something you didn’t say'
                        : `${blockedDraftCount} AI drafts blocked for adding things you didn’t say`}
                    </span>
                  </li>
                )}
              </ul>
            </div>
          )}

          {hasAnyAnswer && !isGeneratingBullets && (
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById('interview-answers')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="flex w-full items-center justify-between gap-3 rounded-[12px] bg-[#5B2147] px-4 py-3 text-left text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] cursor-pointer"
            >
              <span>Next: turn these into 3 interview answers</span>
              <ArrowDown className="h-4 w-4 shrink-0 text-[#C5F666]" aria-hidden="true" />
            </button>
          )}

          {staleElementKey && !isGeneratingBullets && (
            <div
              role="status"
              className="flex flex-col gap-3 rounded-[12px] border border-[#EADFE3] bg-[#F5EDF1]/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm text-[#2A1A24]">
                You updated{' '}
                <span className="font-medium">
                  {ELEMENT_DEFINITIONS.find((d) => d.key === staleElementKey)?.label ??
                    'an answer'}
                </span>
                . Refresh the bullets that use it?
              </p>
              <div className="flex shrink-0 items-center gap-3">
                <button
                  type="button"
                  disabled={isUpdatingStale}
                  onClick={async () => {
                    const types = ELEMENT_TO_BULLET_TYPES[staleElementKey] ?? [];
                    const targets = activeBullets.filter((b) => types.includes(b.type));
                    setIsUpdatingStale(true);
                    try {
                      for (const target of targets) {
                        await handleRewriteBullet(target);
                      }
                    } finally {
                      setIsUpdatingStale(false);
                      setStaleElementKey(null);
                    }
                  }}
                  className="rounded-full bg-[#5B2147] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] disabled:opacity-60 cursor-pointer"
                >
                  {isUpdatingStale ? 'Updating…' : 'Update bullets'}
                </button>
                <button
                  type="button"
                  disabled={isUpdatingStale}
                  onClick={() => setStaleElementKey(null)}
                  className="text-xs font-medium text-[#6B5560] hover:text-[#2A1A24] cursor-pointer"
                >
                  Keep as is
                </button>
              </div>
            </div>
          )}

          {isGeneratingBullets && (
            <div role="status" aria-live="polite" className="space-y-4">
              <span className="sr-only">
                {isGeneratingSlow
                  ? 'Still writing, nearly there'
                  : 'Writing your bullets'}
              </span>
              {BULLET_ORDER.map((type, index) => {
                const meta = BULLET_META[type];
                return (
                  <article
                    key={`loading-${type}`}
                    className="rounded-[12px] border border-[#EADFE3] bg-white p-5 sm:p-6"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <h3 className="font-display text-base font-medium text-[#2A1A24] tabular-nums whitespace-nowrap">
                        Bullet {index + 1} · {meta.title}
                      </h3>
                    </div>
                    <p
                      aria-hidden="true"
                      className="mt-3 min-h-[1.55em] font-display text-[18px] leading-[1.55] text-[#8A7480]"
                    >
                      <span>
                        {isGeneratingSlow
                          ? 'Still writing, nearly there'
                          : 'Writing your bullets'}
                      </span>
                      <span className="motion-reduce:hidden">
                        <span className="animate-thinking-dot-1">.</span>
                        <span className="animate-thinking-dot-2">.</span>
                        <span className="animate-thinking-dot-3">.</span>
                      </span>
                      <span className="hidden motion-reduce:inline">…</span>
                      <span className="animate-cursor-blink ml-[2px] inline-block h-[1em] w-[2px] align-[-0.14em] bg-[#5B2147]" />
                    </p>
                  </article>
                );
              })}
            </div>
          )}

          {!isGeneratingBullets && generationFailed && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#EADFE3] bg-[#FBF7F4] px-4 py-3.5"
            >
              <p className="text-sm text-[#2A1A24]">
                We couldn&apos;t write your bullets just now.
              </p>
              <button
                type="button"
                onClick={() => void generateBulletsFromAnswers()}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#5B2147] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Try again</span>
              </button>
            </div>
          )}

          {!isGeneratingBullets &&
            composedActiveBullets.map(({ bullet, composed }, index) => {
              const meta = BULLET_META[bullet.type] ?? BULLET_META.result;
              const rewriteNotice = rewriteNotices[bullet.id];
              const isRewriting = rewriteLoadingId === bullet.id;
              const isEditingInline = editingBulletId === bullet.id;
              const isFallbackEmpty =
                bullet.source === 'fallback' && !composed.hasContent;
              const isSourcesOpen =
                // Open by default: every bullet shows the answers it came from
                expandedSources[bullet.id] ?? true;

              const verbOptions = Array.from(
                new Set([
                  ...(bullet.verb ? [bullet.verb] : []),
                  ...userAnswerVerbs,
                ]),
              );

              const relevantSourceEntries = meta.sourceKeys.map((key) => {
                const el = project.elements[key];
                const text =
                  key === 'result'
                    ? getPreferredResultAnswer(el)
                    : getDisplayedElementAnswer(el);
                const status = normalizeStatus(el.status);
                const defIndex = ELEMENT_DEFINITIONS.findIndex(
                  (d) => d.key === key,
                );
                return {
                  key,
                  label: ELEMENT_MAP[key].label,
                  status,
                  text,
                  defIndex,
                };
              });

              const hasAnySourceOrDraft = Boolean(
                bullet.text.trim() ||
                  relevantSourceEntries.some(
                    (s) => s.status !== 'missing' && s.text.trim().length > 0,
                  ),
              );

              const feedback = bulletFeedback[bullet.id];
              const isUp = feedback?.rating === 'up';
              const isDown = feedback?.rating === 'down';
              const selectedReasons = feedback?.reasons ?? [];

              return (
                <article
                  key={bullet.id}
                  className="rounded-[12px] border border-[#EADFE3] bg-white p-5 sm:p-6"
                >
                  {/* Single-Line Card Header (wraps icons below title on mobile only) */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <h3 className="font-display text-base font-medium text-[#2A1A24] tabular-nums whitespace-nowrap">
                      Bullet {index + 1} · {meta.title}
                    </h3>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRewriteBullet(bullet)}
                        disabled={
                          Boolean(rewriteLoadingId) || !hasAnySourceOrDraft
                        }
                        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#EADFE3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5B2147] transition-colors hover:bg-[#FBF7F4] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            isRewriting ? 'animate-spin motion-reduce:animate-none' : ''
                          }`}
                          aria-hidden="true"
                        />
                        <span>{isRewriting ? 'Rewriting…' : 'Rewrite'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => moveBullet(index, -1)}
                        disabled={index === 0}
                        aria-label={`Move bullet ${index + 1} up`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBullet(index, 1)}
                        disabled={index === activeBullets.length - 1}
                        aria-label={`Move bullet ${index + 1} down`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      {activeBullets.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeBullet(bullet.id)}
                          aria-label={`Delete bullet ${index + 1}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Single Inline-Editable Bullet */}
                  <div className="mt-3">
                    {isRewriting ? (
                      <div
                        role="status"
                        aria-live="polite"
                        className="min-h-[1.55em] py-1"
                      >
                        <span className="sr-only">Rewriting bullet</span>
                        <p
                          aria-hidden="true"
                          className="font-display text-[18px] leading-[1.55] text-[#8A7480]"
                        >
                          <span>Rewriting</span>
                          <span className="motion-reduce:hidden">
                            <span className="animate-thinking-dot-1">.</span>
                            <span className="animate-thinking-dot-2">.</span>
                            <span className="animate-thinking-dot-3">.</span>
                          </span>
                          <span className="hidden motion-reduce:inline">…</span>
                          <span className="animate-cursor-blink ml-[2px] inline-block h-[1em] w-[2px] align-[-0.14em] bg-[#5B2147]" />
                        </p>
                      </div>
                    ) : isEditingInline ? (
                      <div>
                        <label
                          htmlFor={`bullet-inline-${bullet.id}`}
                          className="sr-only"
                        >
                          Edit Bullet {index + 1} ({meta.title})
                        </label>
                        <textarea
                          ref={inlineBulletInputRef}
                          id={`bullet-inline-${bullet.id}`}
                          rows={3}
                          value={bulletEditDraft}
                          onChange={(e) => setBulletEditDraft(e.target.value)}
                          onBlur={() => commitInlineBulletEdit(bullet)}
                          onKeyDown={(e) =>
                            handleInlineBulletKeyDown(e, bullet)
                          }
                          placeholder="Write this bullet using the answers below"
                          className="w-full rounded-[10px] border border-[#5B2147] bg-white px-3.5 py-2.5 text-[15px] leading-relaxed text-[#2A1A24] placeholder:text-[#7A6A72] focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-[#6B5560]">
                          Press Enter or click outside to save.
                        </p>
                      </div>
                    ) : composed.hasContent ? (
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label={`Edit Bullet ${index + 1}: ${composed.plainText}`}
                        onClick={() => startInlineBulletEdit(bullet)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            startInlineBulletEdit(bullet);
                          }
                        }}
                        className="group -mx-2.5 rounded-[10px] border border-transparent px-2.5 py-2 transition-colors hover:border-[#EADFE3] hover:bg-[#FBF7F4]/70 focus-visible:outline-2 focus-visible:outline-[#5B2147] cursor-text"
                      >
                        <p className="text-[15px] leading-relaxed text-[#2A1A24]">
                          <MaskedText
                            text={composed.plainText}
                            hiddenNames={project.hiddenNames}
                          />
                          {composed.hasEstimate && (
                            <>
                              {' '}
                              <span className="text-xs font-medium text-[#8A5A12]">
                                (estimate)
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    ) : (
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label={`Write Bullet ${index + 1} (${meta.title})`}
                        onClick={() => startInlineBulletEdit(bullet)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            startInlineBulletEdit(bullet);
                          }
                        }}
                        className="rounded-[10px] border border-dashed border-[#D9CDD2] bg-[#FBF7F4]/60 px-3.5 py-3 text-sm text-[#7A6A72] transition-colors hover:border-[#9C8A93] focus-visible:outline-2 focus-visible:outline-[#5B2147] cursor-text"
                      >
                        Write this bullet using the answers below
                      </div>
                    )}

                    {composed.hasContent && !isEditingInline && !isRewriting && (() => {
                      const traced = traceBulletNumbers(composed.plainText, numberSources);
                      const builtFrom = meta.sourceKeys
                        .filter(
                          (key) =>
                            normalizeStatus(project.elements[key].status) !== 'missing',
                        )
                        .map((key) => ELEMENT_MAP[key].label);
                      if (traced.length === 0 && (builtFrom.length === 0 || isSourcesOpen)) {
                        return null;
                      }
                      return (
                        <p className="mt-1.5 text-xs leading-relaxed text-[#6B5560]">
                          {builtFrom.length > 0 && !isSourcesOpen && (
                            <>Built from your answers: {builtFrom.join(' · ')}</>
                          )}
                          {traced.map((t) => (
                            <span key={t.label}>
                              {(builtFrom.length > 0 && !isSourcesOpen) || traced[0] !== t
                                ? '. '
                                : ''}
                              {t.numbers.join(' and ')}{' '}
                              {t.numbers.length > 1 ? 'are' : 'is'} from your{' '}
                              {t.label === 'original notes' ? 'original notes' : `${t.label} answer`}
                            </span>
                          ))}
                        </p>
                      );
                    })()}

                    {bullet.guardNote &&
                      bullet.source === 'fallback' &&
                      !bullet.userEdited && (
                        <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-[#5B2147]">
                          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{bullet.guardNote}</span>
                        </p>
                      )}

                    {bullet.type === 'result' &&
                      normalizeStatus(project.elements.result.status) ===
                        'missing' && (
                        <p className="mt-2 text-xs font-medium text-[#8A5A12]">
                          Result is missing — add a rough number or
                          before-and-after to strengthen this bullet.{' '}
                          <button
                            type="button"
                            onClick={() => setAskKey('result')}
                            className="font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
                          >
                            Ask someone who was there
                          </button>
                        </p>
                      )}

                    {rewriteNotice && (
                      <p
                        className="mt-2 text-xs text-[#6B5560]"
                        role="status"
                      >
                        {rewriteNotice}
                      </p>
                    )}
                  </div>

                  {/* Utility Row: Quick Accuracy Feedback + Show Sources Toggle */}
                  <div className="mt-3 border-t border-[#F0E8EB] pt-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-xs text-[#6B5560]">
                          Accurate?
                        </span>
                        <button
                          type="button"
                          aria-label="Accurate"
                          aria-pressed={isUp}
                          onClick={() => handleBulletRating(bullet, 'up')}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-[8px] transition-colors duration-150 cursor-pointer ${
                            isUp
                              ? 'bg-[#F5EDF1] text-[#5B2147]'
                              : 'text-[#6B5560] hover:bg-[#FBF7F4] hover:text-[#2A1A24]'
                          }`}
                        >
                          <ThumbsUp
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                        <button
                          type="button"
                          aria-label="Not accurate"
                          aria-pressed={isDown}
                          onClick={() => handleBulletRating(bullet, 'down')}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-[8px] transition-colors duration-150 cursor-pointer ${
                            isDown
                              ? 'bg-[#F5EDF1] text-[#5B2147]'
                              : 'text-[#6B5560] hover:bg-[#FBF7F4] hover:text-[#2A1A24]'
                          }`}
                        >
                          <ThumbsDown
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                        {feedback && (
                          <span
                            role="status"
                            className="ml-1.5 text-xs text-[#6B5560]"
                          >
                            Thanks, noted.
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-expanded={isSourcesOpen}
                        onClick={() =>
                          setExpandedSources((prev) => ({
                            ...prev,
                            [bullet.id]: !isSourcesOpen,
                          }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#6B5560] transition-colors hover:text-[#2A1A24] whitespace-nowrap cursor-pointer"
                      >
                        <span>
                          {isSourcesOpen ? 'Hide sources' : 'Show sources'}
                        </span>
                        {isSourcesOpen ? (
                          <ChevronUp
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronDown
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>

                    {isDown && (
                      <div
                        className="mt-2 flex flex-wrap items-center gap-1.5"
                        role="group"
                        aria-label="What was inaccurate about this bullet"
                      >
                        {BULLET_FEEDBACK_REASONS.map((reason) => {
                          const selected = selectedReasons.includes(reason);
                          return (
                            <button
                              key={reason}
                              type="button"
                              aria-pressed={selected}
                              onClick={() =>
                                handleToggleFeedbackReason(bullet, reason)
                              }
                              className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                                selected
                                  ? 'border-[#5B2147] bg-[#F5EDF1] text-[#5B2147]'
                                  : 'border-[#D9CDD2] bg-white text-[#6B5560] hover:border-[#5B2147] hover:text-[#2A1A24]'
                              }`}
                            >
                              {reason}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Expanded Sources Area (and Fallback-only Verb Picker) */}
                  {isSourcesOpen && (
                    <div className="mt-3 space-y-3 border-t border-[#EADFE3] pt-3.5">
                      {bullet.source === 'fallback' && (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                          <div className="sm:w-52 shrink-0">
                            <label
                              htmlFor={`verb-${bullet.id}`}
                              className="block text-xs font-medium text-[#6B5560]"
                            >
                              Action verb
                            </label>
                            <select
                              id={`verb-${bullet.id}`}
                              value={bullet.verb}
                              onChange={(e) => {
                                const nextVerb = e.target.value;
                                const nextText = nextVerb
                                  ? applyVerbToBulletText(
                                      bullet.text,
                                      nextVerb,
                                      bullet.verb,
                                    )
                                  : bullet.text;
                                trackEvent('bullet_edited');
                                updateBullet(bullet.id, {
                                  verb: nextVerb,
                                  text: nextText,
                                  userEdited: nextText.trim().length > 0,
                                });
                              }}
                              className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3 py-2 text-sm text-[#2A1A24] focus:border-[#5B2147]"
                            >
                              <option value="">Choose a verb…</option>
                              {verbOptions.map((verb) => (
                                <option key={verb} value={verb}>
                                  {verb}
                                </option>
                              ))}
                            </select>
                          </div>
                          <p className="text-xs text-[#6B5560] sm:pb-2">
                            {verbOptions.length > 0
                              ? 'Verbs taken from your answers.'
                              : 'Click the bullet above to write it in your own words.'}
                          </p>
                        </div>
                      )}

                      <div>
                        <p className="text-xs font-medium text-[#6B5560]">
                          From your answers
                        </p>
                        <div className="mt-2 space-y-2">
                          {relevantSourceEntries.map((entry) => (
                            <div
                              key={entry.key}
                              className="rounded-[8px] bg-[#FBF7F4] px-3 py-2 text-xs leading-relaxed text-[#6B5560]"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    scrollToStoryElement(entry.key)
                                  }
                                  className="font-medium text-[#5B2147] underline decoration-[#EADFE3] underline-offset-4 hover:decoration-[#5B2147] cursor-pointer"
                                >
                                  {entry.label}
                                </button>
                                <StatusIndicator status={entry.status} />
                              </div>
                              {entry.status !== 'missing' && entry.text ? (
                                <p className="mt-1 text-[#2A1A24]/90">
                                  <MaskedText
                                    text={entry.text}
                                    hiddenNames={project.hiddenNames}
                                  />
                                </p>
                              ) : (
                                <p className="mt-1 text-[#6B5560]">
                                  Missing.{' '}
                                  {entry.defIndex >= 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onAnswerMissingElement(entry.defIndex)
                                      }
                                      className="font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
                                    >
                                      Answer this question
                                    </button>
                                  )}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}

          {!isGeneratingBullets && inactiveBullets.length > 0 && (
            <button
              type="button"
              onClick={restoreBulletSlot}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-4 py-2 text-xs font-medium text-[#2A1A24] transition-colors hover:bg-[#FBF7F4] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add another bullet ({inactiveBullets.length} left)</span>
            </button>
          )}

          {/* Bottom Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EADFE3] pt-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isSavingProject}
                onClick={onSaveProject}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#5B2147] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] disabled:opacity-55 whitespace-nowrap cursor-pointer"
              >
                <Bookmark className="h-4 w-4" aria-hidden="true" />
                <span>{isSavingProject ? 'Saving…' : 'Save this project'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyBullets}
                disabled={approvedCopyBullets.length === 0}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  approvedCopyBullets.length > 0
                    ? 'text-[#2A1A24] hover:bg-[#FBF7F4] cursor-pointer'
                    : 'text-[#7A6A72] cursor-not-allowed'
                }`}
              >
                {copied ? (
                  <>
                    <Check
                      className="h-4 w-4 text-[#5B2147]"
                      aria-hidden="true"
                    />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy
                      className="h-4 w-4 text-[#6B5560]"
                      aria-hidden="true"
                    />
                    <span>Copy all bullets</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onEditAnswers}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-4 py-2.5 text-sm font-medium text-[#2A1A24] transition-colors hover:bg-[#FBF7F4] whitespace-nowrap cursor-pointer"
              >
                <span>Edit my answers</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-sm font-medium text-[#6B5560] transition-colors hover:text-[#2A1A24] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rebuild another project</span>
            </button>
          </div>

          {hasAnyAnswer && (
            <InterviewAnswers
              buildRequest={buildInterviewAnswersRequest}
              mask={(text) => buildMaskedAnswersPayload().mask(text)}
              hiddenNames={project.hiddenNames}
              disabled={isGeneratingBullets}
            />
          )}
        </section>

        {/* Right/Secondary: Project Story Card (5 cols) */}
        <aside aria-label="Project story card" className="lg:col-span-5">
          <div className="rounded-[12px] border border-[#EADFE3] bg-white p-5 sm:p-6">
            <h2 className="font-display text-xl font-medium text-[#2A1A24]">
              Project story
            </h2>
            <p className="mt-1 text-xs text-[#6B5560]">
              Your own words, with company names hidden.
            </p>

            <div className="mt-5 divide-y divide-[#EADFE3]">
              {ELEMENT_DEFINITIONS.map((def, idx) => {
                const el = project.elements[def.key];
                const displayedAnswer = getDisplayedElementAnswer(el);
                const isEditing = editingKey === def.key;
                const isHighlighted = highlightedKey === def.key;
                const hasAnswer = displayedAnswer.length > 0;

                return (
                  <div
                    key={def.key}
                    ref={(node) => {
                      storyRefs.current[def.key] = node;
                    }}
                    className={`py-4 first:pt-0 last:pb-0 transition-colors duration-300 rounded-[8px] ${
                      isHighlighted ? 'bg-[#5B2147]/8 px-2.5 -mx-2.5' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-sm font-medium text-[#2A1A24]">
                          {def.label}
                        </h3>
                        <StatusIndicator status={el.status} />
                      </div>

                      {hasAnswer && !isEditing && (
                        <button
                          type="button"
                          onClick={() => handleStartEditElement(def.key)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#6B5560] transition-colors hover:text-[#2A1A24] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="mt-2.5 space-y-2">
                        <label
                          htmlFor={`story-edit-${def.key}`}
                          className="sr-only"
                        >
                          Edit {def.label}
                        </label>
                        <textarea
                          id={`story-edit-${def.key}`}
                          rows={3}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          className="w-full rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4]/60 px-3 py-2 text-sm leading-relaxed text-[#2A1A24] focus:border-[#5B2147] focus:bg-white"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveElement(def.key)}
                            className="rounded-[10px] bg-[#5B2147] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#4A1A3A] cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingKey(null)}
                            className="rounded-[10px] border border-[#EADFE3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6B5560] hover:text-[#2A1A24] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : hasAnswer ? (
                      <>
                        <p className="mt-2 text-sm leading-relaxed text-[#2A1A24]">
                          <MaskedText
                            text={displayedAnswer}
                            hiddenNames={project.hiddenNames}
                          />
                        </p>
                        {/\bAccording to (?:the |a )/.test(displayedAnswer) && (
                          <p className="mt-1.5 text-xs font-medium text-[#3F6212]">
                            Includes what someone who was there said
                          </p>
                        )}
                        {normalizeStatus(el.status) !== 'covered' &&
                          !/\bAccording to (?:the |a )/.test(displayedAnswer) && (
                          <button
                            type="button"
                            onClick={() => setAskKey(def.key)}
                            className="mt-1.5 text-xs font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
                          >
                            Not sure? Ask someone who was there
                          </button>
                        )}
                      </>
                    ) : (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#6B5560]">
                        <span>Not added yet.</span>
                        <button
                          type="button"
                          onClick={() => onAnswerMissingElement(idx)}
                          className="font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
                        >
                          Answer this question
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => setAskKey(def.key)}
                          className="font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
                        >
                          Ask someone who was there
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {askKey && (
        <AskTeammateModal
          elementKey={askKey}
          elementLabel={ELEMENT_MAP[askKey].label}
          projectTitle={applyHiddenNamesPlainText(project.projectTitle, project.hiddenNames)}
          roughAnswer={
            normalizeStatus(project.elements[askKey].status) === 'rough'
              ? applyHiddenNamesPlainText(
                  extractFirstSentence(
                    project.elements[askKey].answers?.[0] ??
                      project.elements[askKey].answerText ??
                      '',
                  ),
                  project.hiddenNames,
                )
              : ''
          }
          onClose={() => setAskKey(null)}
          onAddReply={(reply, who) => handleAddTeammateReply(askKey, reply, who)}
        />
      )}

      {/* Confirmation Modal for Rebuild Another Project */}
      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1A24]/35 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[12px] border border-[#EADFE3] bg-white p-6 shadow-[0_20px_50px_rgba(42,26,36,0.16)]">
            <h2
              id="reset-dialog-title"
              className="font-display text-xl font-medium text-[#2A1A24]"
            >
              Start a new project?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#6B5560]">
              This clears your current answers and bullets from this browser so
              you can rebuild another project. Make sure you&apos;ve copied your
              bullets first.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="rounded-[10px] border border-[#EADFE3] bg-white px-4 py-2 text-sm font-medium text-[#2A1A24] hover:bg-[#FBF7F4] cursor-pointer"
              >
                Keep current project
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmResetOpen(false);
                  onRebuildAnother();
                }}
                className="rounded-[10px] bg-[#5B2147] px-4 py-2 text-sm font-medium text-white hover:bg-[#4A1A3A] cursor-pointer"
              >
                Yes, start fresh
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
