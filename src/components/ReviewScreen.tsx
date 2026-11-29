import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  Copy,
  PenLine,
  Pencil,
  Plus,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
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
  buildFallbackBullets,
  BULLET_META,
  BULLET_ORDER,
  bulletHasApproximateNumber,
  composeBulletParts,
  ELEMENT_DEFINITIONS,
  ELEMENT_MAP,
  evaluateElementStatus,
  extractLeadingVerb,
  extractVerbsFromAnswers,
  getCombinedElementAnswer,
  getPreferredResultAnswer,
  makeId,
  normalizeStatus,
  validateAiBullet,
} from '../utils/workloreEngine';
import { MaskedText } from './MaskedText';
import { StatusIndicator } from './StatusIndicator';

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
  const [copied, setCopied] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [isGeneratingBullets, setIsGeneratingBullets] = useState(
    !project.bulletsSeeded,
  );
  const [suggestLoadingId, setSuggestLoadingId] = useState<string | null>(null);
  const [pendingSuggestions, setPendingSuggestions] = useState<
    Record<string, { bullet: string; sources: string[] }>
  >({});
  const [suggestionNotices, setSuggestionNotices] = useState<
    Record<string, string>
  >({});
  const [bulletFeedback, setBulletFeedback] = useState<
    Record<string, BulletFeedbackState>
  >({});

  const storyRefs = useRef<Partial<Record<ElementKey, HTMLDivElement | null>>>(
    {},
  );
  const bulletFieldStartRef = useRef<Record<string, string>>({});
  const generationInFlightRef = useRef(false);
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

  const generateBulletsFromAnswers = useCallback(async () => {
    if (generationInFlightRef.current) return;
    generationInFlightRef.current = true;
    setIsGeneratingBullets(true);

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
          : mask(getCombinedElementAnswer(project.elements.problem)).slice(0, 2000),
      role:
        normalizeStatus(project.elements.role.status) === 'missing'
          ? ''
          : mask(getCombinedElementAnswer(project.elements.role)).slice(0, 2000),
      decisions:
        normalizeStatus(project.elements.decisions.status) === 'missing'
          ? ''
          : mask(getCombinedElementAnswer(project.elements.decisions)).slice(0, 2000),
      what_you_did:
        normalizeStatus(project.elements.actions.status) === 'missing'
          ? ''
          : mask(getCombinedElementAnswer(project.elements.actions)).slice(0, 2000),
      result:
        normalizeStatus(project.elements.result.status) === 'missing'
          ? ''
          : mask(getPreferredResultAnswer(project.elements.result)).slice(0, 2000),
    };

    const statuses = {
      goal: normalizeStatus(project.elements.goal.status),
      problem: normalizeStatus(project.elements.problem.status),
      role: normalizeStatus(project.elements.role.status),
      decisions: normalizeStatus(project.elements.decisions.status),
      what_you_did: normalizeStatus(project.elements.actions.status),
      result: normalizeStatus(project.elements.result.status),
    };

    const validationCorpus = buildAllMaskedAnswersText(
      project.elements,
      project.hiddenNames,
      [project.projectTitle, project.roleAtTime],
    );

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch('/api/generate-bullets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          projectTitle: mask(project.projectTitle).slice(0, 300),
          roleAtTime: mask(project.roleAtTime).slice(0, 300),
          answers: maskedPayloadAnswers,
          statuses,
        }),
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

      const nextBullets: ResumeBullet[] = BULLET_ORDER.map((type, idx) => {
        const aiItem =
          data.bullets?.find((b) => b && b.type === type) ?? data.bullets?.[idx];
        const rawText =
          aiItem && typeof aiItem.text === 'string'
            ? aiItem.text.replace(/\s*\(estimate\)\s*$/i, '').trim()
            : '';

        const check = validateAiBullet(
          rawText,
          validationCorpus,
          project.hiddenNames,
        );

        if (!check.valid) {
          return buildFallbackBulletForType(
            type,
            project.elements,
            project.hiddenNames,
          );
        }

        // If the AI returned empty for a covered source element, provide a clean editable fallback starter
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
            (type === 'result' && statuses.result === 'rough'),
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
          hasEstimate: hasEst,
          acceptedBullet: null,
          acceptedSources: Array.isArray(aiItem?.sources)
            ? aiItem.sources
            : BULLET_META[type].sourceKeys,
        };
      });

      trackEvent('bullets_generated');
      onUpdateProject((prev) => ({
        ...prev,
        bullets: nextBullets,
        bulletsSeeded: true,
      }));
    } catch (err) {
      const reason =
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
          ? 'timeout'
          : 'error';
      trackEvent('ai_fallback_used', { reason });
      trackEvent('bullets_generated');
      const fallback = buildFallbackBullets(
        project.elements,
        project.hiddenNames,
      );
      onUpdateProject((prev) => ({
        ...prev,
        bullets: fallback,
        bulletsSeeded: true,
      }));
    } finally {
      window.clearTimeout(timeoutId);
      generationInFlightRef.current = false;
      setIsGeneratingBullets(false);
    }
  }, [onUpdateProject, project]);

  useEffect(() => {
    if (!project.bulletsSeeded) {
      void generateBulletsFromAnswers();
    }
  }, [generateBulletsFromAnswers, project.bulletsSeeded]);

  const handleFieldFocus = (fieldKey: string, initialValue: string) => {
    bulletFieldStartRef.current[fieldKey] = initialValue;
  };

  const handleFieldBlur = (fieldKey: string, currentValue: string) => {
    const startValue = bulletFieldStartRef.current[fieldKey];
    delete bulletFieldStartRef.current[fieldKey];
    if (startValue !== undefined && startValue !== currentValue) {
      trackEvent('bullet_edited');
    }
  };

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
    setEditDraft(getCombinedElementAnswer(project.elements[key]));
  };

  const handleSaveElement = (key: ElementKey) => {
    const masked = applyHiddenNamesPlainText(
      editDraft.trim(),
      project.hiddenNames,
    );
    const prevEl = project.elements[key];
    const nextStatus = evaluateElementStatus(
      key,
      masked,
      prevEl.isEstimateFlagged,
      prevEl.skippedOrNotSure && !masked,
    );

    onUpdateProject((prev) => ({
      ...prev,
      elements: {
        ...prev.elements,
        [key]: {
          ...prev.elements[key],
          answerText: masked,
          answers: masked ? [masked] : [],
          status: nextStatus,
          skippedOrNotSure: masked ? false : prev.elements[key].skippedOrNotSure,
        },
      },
    }));
    setEditingKey(null);
    setEditDraft('');
  };

  const activeBullets = project.bullets.filter((b) => b.isActive);
  const inactiveBullets = project.bullets.filter((b) => !b.isActive);

  const updateBullet = (
    id: string,
    patch: Partial<
      Pick<
        ResumeBullet,
        'verb' | 'text' | 'hasEstimate' | 'source' | 'acceptedBullet' | 'acceptedSources'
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
                  (b.type === 'result' &&
                    normalizeStatus(prev.elements.result.status) === 'rough'),
              );
        return {
          ...b,
          ...patch,
          hasEstimate: nextEstimate,
        };
      }),
    }));
  };

  const handleSuggestWording = async (bullet: ResumeBullet) => {
    if (suggestLoadingId) return;

    setSuggestLoadingId(bullet.id);
    setSuggestionNotices((prev) => {
      const next = { ...prev };
      delete next[bullet.id];
      return next;
    });

    const mask = (text: string) =>
      applyHiddenNamesPlainText(text, project.hiddenNames);

    const maskedAnswers = {
      goal: mask(getCombinedElementAnswer(project.elements.goal)).slice(0, 2000),
      problem: mask(getCombinedElementAnswer(project.elements.problem)).slice(0, 2000),
      role: mask(getCombinedElementAnswer(project.elements.role)).slice(0, 2000),
      decisions: mask(getCombinedElementAnswer(project.elements.decisions)).slice(0, 2000),
      what_you_did: mask(getCombinedElementAnswer(project.elements.actions)).slice(0, 2000),
      result:
        normalizeStatus(project.elements.result.status) === 'missing'
          ? ''
          : mask(getPreferredResultAnswer(project.elements.result)).slice(0, 2000),
    };

    const validationCorpus = buildAllMaskedAnswersText(
      project.elements,
      project.hiddenNames,
      [bullet.text, project.projectTitle, project.roleAtTime],
    );

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch('/api/suggest-bullet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          verb: bullet.verb || '',
          what: mask(bullet.text).slice(0, 1000),
          how: '',
          result:
            bullet.type === 'result' ? maskedAnswers.result.slice(0, 1000) : '',
          answers: maskedAnswers,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        bullet?: string;
        sources?: string[];
      };

      if (typeof data.bullet !== 'string' || !data.bullet.trim()) {
        throw new Error('Empty suggestion');
      }

      const candidate = data.bullet.replace(/\s*\(estimate\)\s*$/i, '').trim();
      const validation = validateAiBullet(
        candidate,
        validationCorpus,
        project.hiddenNames,
      );

      if (!validation.valid) {
        setPendingSuggestions((prev) => {
          const next = { ...prev };
          delete next[bullet.id];
          return next;
        });
        setSuggestionNotices((prev) => ({
          ...prev,
          [bullet.id]:
            'Kept your bullet — the suggested wording did not pass our accuracy check.',
        }));
        return;
      }

      setPendingSuggestions((prev) => ({
        ...prev,
        [bullet.id]: {
          bullet: mask(candidate),
          sources: Array.isArray(data.sources) ? data.sources : [],
        },
      }));
    } catch (err) {
      const reason =
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
          ? 'timeout'
          : 'error';
      trackEvent('ai_fallback_used', { reason });
      setSuggestionNotices((prev) => ({
        ...prev,
        [bullet.id]:
          'Could not fetch a wording suggestion right now — your bullet is unchanged.',
      }));
    } finally {
      window.clearTimeout(timeoutId);
      setSuggestLoadingId(null);
    }
  };

  const handleAcceptSuggestion = (bulletId: string) => {
    const suggestion = pendingSuggestions[bulletId];
    if (!suggestion) return;
    trackEvent('bullet_edited');
    updateBullet(bulletId, {
      text: suggestion.bullet,
      verb: extractLeadingVerb(suggestion.bullet),
      source: 'ai',
      acceptedBullet: null,
      acceptedSources: suggestion.sources,
    });
    setPendingSuggestions((prev) => {
      const next = { ...prev };
      delete next[bulletId];
      return next;
    });
  };

  const handleDismissSuggestion = (bulletId: string) => {
    setPendingSuggestions((prev) => {
      const next = { ...prev };
      delete next[bulletId];
      return next;
    });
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
          ? { ...b, isActive: true, verb: '', text: '' }
          : b,
      ),
    }));
  };

  const composedActiveBullets = activeBullets.map((b) => ({
    bullet: b,
    composed: composeBulletParts(b, project.hiddenNames),
  }));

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

  // Before/After "After" shows Bullet 1 (the Result bullet) exactly as on the Review screen
  const resultBulletItem =
    composedActiveBullets.find((item) => item.bullet.type === 'result') ??
    composedActiveBullets[0];
  const hasPastedNotes = project.pastedNotes.trim().length > 0;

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
                <span>Copy bullets</span>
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
            <div className="rounded-[10px] border border-[#EADFE3] bg-[#F5EDF1]/60 p-4">
              <p className="text-xs font-medium text-[#5B2147]">After</p>
              <p className="mt-2 text-sm leading-relaxed text-[#2A1A24]">
                {isGeneratingBullets ? (
                  <span className="text-[#6B5560]">
                    Drafting your Result bullet from your answers…
                  </span>
                ) : resultBulletItem?.composed.hasContent ? (
                  <>
                    <MaskedText
                      text={resultBulletItem.composed.plainText}
                      hiddenNames={project.hiddenNames}
                    />
                    {resultBulletItem.composed.hasEstimate && (
                      <>
                        {' '}
                        <span className="text-xs font-medium text-[#8A5A12]">
                          (estimate)
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="text-[#6B5560]">
                    Fill in Bullet 1 below to see your updated line here.
                  </span>
                )}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Main Two-Column Review Layout: Bullet Builder + Project Story Card */}
      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left/Primary: Bullet Builder (7 cols) */}
        <section aria-label="Bullet builder" className="space-y-5 lg:col-span-7">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-2xl font-medium text-[#2A1A24]">
              Your resume bullets
            </h2>
            <span className="text-xs text-[#6B5560] tabular-nums">
              {activeBullets.length} of 3 bullets
            </span>
          </div>

          {isGeneratingBullets && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-3 rounded-[12px] border border-[#EADFE3] bg-white px-5 py-6"
            >
              <svg
                width="36"
                height="16"
                viewBox="0 0 36 16"
                fill="none"
                aria-hidden="true"
                className="shrink-0 overflow-visible"
              >
                <path
                  d="M2 10.5 C6 3, 10 3, 13.5 9.5 C16.5 14.5, 20.5 14, 24 7.5 C27 2.5, 31 4, 34 9.5"
                  stroke="#5B2147"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={1}
                  className="animate-squiggle-draw"
                />
              </svg>
              <span className="text-[15px] text-[#6B5560]">
                Drafting your bullets from your answers…
              </span>
            </div>
          )}

          {!isGeneratingBullets &&
            composedActiveBullets.map(({ bullet, composed }, index) => {
              const meta = BULLET_META[bullet.type] ?? BULLET_META.result;
              const pendingSuggestion = pendingSuggestions[bullet.id];
              const suggestionNotice = suggestionNotices[bullet.id];
              const isSuggesting = suggestLoadingId === bullet.id;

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
                    : getCombinedElementAnswer(el);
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

              return (
                <article
                  key={bullet.id}
                  className="rounded-[12px] border border-[#EADFE3] bg-white p-5 sm:p-6"
                >
                  {/* Bullet Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h3 className="font-display text-base font-medium text-[#2A1A24] tabular-nums">
                        Bullet {index + 1} · {meta.title}
                      </h3>
                      <span className="text-xs text-[#6B5560]">
                        ({meta.subtitle})
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleSuggestWording(bullet)}
                        disabled={
                          Boolean(suggestLoadingId) || !hasAnySourceOrDraft
                        }
                        className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-3 py-1.5 text-xs font-medium text-[#5B2147] transition-colors hover:bg-[#FBF7F4] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                      >
                        <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isSuggesting ? 'Tidying…' : 'Suggest wording'}
                        </span>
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
                          aria-label={`Remove bullet ${index + 1}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Live Preview */}
                  <div className="mt-4 rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4] px-4 py-3.5">
                    {composed.hasContent ? (
                      <p className="text-sm leading-relaxed text-[#2A1A24] sm:text-[15px]">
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
                    ) : (
                      <p className="text-sm text-[#6B5560]">
                        {bullet.type === 'decision' &&
                        normalizeStatus(project.elements.decisions.status) ===
                          'missing'
                          ? 'Decisions is missing — answer it or write this bullet in your own words.'
                          : bullet.type === 'ownership' &&
                              normalizeStatus(project.elements.role.status) ===
                                'missing'
                            ? 'Your role is missing — answer it or write this bullet in your own words.'
                            : 'Write or edit this bullet in your own words below.'}
                      </p>
                    )}

                    {bullet.type === 'result' &&
                      normalizeStatus(project.elements.result.status) ===
                        'missing' && (
                        <p className="mt-2 text-xs font-medium text-[#8A5A12]">
                          Result is missing — add a rough number or before-and-after to strengthen this bullet.
                        </p>
                      )}
                  </div>

                  {/* Quick Accuracy Feedback */}
                  {(() => {
                    const feedback = bulletFeedback[bullet.id];
                    const isUp = feedback?.rating === 'up';
                    const isDown = feedback?.rating === 'down';
                    const selectedReasons = feedback?.reasons ?? [];

                    return (
                      <div className="mt-2.5">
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
                    );
                  })()}

                  {/* Suggestion Preview Requiring User Acceptance */}
                  {pendingSuggestion && (
                    <div className="mt-3 rounded-[10px] border border-[#5B2147]/25 bg-[#F5EDF1]/60 px-4 py-3.5">
                      <p className="text-xs font-medium text-[#5B2147]">
                        Suggested wording preview
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#2A1A24]">
                        <MaskedText
                          text={pendingSuggestion.bullet}
                          hiddenNames={project.hiddenNames}
                        />
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAcceptSuggestion(bullet.id)}
                          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#5B2147] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Accept wording</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDismissSuggestion(bullet.id)}
                          className="inline-flex items-center gap-1 rounded-[10px] border border-[#EADFE3] bg-white px-3 py-1.5 text-xs font-medium text-[#6B5560] hover:text-[#2A1A24] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {suggestionNotice && (
                    <p className="mt-2.5 text-xs text-[#6B5560]" role="status">
                      {suggestionNotice}
                    </p>
                  )}

                  {/* Editable Bullet Field + Verb Picker from User's Own Answers */}
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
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
                            trackEvent('bullet_edited');
                            updateBullet(bullet.id, {
                              verb: nextVerb,
                              text: nextVerb
                                ? applyVerbToBulletText(
                                    bullet.text,
                                    nextVerb,
                                    bullet.verb,
                                  )
                                : bullet.text,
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
                          : 'Edit the bullet directly below in your own words.'}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor={`bullet-text-${bullet.id}`}
                        className="block text-xs font-medium text-[#6B5560]"
                      >
                        Bullet wording
                      </label>
                      <textarea
                        id={`bullet-text-${bullet.id}`}
                        rows={3}
                        value={bullet.text}
                        onFocus={() =>
                          handleFieldFocus(`${bullet.id}:text`, bullet.text)
                        }
                        onBlur={(e) =>
                          handleFieldBlur(`${bullet.id}:text`, e.target.value)
                        }
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          updateBullet(bullet.id, {
                            text: nextVal,
                            verb: extractLeadingVerb(nextVal) || bullet.verb,
                          });
                        }}
                        placeholder={meta.placeholder}
                        className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#2A1A24] placeholder:text-[#7A6A72] focus:border-[#5B2147]"
                      />
                    </div>
                  </div>

                  {/* From your answers — relevant answer excerpts underneath */}
                  <div className="mt-4 border-t border-[#EADFE3] pt-3.5">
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
                              onClick={() => scrollToStoryElement(entry.key)}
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
                    <Check className="h-4 w-4 text-[#5B2147]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[#6B5560]" aria-hidden="true" />
                    <span>Copy bullets</span>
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
                const combinedAnswer = getCombinedElementAnswer(el);
                const isEditing = editingKey === def.key;
                const isHighlighted = highlightedKey === def.key;
                const hasAnswer = combinedAnswer.length > 0;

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
                      <p className="mt-2 text-sm leading-relaxed text-[#2A1A24]">
                        <MaskedText
                          text={combinedAnswer}
                          hiddenNames={project.hiddenNames}
                        />
                      </p>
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
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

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
