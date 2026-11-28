import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  CircleDot,
  Copy,
  PenLine,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import {
  ACTION_VERBS,
  ActionVerb,
  ElementKey,
  ResumeBullet,
  WorkloreProject,
} from '../types/worklore';
import {
  allNumbersExistInAnswers,
  applyHiddenNamesPlainText,
  composeBulletParts,
  ELEMENT_DEFINITIONS,
  evaluateElementStatus,
  hasEstimateWording,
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
  const [suggestLoadingId, setSuggestLoadingId] = useState<string | null>(null);
  const [pendingSuggestions, setPendingSuggestions] = useState<
    Record<string, { bullet: string; sources: string[] }>
  >({});
  const [suggestionNotices, setSuggestionNotices] = useState<
    Record<string, string>
  >({});

  const storyRefs = useRef<Partial<Record<ElementKey, HTMLDivElement | null>>>(
    {},
  );
  const bulletFieldStartRef = useRef<Record<string, string>>({});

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

  const scrollToStoryElement = (key: ElementKey) => {
    const target = storyRefs.current[key];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedKey(key);
    }
  };

  const handleStartEditElement = (key: ElementKey) => {
    setEditingKey(key);
    setEditDraft(project.elements[key].answerText);
  };

  const handleSaveElement = (key: ElementKey) => {
    const trimmed = editDraft.trim();
    const prevEl = project.elements[key];
    const nextStatus = evaluateElementStatus(
      key,
      trimmed,
      prevEl.isEstimateFlagged,
      prevEl.skippedOrNotSure && !trimmed,
    );

    onUpdateProject((prev) => ({
      ...prev,
      elements: {
        ...prev.elements,
        [key]: {
          ...prev.elements[key],
          answerText: trimmed,
          status: nextStatus,
          skippedOrNotSure: trimmed ? false : prev.elements[key].skippedOrNotSure,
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
        'verb' | 'what' | 'how' | 'result' | 'acceptedBullet' | 'acceptedSources'
      >
    >,
  ) => {
    const clearsAccepted =
      'verb' in patch || 'what' in patch || 'how' in patch || 'result' in patch;

    onUpdateProject((prev) => ({
      ...prev,
      bullets: prev.bullets.map((b) =>
        b.id === id
          ? {
              ...b,
              ...patch,
              ...(clearsAccepted && !('acceptedBullet' in patch)
                ? { acceptedBullet: null, acceptedSources: undefined }
                : {}),
            }
          : b,
      ),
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
      goal: mask(project.elements.goal.answerText),
      problem: mask(project.elements.problem.answerText),
      role: mask(project.elements.role.answerText),
      decisions: mask(project.elements.decisions.answerText),
      what_you_did: mask(project.elements.actions.answerText),
      result:
        project.elements.result.status === 'missing'
          ? ''
          : mask(project.elements.result.answerText),
    };

    const allowedNumberText = [
      maskedAnswers.goal,
      maskedAnswers.problem,
      maskedAnswers.role,
      maskedAnswers.decisions,
      maskedAnswers.what_you_did,
      maskedAnswers.result,
      mask(bullet.what),
      mask(bullet.how),
      mask(bullet.result),
    ].join(' ');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch('/api/suggest-bullet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          verb: bullet.verb,
          what: mask(bullet.what),
          how: mask(bullet.how),
          result: mask(bullet.result),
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

      const candidate = data.bullet.trim();

      // Code guardrail: every number in the suggested bullet must appear in the user's answers
      if (!allNumbersExistInAnswers(candidate, allowedNumberText)) {
        setPendingSuggestions((prev) => {
          const next = { ...prev };
          delete next[bullet.id];
          return next;
        });
        setSuggestionNotices((prev) => ({
          ...prev,
          [bullet.id]:
            'Kept your template bullet — the suggested wording introduced a number that was not in your answers.',
        }));
        return;
      }

      setPendingSuggestions((prev) => ({
        ...prev,
        [bullet.id]: {
          bullet: candidate,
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
          'Could not fetch a wording suggestion right now — your template bullet is unchanged.',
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
      acceptedBullet: suggestion.bullet,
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
          ? { ...b, isActive: true, what: '', how: '', result: '' }
          : b,
      ),
    }));
  };

  const composedActiveBullets = activeBullets.map((b) => ({
    bullet: b,
    composed: composeBulletParts(b, project.hiddenNames),
  }));

  const approvedPlainBullets = composedActiveBullets
    .filter((item) => item.composed.hasContent)
    .map((item) => `• ${item.composed.plainText}`);

  const handleCopyBullets = async () => {
    if (approvedPlainBullets.length === 0) return;
    const textToCopy = approvedPlainBullets.join('\n');
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      trackEvent('bullets_copied');
    } catch {
      // Fallback for restricted clipboard environments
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

  const firstBulletComposed = composedActiveBullets[0]?.composed;
  const hasPastedNotes = project.pastedNotes.trim().length > 0;
  const resultIsEstimateInStory = project.elements.result.status === 'estimate';

  return (
    <main className="ph-no-capture mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      {/* Page Title & Action Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#EADFE3] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B5560]">
            {project.roleAtTime}
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#2A1A24] sm:text-4xl [text-wrap:balance]">
            {project.projectTitle}
          </h1>
          <p className="mt-2 text-sm text-[#6B5560]">
            Shape your own words into 3 clear resume bullets. Nothing is
            invented or rewritten for you.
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
            disabled={approvedPlainBullets.length === 0}
            className={`inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              approvedPlainBullets.length > 0
                ? 'text-[#2A1A24] hover:bg-[#FBF7F4] cursor-pointer'
                : 'text-[#A8999F] cursor-not-allowed'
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
                {firstBulletComposed?.hasContent ? (
                  <MaskedText
                    text={firstBulletComposed.plainText}
                    hiddenNames={project.hiddenNames}
                  />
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

          {composedActiveBullets.map(({ bullet, composed }, index) => {
            const bulletUsesEstimate =
              composed.hasResult &&
              (hasEstimateWording(bullet.result) ||
                (index === 0 && resultIsEstimateInStory));
            const pendingSuggestion = pendingSuggestions[bullet.id];
            const suggestionNotice = suggestionNotices[bullet.id];
            const isSuggesting = suggestLoadingId === bullet.id;
            const hasAnySourceOrDraft = Boolean(
              bullet.what.trim() ||
                bullet.how.trim() ||
                bullet.result.trim() ||
                project.elements.actions.answerText.trim() ||
                project.elements.decisions.answerText.trim(),
            );

            return (
              <article
                key={bullet.id}
                className="rounded-[12px] border border-[#EADFE3] bg-white p-5 sm:p-6"
              >
                {/* Bullet Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h3 className="font-display text-base font-medium text-[#2A1A24] tabular-nums">
                      Bullet {index + 1}
                    </h3>
                    {bulletUsesEstimate && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B7791F]">
                        <CircleDot className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>estimate</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleSuggestWording(bullet)}
                      disabled={Boolean(suggestLoadingId) || !hasAnySourceOrDraft}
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
                    </p>
                  ) : (
                    <p className="text-sm text-[#6B5560]">
                      Choose a verb and fill in what you did to preview this
                      bullet.
                    </p>
                  )}
                  {bullet.acceptedBullet && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B5560]">
                      <span>Using accepted wording</span>
                      <button
                        type="button"
                        onClick={() => {
                          trackEvent('bullet_edited');
                          updateBullet(bullet.id, {
                            acceptedBullet: null,
                            acceptedSources: undefined,
                          });
                        }}
                        className="font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
                      >
                        Revert to template
                      </button>
                    </div>
                  )}
                  {!composed.hasResult && (
                    <p className="mt-2 text-xs font-medium text-[#B7791F]">
                      Add a result to strengthen this.
                    </p>
                  )}
                </div>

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

                {/* Builder Fields */}
                <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-12">
                  <div className="sm:col-span-4">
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
                        trackEvent('bullet_edited');
                        updateBullet(bullet.id, {
                          verb: e.target.value as ActionVerb,
                        });
                      }}
                      className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3 py-2 text-sm text-[#2A1A24] focus:border-[#5B2147]"
                    >
                      {ACTION_VERBS.map((verb) => (
                        <option key={verb} value={verb}>
                          {verb}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-8">
                    <label
                      htmlFor={`what-${bullet.id}`}
                      className="block text-xs font-medium text-[#6B5560]"
                    >
                      What you did
                    </label>
                    <input
                      id={`what-${bullet.id}`}
                      type="text"
                      value={bullet.what}
                      onFocus={() =>
                        handleFieldFocus(`${bullet.id}:what`, bullet.what)
                      }
                      onBlur={(e) =>
                        handleFieldBlur(`${bullet.id}:what`, e.target.value)
                      }
                      onChange={(e) =>
                        updateBullet(bullet.id, { what: e.target.value })
                      }
                      placeholder="e.g. the checkout validation redesign"
                      className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3 py-2 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147]"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor={`how-${bullet.id}`}
                      className="block text-xs font-medium text-[#6B5560]"
                    >
                      How
                    </label>
                    <input
                      id={`how-${bullet.id}`}
                      type="text"
                      value={bullet.how}
                      onFocus={() =>
                        handleFieldFocus(`${bullet.id}:how`, bullet.how)
                      }
                      onBlur={(e) =>
                        handleFieldBlur(`${bullet.id}:how`, e.target.value)
                      }
                      onChange={(e) =>
                        updateBullet(bullet.id, { how: e.target.value })
                      }
                      placeholder="e.g. prioritizing phased rollout with support"
                      className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3 py-2 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147]"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor={`result-${bullet.id}`}
                      className="block text-xs font-medium text-[#6B5560]"
                    >
                      Result
                    </label>
                    <input
                      id={`result-${bullet.id}`}
                      type="text"
                      value={bullet.result}
                      onFocus={() =>
                        handleFieldFocus(`${bullet.id}:result`, bullet.result)
                      }
                      onBlur={(e) =>
                        handleFieldBlur(`${bullet.id}:result`, e.target.value)
                      }
                      onChange={(e) =>
                        updateBullet(bullet.id, { result: e.target.value })
                      }
                      placeholder="e.g. cutting manual checks by ~40%"
                      className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3 py-2 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147]"
                    />
                  </div>
                </div>

                {/* Source Attribution Links */}
                <p className="mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-[#EADFE3] pt-3 text-xs text-[#6B5560]">
                  <span>From your answers:</span>
                  <button
                    type="button"
                    onClick={() => scrollToStoryElement('actions')}
                    className="font-medium text-[#5B2147] underline decoration-[#EADFE3] underline-offset-4 hover:decoration-[#5B2147] cursor-pointer"
                  >
                    What you did
                  </button>
                  <span aria-hidden="true" className="text-[#A8999F]">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => scrollToStoryElement('decisions')}
                    className="font-medium text-[#5B2147] underline decoration-[#EADFE3] underline-offset-4 hover:decoration-[#5B2147] cursor-pointer"
                  >
                    Decisions
                  </button>
                  <span aria-hidden="true" className="text-[#A8999F]">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => scrollToStoryElement('result')}
                    className="font-medium text-[#5B2147] underline decoration-[#EADFE3] underline-offset-4 hover:decoration-[#5B2147] cursor-pointer"
                  >
                    Result
                  </button>
                </p>
              </article>
            );
          })}

          {inactiveBullets.length > 0 && (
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
                disabled={approvedPlainBullets.length === 0}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  approvedPlainBullets.length > 0
                    ? 'text-[#2A1A24] hover:bg-[#FBF7F4] cursor-pointer'
                    : 'text-[#A8999F] cursor-not-allowed'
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
                const isEditing = editingKey === def.key;
                const isHighlighted = highlightedKey === def.key;
                const hasAnswer = el.answerText.trim().length > 0;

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
                          text={el.answerText}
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
              you can rebuild another project. Make sure you've copied your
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
