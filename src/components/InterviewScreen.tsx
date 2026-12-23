import {
  useCallback,
  useEffect,
  useRef,
  useState,
  KeyboardEvent,
} from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Mic,
  Send,
  Square,
  SlidersHorizontal,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { useSpeechInput } from '../lib/useSpeechInput';
import {
  ChatMessage,
  ElementKey,
  WorkloreProject,
} from '../types/worklore';
import {
  applyHiddenNamesPlainText,
  countWords,
  dedupeElementAnswers,
  ELEMENT_DEFINITIONS,
  ELEMENT_MAP,
  evaluateElementStatus,
  getCombinedElementAnswer,
  getFollowUpLimit,
  getStorySummaryStats,
  hasEstimateWording,
  hasResultMetricOrBeforeAfter,
  loadProject,
  makeId,
  MEMORY_NUDGE_PROMPT,
  mergeElementAnswers,
  normalizeStatus,
  persistInterviewScrollY,
  RESULT_ESTIMATE_PROMPT,
} from '../utils/workloreEngine';
import { InterviewTour, TourStep } from './InterviewTour';
import { MaskedText } from './MaskedText';
import { StatusIndicator } from './StatusIndicator';

const TOUR_SEEN_KEY = 'tour_seen';
// Said after "Not sure", so the way out (asking someone) is seen at the
// moment of doubt, not hidden in a hover hint.
const NOT_SURE_ACK =
  "No problem, we'll leave it open. You can ask someone who was there from your review screen.";

type ChipKey = 'not_sure' | 'rough' | 'skip';

function getChipConfig(elementKey: ElementKey): Array<{
  key: ChipKey;
  label: string;
  id: string;
  hint: string;
  prefill?: string;
}> {
  const isResult = elementKey === 'result';
  return [
    {
      key: 'not_sure',
      label: 'Not sure',
      id: 'chip-hint-not-sure',
      hint: 'Move on. You can ask someone who was there later.',
    },
    {
      key: 'rough',
      label: isResult ? 'Rough number' : 'Rough idea',
      id: isResult ? 'chip-hint-rough-number' : 'chip-hint-rough-idea',
      hint: isResult
        ? "A best guess is fine, like 'about 20%'."
        : "Share what you remember, even if you're not certain.",
      prefill: isResult ? 'About ' : 'Roughly, ',
    },
    {
      key: 'skip',
      label: 'Skip',
      id: 'chip-hint-skip',
      hint: 'Come back to this later.',
    },
  ];
}

interface InterviewScreenProps {
  project: WorkloreProject;
  onUpdateProject: (updater: (prev: WorkloreProject) => WorkloreProject) => void;
  onEditSetup: () => void;
  onFinishToReview: () => void;
}

export function InterviewScreen({
  project,
  onUpdateProject,
  onEditSetup,
  onFinishToReview,
}: InterviewScreenProps) {
  const [draft, setDraft] = useState('');
  const speech = useSpeechInput(draft, setDraft);
  const [isThinking, setIsThinking] = useState(false);
  const [thinkingSlow, setThinkingSlow] = useState(false);
  const [pendingRoughElement, setPendingRoughElement] =
    useState<ElementKey | null>(null);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [recoveredNotice, setRecoveredNotice] = useState<{
    key: ElementKey;
    label: string;
  } | null>(null);

  const [hoveredChip, setHoveredChip] = useState<ChipKey | null>(null);
  const [focusedChip, setFocusedChip] = useState<ChipKey | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState<TourStep>(1);
  const [tourSteps, setTourSteps] = useState<TourStep[]>([1, 2, 3]);
  const [composerHeight, setComposerHeight] = useState(112);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [scrollRequestId, setScrollRequestId] = useState(0);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const questionTargetRef = useRef<HTMLDivElement | null>(null);
  const composerTargetRef = useRef<HTMLDivElement | null>(null);
  const desktopPanelTargetRef = useRef<HTMLElement | null>(null);
  const mobilePanelTargetRef = useRef<HTMLDivElement | null>(null);
  const tourAutoCheckedRef = useRef<boolean>(false);
  const isRestoringScrollRef = useRef<boolean>(false);
  const composerHeightRef = useRef<number>(112);
  const isNearBottomRef = useRef<boolean>(true);
  const programmaticScrollUntilRef = useRef<number>(0);
  const scrollRafRef = useRef<number | null>(null);
  const lastListHeightRef = useRef<number>(0);
  const submittingRef = useRef<boolean>(false);

  const currentDef =
    ELEMENT_DEFINITIONS[project.currentElementIndex] ?? ELEMENT_DEFINITIONS[0];
  const currentElement = project.elements[currentDef.key];
  const stats = getStorySummaryStats(project.elements);

  const isCompletedAll =
    project.currentElementIndex >= ELEMENT_DEFINITIONS.length;

  const isCurrentRoughMarked =
    pendingRoughElement === currentDef.key || currentElement.isEstimateFlagged;

  // Switch loader copy at 3s while waiting for AI response
  useEffect(() => {
    if (!isThinking) {
      setThinkingSlow(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setThinkingSlow(true);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [isThinking]);

  const NEAR_BOTTOM_PX = 120;

  const getScrollBehavior = useCallback((): ScrollBehavior => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return 'instant' as ScrollBehavior;
    }
    return 'smooth';
  }, []);

  const getDistanceFromBottom = useCallback((): number => {
    const sentinel = chatEndRef.current;
    const viewportHeight =
      typeof window !== 'undefined'
        ? (window.visualViewport?.height ?? window.innerHeight)
        : 0;
    if (!sentinel) {
      const doc = document.documentElement;
      return Math.max(0, doc.scrollHeight - (window.scrollY + viewportHeight));
    }
    const composerRect = composerTargetRef.current?.getBoundingClientRect();
    const composerTop =
      composerRect && composerRect.height > 0
        ? Math.min(composerRect.top, viewportHeight - composerRect.height - 16)
        : viewportHeight - (composerHeightRef.current + 16);
    const sentinelBottom = sentinel.getBoundingClientRect().bottom;
    return sentinelBottom - (composerTop - 24);
  }, []);

  const updateNearBottomState = useCallback(() => {
    if (isRestoringScrollRef.current) return;
    const distance = getDistanceFromBottom();
    const near = distance <= NEAR_BOTTOM_PX;

    if (Date.now() < programmaticScrollUntilRef.current) {
      if (near) {
        programmaticScrollUntilRef.current = 0;
        isNearBottomRef.current = true;
        setShowJumpToLatest(false);
      }
      return;
    }

    isNearBottomRef.current = near;
    setShowJumpToLatest(!near);
  }, [getDistanceFromBottom]);

  const scrollToEnd = useCallback(
    (forcePin = false) => {
      if (forcePin) {
        isNearBottomRef.current = true;
        setShowJumpToLatest(false);
      }
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        const sentinel = chatEndRef.current;
        if (!sentinel) return;
        const behavior = getScrollBehavior();
        if (behavior === 'smooth') {
          programmaticScrollUntilRef.current = Date.now() + 750;
        } else {
          programmaticScrollUntilRef.current = 0;
        }
        sentinel.scrollIntoView({ behavior, block: 'end' });
        if (behavior !== 'smooth') {
          isNearBottomRef.current = true;
          setShowJumpToLatest(false);
        }
      });
    },
    [getScrollBehavior],
  );

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  // Measure composer height dynamically (updates when textarea grows or "Marked as rough" appears)
  useEffect(() => {
    const el = composerTargetRef.current;
    if (!el) return;

    const updateHeight = () => {
      const measured = Math.ceil(el.getBoundingClientRect().height);
      if (measured > 0 && measured !== composerHeightRef.current) {
        composerHeightRef.current = measured;
        setComposerHeight(measured);
      }
    };

    updateHeight();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      updateHeight();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isCompletedAll, isCurrentRoughMarked]);

  // Auto-grow textarea cleanly up to 160px so composer ResizeObserver tracks multi-line drafts
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 160);
    el.style.height = `${nextHeight}px`;
  }, [draft]);

  // Restore saved scroll position on mount (after page refresh or returning to interview)
  useEffect(() => {
    const savedScrollY = loadProject().interviewScrollY;
    if (typeof savedScrollY !== 'number' || savedScrollY < 0) {
      if (project.messages.length > 1) {
        scrollToEnd(true);
      }
      return;
    }

    isRestoringScrollRef.current = true;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      window.scrollTo({
        top: savedScrollY,
        behavior: 'instant' as ScrollBehavior,
      });
      raf2 = window.requestAnimationFrame(() => {
        window.scrollTo({
          top: savedScrollY,
          behavior: 'instant' as ScrollBehavior,
        });
        isRestoringScrollRef.current = false;
        updateNearBottomState();
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      isRestoringScrollRef.current = false;
    };
  }, [scrollToEnd, updateNearBottomState]);

  // Track scroll position for persistence + near-bottom state + manual scroll-up detection
  useEffect(() => {
    let debounceTimer: number | null = null;

    const saveCurrentScroll = () => {
      if (isRestoringScrollRef.current) return;
      persistInterviewScrollY(window.scrollY);
    };

    const handleScroll = () => {
      if (isRestoringScrollRef.current) return;
      updateNearBottomState();
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        saveCurrentScroll();
      }, 200);
    };

    // Cancel programmatic scroll grace window immediately if the user manually scrolls up
    const handleUserScrollIntent = (e: Event) => {
      if (e.type === 'wheel' && (e as WheelEvent).deltaY >= 0) return;
      if (e.type === 'keydown') {
        const key = (e as globalThis.KeyboardEvent).key;
        if (key !== 'ArrowUp' && key !== 'PageUp' && key !== 'Home') return;
      }
      programmaticScrollUntilRef.current = 0;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        saveCurrentScroll();
      }
    };

    // Keep latest message visible on mobile when on-screen keyboard resizes visualViewport
    const handleVisualViewportResize = () => {
      if (isNearBottomRef.current) {
        scrollToEnd(false);
      } else {
        updateNearBottomState();
      }
    };

    const intervalId = window.setInterval(saveCurrentScroll, 1000);
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('wheel', handleUserScrollIntent, { passive: true });
    window.addEventListener('touchmove', handleUserScrollIntent, { passive: true });
    window.addEventListener('keydown', handleUserScrollIntent);
    window.addEventListener('pagehide', saveCurrentScroll);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleVisualViewportResize);

    return () => {
      window.clearInterval(intervalId);
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('wheel', handleUserScrollIntent);
      window.removeEventListener('touchmove', handleUserScrollIntent);
      window.removeEventListener('keydown', handleUserScrollIntent);
      window.removeEventListener('pagehide', saveCurrentScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      vv?.removeEventListener('resize', handleVisualViewportResize);
    };
  }, [scrollToEnd, updateNearBottomState]);

  // Scroll on send (runs after React renders appended message + thinking bubble)
  useEffect(() => {
    if (scrollRequestId === 0) return;
    scrollToEnd(true);
  }, [scrollRequestId, scrollToEnd]);

  // Stay pinned while near the bottom whenever message list grows or changes size
  useEffect(() => {
    const listEl = messageListRef.current;
    if (!listEl || typeof ResizeObserver === 'undefined') return;

    lastListHeightRef.current = listEl.getBoundingClientRect().height;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      const nextHeight = entry
        ? Math.round(entry.contentRect.height)
        : Math.round(listEl.getBoundingClientRect().height);
      if (nextHeight === lastListHeightRef.current) return;
      lastListHeightRef.current = nextHeight;

      if (isRestoringScrollRef.current) return;
      if (isNearBottomRef.current) {
        scrollToEnd(false);
      } else {
        updateNearBottomState();
      }
    });

    observer.observe(listEl);
    return () => observer.disconnect();
  }, [scrollToEnd, updateNearBottomState]);

  // Also keep pinned on message/thinking/recovered updates when near the bottom
  useEffect(() => {
    if (isRestoringScrollRef.current) return;
    if (isNearBottomRef.current) {
      scrollToEnd(false);
    } else {
      updateNearBottomState();
    }
  }, [project.messages.length, isThinking, recoveredNotice, scrollToEnd, updateNearBottomState]);

  useEffect(() => {
    if (!recoveredNotice) return;
    const timer = window.setTimeout(() => {
      setRecoveredNotice(null);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [recoveredNotice]);

  // Auto-open the tour once, after the first answer lands (never over the
  // answer box on question 1). The chips already explain how to answer, so
  // this run only points at the story panel that just filled in.
  useEffect(() => {
    if (tourAutoCheckedRef.current) return;
    if (isThinking) return;
    const hasFirstAnswer = project.messages.some((m) => m.sender === 'user');
    if (!hasFirstAnswer) return;
    tourAutoCheckedRef.current = true;

    try {
      if (window.localStorage.getItem(TOUR_SEEN_KEY)) {
        return;
      }
      window.localStorage.setItem(TOUR_SEEN_KEY, '1');
    } catch {
      // Continue if storage is restricted
    }

    setTourSteps([3]);
    setTourStep(3);
    setTourOpen(true);
    trackEvent('tour_started');
    trackEvent('tour_step_viewed', { step: 3 });
  }, [project.messages, isThinking]);

  const getTourTargetElement = useCallback((step: TourStep): HTMLElement | null => {
    if (step === 1) {
      return questionTargetRef.current;
    }
    if (step === 2) {
      return composerTargetRef.current;
    }
    const desktopEl = desktopPanelTargetRef.current;
    if (desktopEl && desktopEl.getBoundingClientRect().width > 0) {
      return desktopEl;
    }
    return mobilePanelTargetRef.current;
  }, []);

  const handleReplayTour = () => {
    try {
      window.localStorage.setItem(TOUR_SEEN_KEY, '1');
    } catch {
      // Ignore
    }
    setMobilePanelOpen(false);
    setTourSteps([1, 2, 3]);
    setTourStep(1);
    setTourOpen(true);
    trackEvent('tour_started');
    trackEvent('tour_step_viewed', { step: 1 });
  };

  const handleTourNext = () => {
    const position = tourSteps.indexOf(tourStep);
    if (position >= 0 && position < tourSteps.length - 1) {
      const next = tourSteps[position + 1];
      setTourStep(next);
      trackEvent('tour_step_viewed', { step: next });
      return;
    }
    setTourOpen(false);
    trackEvent('tour_completed');
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleTourSkip = useCallback(() => {
    setTourOpen(false);
    trackEvent('tour_skipped', { step: tourStep });
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [tourStep]);

  const findNextIndex = (fromIndex: number): number => {
    const next = fromIndex + 1;
    if (next < ELEMENT_DEFINITIONS.length) {
      return next;
    }
    return ELEMENT_DEFINITIONS.length;
  };

  const handleJumpToElement = (index: number) => {
    const def = ELEMENT_DEFINITIONS[index];
    if (!def) return;
    const el = project.elements[def.key];

    const alreadyAsked = project.messages.some(
      (m) => m.elementKey === def.key && m.sender === 'interviewer',
    );

    const promptText =
      alreadyAsked && getCombinedElementAnswer(el).length > 0
        ? `Let's add to ${def.label}. ${def.question}`
        : def.question;

    setPendingRoughElement(null);

    onUpdateProject((prev) => ({
      ...prev,
      currentElementIndex: index,
      activeFollowUpPrompt: null,
      messages: [
        ...prev.messages,
        {
          id: makeId('msg'),
          sender: 'interviewer',
          elementKey: def.key,
          text: promptText,
          kind: 'question',
          timestamp: Date.now(),
        },
      ],
    }));

    setMobilePanelOpen(false);
    isNearBottomRef.current = true;
    setShowJumpToLatest(false);
    setScrollRequestId((n) => n + 1);
    window.setTimeout(() => inputRef.current?.focus(), 80);
  };

  const getLatestQuestionAsked = (key: ElementKey): string => {
    for (let i = project.messages.length - 1; i >= 0; i -= 1) {
      const m = project.messages[i];
      if (m.sender === 'interviewer' && m.elementKey === key) {
        return m.text;
      }
    }
    return ELEMENT_MAP[key].question;
  };

  const applyRuleBasedOutcome = (
    activeIndex: number,
    nextAnswers: string[],
    combinedText: string,
    isEstimateFlagged: boolean,
  ) => {
    const def = ELEMENT_DEFINITIONS[activeIndex];
    const prevEl = project.elements[def.key];

    const nextStatus = evaluateElementStatus(
      def.key,
      combinedText,
      isEstimateFlagged,
      false,
    );

    const words = countWords(combinedText);
    const hasResultMetric = hasResultMetricOrBeforeAfter(combinedText);

    const newMessages: ChatMessage[] = [];
    let nextIndex = activeIndex;
    let nextFollowUpCount = prevEl.followUpCount;
    let nextFollowUpPrompt: string | null = null;

    const shouldCheckResultMetric =
      def.key === 'result' && !hasResultMetric && !isEstimateFlagged;
    const needsMoreWords =
      words < 10 && !(isEstimateFlagged && words >= 4 && !shouldCheckResultMetric);

    const canFollowUp = prevEl.followUpCount < getFollowUpLimit(def.key);

    if (canFollowUp && (shouldCheckResultMetric || needsMoreWords)) {
      let followUpText = MEMORY_NUDGE_PROMPT;

      if (shouldCheckResultMetric) {
        const alreadyAskedResultPrompt = project.messages.some(
          (m) =>
            m.elementKey === 'result' &&
            m.sender === 'interviewer' &&
            m.text === RESULT_ESTIMATE_PROMPT,
        );
        followUpText = alreadyAskedResultPrompt
          ? MEMORY_NUDGE_PROMPT
          : RESULT_ESTIMATE_PROMPT;
      } else if (
        project.messages.some(
          (m) =>
            m.elementKey === def.key &&
            m.sender === 'interviewer' &&
            m.text === MEMORY_NUDGE_PROMPT,
        )
      ) {
        followUpText =
          'Even one extra sentence about what happened or who was involved helps make your bullet concrete.';
      }

      nextFollowUpCount += 1;
      nextFollowUpPrompt = followUpText;
      newMessages.push({
        id: makeId('msg'),
        sender: 'interviewer',
        elementKey: def.key,
        text: followUpText,
        kind: 'followUp',
        timestamp: Date.now() + 1,
      });
    } else {
      nextIndex = findNextIndex(activeIndex);

      if (nextIndex < ELEMENT_DEFINITIONS.length) {
        const nextDef = ELEMENT_DEFINITIONS[nextIndex];
        const ack =
          nextStatus === 'covered' || nextStatus === 'rough'
            ? "That's useful."
            : 'Got it.';
        newMessages.push({
          id: makeId('msg'),
          sender: 'interviewer',
          elementKey: nextDef.key,
          text: `${ack} ${nextDef.question}`,
          kind: 'question',
          timestamp: Date.now() + 1,
        });
      }
    }

    const didRecover =
      normalizeStatus(prevEl.status) === 'missing' &&
      (nextStatus === 'covered' || nextStatus === 'rough');

    if (didRecover) {
      setRecoveredNotice({ key: def.key, label: def.shortLabel });
    }

    const updatedElements = {
      ...project.elements,
      [def.key]: {
        ...project.elements[def.key],
        answerText: combinedText,
        answers: nextAnswers,
        status: nextStatus,
        followUpCount: nextFollowUpCount,
        isEstimateFlagged,
        skippedOrNotSure: false,
      },
    };

    trackEvent('question_answered', { element: def.key, status: nextStatus });
    if (nextFollowUpPrompt) {
      trackEvent('followup_asked', { element: def.key, source: 'rules' });
    }
    if (didRecover) {
      trackEvent('detail_recovered', { element: def.key });
    }
    if (nextIndex >= ELEMENT_DEFINITIONS.length) {
      trackEvent('record_completed', {
        story_strength: getStorySummaryStats(updatedElements).coveredOrEstimateCount,
        questions_asked: project.messages.filter((m) => m.sender === 'interviewer')
          .length,
      });
    }

    onUpdateProject((prev) => ({
      ...prev,
      currentElementIndex: nextIndex,
      activeFollowUpPrompt: nextFollowUpPrompt,
      bulletsSeeded: false,
      elements: {
        ...prev.elements,
        [def.key]: {
          ...prev.elements[def.key],
          answerText: combinedText,
          answers: nextAnswers,
          status: nextStatus,
          followUpCount: nextFollowUpCount,
          isEstimateFlagged,
          skippedOrNotSure: false,
        },
      },
      messages: [...prev.messages, ...newMessages],
    }));
  };

  const requestGeminiInterview = async (params: {
    activeIndex: number;
    latestUserText: string;
    nextAnswers: string[];
    combinedText: string;
    isEstimateFlagged: boolean;
    skippedOrNotSure: boolean;
  }) => {
    const {
      activeIndex,
      latestUserText,
      nextAnswers,
      combinedText,
      isEstimateFlagged,
      skippedOrNotSure,
    } = params;
    const def = ELEMENT_DEFINITIONS[activeIndex];
    const prevEl = project.elements[def.key];

    const earlierAnswers = ELEMENT_DEFINITIONS.filter(
      (d) =>
        d.key !== def.key &&
        getCombinedElementAnswer(project.elements[d.key]).length > 0,
    )
      .slice(0, 6)
      .map((d) => ({
        key: d.key,
        label: d.label.slice(0, 300),
        status: normalizeStatus(project.elements[d.key].status),
        answer: applyHiddenNamesPlainText(
          getCombinedElementAnswer(project.elements[d.key]),
          project.hiddenNames,
        ).slice(0, 1000),
      }));

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch('/api/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          projectTitle: applyHiddenNamesPlainText(
            project.projectTitle,
            project.hiddenNames,
          ).slice(0, 300),
          roleAtTime: applyHiddenNamesPlainText(
            project.roleAtTime,
            project.hiddenNames,
          ).slice(0, 300),
          currentElementKey: def.key,
          currentElementLabel: def.label.slice(0, 300),
          questionAsked: getLatestQuestionAsked(def.key).slice(0, 300),
          userAnswer: applyHiddenNamesPlainText(
            isEstimateFlagged && !skippedOrNotSure
              ? `${latestUserText} (marked as rough)`
              : latestUserText,
            project.hiddenNames,
          ).slice(0, 2000),
          combinedAnswer: applyHiddenNamesPlainText(
            combinedText,
            project.hiddenNames,
          ).slice(0, 2000),
          previousStatus: normalizeStatus(prevEl.status),
          followUpCount: prevEl.followUpCount,
          maxFollowUps: getFollowUpLimit(def.key),
          earlierAnswers,
        }),
      });

      if (!response.ok) {
        if (response.status === 504) {
          throw new Error('TIMEOUT');
        }
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        status?: 'covered' | 'rough' | 'estimate' | 'missing';
        detail_recovered?: boolean;
        follow_up?: string | null;
        move_on?: boolean;
      };

      if (
        (data.status !== 'covered' &&
          data.status !== 'rough' &&
          data.status !== 'estimate' &&
          data.status !== 'missing') ||
        typeof data.move_on !== 'boolean'
      ) {
        throw new Error('Malformed interview response');
      }

      const normalizedApiStatus = normalizeStatus(data.status);
      const resolvedStatus =
        isEstimateFlagged && normalizedApiStatus === 'covered'
          ? 'rough'
          : normalizedApiStatus;

      const didRecover =
        Boolean(data.detail_recovered) ||
        (normalizeStatus(prevEl.status) === 'missing' &&
          (resolvedStatus === 'covered' || resolvedStatus === 'rough'));

      if (didRecover) {
        setRecoveredNotice({ key: def.key, label: def.shortLabel });
      }

      const followUpText =
        typeof data.follow_up === 'string' && data.follow_up.trim()
          ? data.follow_up.trim()
          : null;

      const canAskFollowUp = prevEl.followUpCount < getFollowUpLimit(def.key);
      const shouldAskFollowUp =
        !data.move_on && Boolean(followUpText) && canAskFollowUp;

      const newMessages: ChatMessage[] = [];
      let nextIndex = activeIndex;
      let nextFollowUpCount = prevEl.followUpCount;
      let nextFollowUpPrompt: string | null = null;

      if (shouldAskFollowUp && followUpText) {
        nextFollowUpCount += 1;
        nextFollowUpPrompt = followUpText;
        newMessages.push({
          id: makeId('msg'),
          sender: 'interviewer',
          elementKey: def.key,
          text: followUpText,
          kind: 'followUp',
          timestamp: Date.now() + 1,
        });
      } else {
        nextIndex = findNextIndex(activeIndex);
        if (nextIndex < ELEMENT_DEFINITIONS.length) {
          const nextDef = ELEMENT_DEFINITIONS[nextIndex];
          const transitionPrefix = skippedOrNotSure
            ? NOT_SURE_ACK
            : followUpText && data.move_on
              ? followUpText
              : resolvedStatus === 'covered' || resolvedStatus === 'rough'
                ? "That's useful."
                : 'Got it.';
          newMessages.push({
            id: makeId('msg'),
            sender: 'interviewer',
            elementKey: nextDef.key,
            text: `${transitionPrefix} ${nextDef.question}`,
            kind: 'question',
            timestamp: Date.now() + 1,
          });
        } else if (skippedOrNotSure) {
          newMessages.push({
            id: makeId('msg'),
            sender: 'interviewer',
            elementKey: def.key,
            text: NOT_SURE_ACK,
            kind: 'ack',
            timestamp: Date.now() + 1,
          });
        } else if (followUpText) {
          newMessages.push({
            id: makeId('msg'),
            sender: 'interviewer',
            elementKey: def.key,
            text: followUpText,
            kind: 'ack',
            timestamp: Date.now() + 1,
          });
        }
      }

      const updatedElements = {
        ...project.elements,
        [def.key]: {
          ...project.elements[def.key],
          answerText: combinedText,
          answers: nextAnswers,
          status: resolvedStatus,
          followUpCount: nextFollowUpCount,
          isEstimateFlagged,
          skippedOrNotSure: skippedOrNotSure && !combinedText.trim(),
        },
      };

      if (!skippedOrNotSure) {
        trackEvent('question_answered', {
          element: def.key,
          status: resolvedStatus,
        });
      }
      if (shouldAskFollowUp && followUpText) {
        trackEvent('followup_asked', { element: def.key, source: 'ai' });
      }
      if (didRecover) {
        trackEvent('detail_recovered', { element: def.key });
      }
      if (nextIndex >= ELEMENT_DEFINITIONS.length) {
        trackEvent('record_completed', {
          story_strength: getStorySummaryStats(updatedElements).coveredOrEstimateCount,
          questions_asked: project.messages.filter((m) => m.sender === 'interviewer')
            .length,
        });
      }

      onUpdateProject((prev) => ({
        ...prev,
        currentElementIndex: nextIndex,
        activeFollowUpPrompt: nextFollowUpPrompt,
        bulletsSeeded: skippedOrNotSure ? prev.bulletsSeeded : false,
        elements: {
          ...prev.elements,
          [def.key]: {
            ...prev.elements[def.key],
            answerText: combinedText,
            answers: nextAnswers,
            status: resolvedStatus,
            followUpCount: nextFollowUpCount,
            isEstimateFlagged,
            skippedOrNotSure: skippedOrNotSure && !combinedText.trim(),
          },
        },
        messages: [...prev.messages, ...newMessages],
      }));
    } catch (err) {
      const reason =
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.message === 'TIMEOUT')
          ? 'timeout'
          : 'error';
      trackEvent('ai_fallback_used', { reason });
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  const submitAnswer = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isCompletedAll || isThinking || submittingRef.current) return;
    submittingRef.current = true;
    speech.cancel();

    const activeIndex = project.currentElementIndex;
    const def = ELEMENT_DEFINITIONS[activeIndex];
    const prevEl = project.elements[def.key];

    const maskedAnswer = applyHiddenNamesPlainText(trimmed, project.hiddenNames);
    const existingAnswers =
      Array.isArray(prevEl.answers) && prevEl.answers.length > 0
        ? prevEl.answers
        : prevEl.answerText.trim()
          ? [prevEl.answerText.trim()]
          : [];
    const nextAnswers = dedupeElementAnswers([...existingAnswers, maskedAnswer]);
    const combinedText = mergeElementAnswers(nextAnswers);

    const tappedRoughChip = pendingRoughElement === def.key;
    const isEstimateFlagged =
      prevEl.isEstimateFlagged ||
      tappedRoughChip ||
      (def.key === 'result' && hasEstimateWording(maskedAnswer));

    setPendingRoughElement(null);

    const userMessage: ChatMessage = {
      id: makeId('msg'),
      sender: 'user',
      elementKey: def.key,
      text: maskedAnswer,
      kind: 'answer',
      timestamp: Date.now(),
    };

    isNearBottomRef.current = true;
    setShowJumpToLatest(false);
    onUpdateProject((prev) => ({
      ...prev,
      messages: [...prev.messages, userMessage],
    }));
    setDraft('');
    setIsThinking(true);
    setScrollRequestId((n) => n + 1);

    try {
      await requestGeminiInterview({
        activeIndex,
        latestUserText: maskedAnswer,
        nextAnswers,
        combinedText,
        isEstimateFlagged,
        skippedOrNotSure: false,
      });
    } catch {
      applyRuleBasedOutcome(
        activeIndex,
        nextAnswers,
        combinedText,
        isEstimateFlagged,
      );
    } finally {
      submittingRef.current = false;
      setIsThinking(false);
    }
  };

  const handleQuickChip = async (chipKey: ChipKey) => {
    if (isCompletedAll || isThinking) return;
    const activeIndex = project.currentElementIndex;
    const def = ELEMENT_DEFINITIONS[activeIndex];
    const prevEl = project.elements[def.key];

    if (chipKey === 'rough') {
      // Does NOT send. Focuses input, prefills contextual prefix, marks next answer approximate.
      const prefix = def.key === 'result' ? 'About ' : 'Roughly, ';
      setPendingRoughElement(def.key);

      let nextDraft = prefix;
      const existing = draft.trimStart();
      if (existing.length > 0) {
        if (/^(?:about|roughly,?)\s+/i.test(existing)) {
          nextDraft = existing;
        } else {
          nextDraft = `${prefix}${existing}`;
        }
      }
      setDraft(nextDraft);

      window.setTimeout(() => {
        const el = inputRef.current;
        if (el) {
          el.focus();
          const len = nextDraft.length;
          el.setSelectionRange(len, len);
        }
      }, 20);
      return;
    }

    setPendingRoughElement(null);

    const existingAnswers =
      Array.isArray(prevEl.answers) && prevEl.answers.length > 0
        ? prevEl.answers
        : prevEl.answerText.trim()
          ? [prevEl.answerText.trim()]
          : [];
    const combinedExisting = mergeElementAnswers(existingAnswers);

    if (chipKey === 'not_sure') {
      trackEvent('question_skipped', { element: def.key });
      const chipMsg: ChatMessage = {
        id: makeId('msg'),
        sender: 'user',
        elementKey: def.key,
        text: 'Not sure',
        kind: 'chip',
        timestamp: Date.now(),
      };
      isNearBottomRef.current = true;
      setShowJumpToLatest(false);
      onUpdateProject((prev) => ({
        ...prev,
        messages: [...prev.messages, chipMsg],
      }));
      setIsThinking(true);
      setScrollRequestId((n) => n + 1);

      try {
        await requestGeminiInterview({
          activeIndex,
          latestUserText: "I'm not sure.",
          nextAnswers: existingAnswers,
          combinedText: combinedExisting,
          isEstimateFlagged: prevEl.isEstimateFlagged,
          skippedOrNotSure: true,
        });
        setIsThinking(false);
        return;
      } catch {
        setIsThinking(false);
        // Fall through to deterministic "Not sure" fallback below
      }
    } else {
      trackEvent('question_skipped', { element: def.key });
    }

    // "Skip" (or fallback for "Not sure")
    const nextIndex = findNextIndex(activeIndex);
    const ackText =
      chipKey === 'not_sure' ? NOT_SURE_ACK : 'Skipped for now — no problem.';

    const nextMessages: ChatMessage[] = [];
    if (chipKey === 'skip') {
      nextMessages.push({
        id: makeId('msg'),
        sender: 'user',
        elementKey: def.key,
        text: 'Skip',
        kind: 'chip',
        timestamp: Date.now(),
      });
    }

    if (nextIndex < ELEMENT_DEFINITIONS.length) {
      const nextDef = ELEMENT_DEFINITIONS[nextIndex];
      nextMessages.push({
        id: makeId('msg'),
        sender: 'interviewer',
        elementKey: nextDef.key,
        text: `${ackText} ${nextDef.question}`,
        kind: 'question',
        timestamp: Date.now() + 1,
      });
    } else {
      nextMessages.push({
        id: makeId('msg'),
        sender: 'interviewer',
        elementKey: def.key,
        text: ackText,
        kind: 'ack',
        timestamp: Date.now() + 1,
      });
    }

    const updatedStatus = evaluateElementStatus(
      def.key,
      combinedExisting,
      prevEl.isEstimateFlagged,
      true,
    );

    const updatedElements = {
      ...project.elements,
      [def.key]: {
        ...project.elements[def.key],
        status: updatedStatus,
        skippedOrNotSure: true,
      },
    };

    if (nextIndex >= ELEMENT_DEFINITIONS.length) {
      trackEvent('record_completed', {
        story_strength: getStorySummaryStats(updatedElements).coveredOrEstimateCount,
        questions_asked: project.messages.filter((m) => m.sender === 'interviewer')
          .length,
      });
    }

    isNearBottomRef.current = true;
    setShowJumpToLatest(false);
    onUpdateProject((prev) => ({
      ...prev,
      currentElementIndex: nextIndex,
      activeFollowUpPrompt: null,
      elements: {
        ...prev.elements,
        [def.key]: {
          ...prev.elements[def.key],
          status: updatedStatus,
          skippedOrNotSure: true,
        },
      },
      messages: [...prev.messages, ...nextMessages],
    }));
    setScrollRequestId((n) => n + 1);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isThinking) {
        void submitAnswer(draft);
      }
    }
  };

  const progressPercent = Math.round(
    (stats.coveredOrEstimateCount / ELEMENT_DEFINITIONS.length) * 100,
  );

  const StoryStrengthBody = (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-medium text-[#2A1A24]">
          Story strength
        </h2>
        <span className="font-display text-2xl font-semibold text-[#2A1A24] tabular-nums">
          {stats.coveredOrEstimateCount} of 6
        </span>
      </div>

      {/* Progress Bar with Accent Gradient */}
      <div
        role="progressbar"
        aria-valuenow={stats.coveredOrEstimateCount}
        aria-valuemin={0}
        aria-valuemax={6}
        aria-label={`Story strength: ${stats.coveredOrEstimateCount} of 6 elements`}
        className="h-2 w-full overflow-hidden rounded-full bg-[#EADFE3]"
      >
        <div
          className="accent-gradient h-full rounded-full transition-[width] duration-300 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Checklist */}
      <ul className="space-y-1.5 pt-1">
        {ELEMENT_DEFINITIONS.map((def, idx) => {
          const el = project.elements[def.key];
          const isActive = !isCompletedAll && idx === project.currentElementIndex;
          const isJustRecovered = recoveredNotice?.key === def.key;

          return (
            <li key={def.key}>
              <button
                type="button"
                onClick={() => handleJumpToElement(idx)}
                className={`flex w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left text-sm transition-colors duration-150 cursor-pointer ${
                  isJustRecovered
                    ? 'animate-recover bg-white ring-1 ring-[#9C8A93]'
                    : isActive
                      ? 'bg-white ring-1 ring-[#9C8A93] font-medium text-[#2A1A24]'
                      : 'text-[#2A1A24] hover:bg-[#FBF7F4]'
                }`}
              >
                <span className="truncate">{def.label}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {isJustRecovered && (
                    <span className="text-[11px] font-medium text-[#5B2147]">
                      {recoveredNotice.label} recovered
                    </span>
                  )}
                  <StatusIndicator status={el.status} />
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {/* Finish Action */}
      <div className="border-t border-[#EADFE3] pt-4">
        <button
          type="button"
          disabled={!stats.canFinish}
          onClick={onFinishToReview}
          className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
            stats.canFinish
              ? 'bg-[#5B2147] text-white hover:bg-[#4A1A3A] cursor-pointer'
              : 'bg-[#EFE6EA] text-[#7A6A72] cursor-not-allowed'
          }`}
        >
          <span>I&apos;m done, show my bullets</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
        {!stats.canFinish && (
          <p className="mt-2 text-center text-xs text-[#6B5560]">
            Cover at least 2 elements to unlock your bullets.
          </p>
        )}
      </div>
    </div>
  );

  let lastInterviewerIndex = -1;
  for (let i = project.messages.length - 1; i >= 0; i -= 1) {
    if (project.messages[i].sender === 'interviewer') {
      lastInterviewerIndex = i;
      break;
    }
  }

  const activeChips = getChipConfig(currentDef.key);

  return (
    <div className="min-h-[calc(100vh-3.5rem)]">
      {/* Mobile Compact Sticky Story Strength Bar (<= 15% mobile viewport) */}
      <div
        ref={mobilePanelTargetRef}
        className="sticky top-14 z-20 border-b border-[#EADFE3] bg-[#FBF8F3]/90 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2">
          <button
            type="button"
            onClick={() => setMobilePanelOpen((o) => !o)}
            aria-expanded={mobilePanelOpen}
            className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#2A1A24]">
                  Story strength ·{' '}
                  <span className="tabular-nums">
                    {stats.coveredOrEstimateCount} of 6
                  </span>
                </span>
                {recoveredNotice && (
                  <span className="font-medium text-[#5B2147] truncate">
                    {recoveredNotice.label} recovered
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EADFE3]">
                <div
                  className="accent-gradient h-full rounded-full transition-[width] duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
            {mobilePanelOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#6B5560]" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#6B5560]" aria-hidden="true" />
            )}
          </button>

          {stats.canFinish && (
            <button
              type="button"
              onClick={onFinishToReview}
              className="rounded-full bg-[#5B2147] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#4A1A3A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Show bullets
            </button>
          )}
        </div>

        {mobilePanelOpen && (
          <div className="border-t border-[#EADFE3] bg-[#FBF8F3] px-4 py-4">
            {StoryStrengthBody}
          </div>
        )}
      </div>

      {/* Main Laptop-First Workspace */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Center: Calm Conversational Interview Column */}
          <section
            aria-label="Project interview"
            className="ph-no-capture mx-auto flex min-h-[calc(100vh-11rem)] w-full max-w-2xl flex-col"
          >
            {/* Project Context Header */}
            <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-[#EADFE3] pb-5">
              <div className="min-w-0">
                <h1 className="font-display text-xl font-medium text-[#2A1A24] truncate sm:text-2xl">
                  <MaskedText
                    text={project.projectTitle}
                    hiddenNames={project.hiddenNames}
                  />
                </h1>
                <p className="mt-0.5 text-xs text-[#6B5560]">
                  <MaskedText
                    text={project.roleAtTime}
                    hiddenNames={project.hiddenNames}
                  />
                  {project.hiddenNames.some((n) => n.original.trim()) && (
                    <>
                      {' · '}
                      <span>Name hiding active</span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={handleReplayTour}
                  className="rounded-[6px] px-1 py-1 text-xs font-medium text-[#5B2147] underline underline-offset-4 transition-colors hover:text-[#4A1A3A] focus-visible:outline-2 focus-visible:outline-[#5B2147] focus-visible:outline-offset-2 whitespace-nowrap cursor-pointer"
                >
                  How this works
                </button>
                <button
                  type="button"
                  onClick={onEditSetup}
                  className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#9C8A93] bg-white px-3.5 py-1.5 text-xs font-medium text-[#3D2C36] transition-colors hover:border-[#5B2147] hover:bg-[#F4ECEF] focus-visible:outline-2 focus-visible:outline-[#5B2147] focus-visible:outline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#3D2C36]" aria-hidden="true" />
                  <span>Project details</span>
                </button>
              </div>
            </div>

            {/* Chat Transcript — bottom padding reserves composer height + 24px */}
            <div
              ref={messageListRef}
              className="flex-1 space-y-8"
              style={{ paddingBottom: `${composerHeight + 24}px` }}
            >
              {project.messages.map((msg, idx) => {
                const isLastMessage = idx === project.messages.length - 1;
                const def = ELEMENT_MAP[msg.elementKey];

                if (msg.sender === 'interviewer') {
                  return (
                    <div
                      key={msg.id}
                      ref={
                        idx === lastInterviewerIndex ? questionTargetRef : undefined
                      }
                      className={`flex flex-col items-start ${
                        idx === lastInterviewerIndex ? 'animate-message-fade' : ''
                      }`}
                    >
                      <div
                        className={`max-w-[94%] sm:max-w-[88%] ${
                          isLastMessage && !isCompletedAll ? 'cursor-text' : ''
                        }`}
                        // Tapping the current question puts the cursor in the answer box
                        onClick={
                          isLastMessage && !isCompletedAll
                            ? () => inputRef.current?.focus()
                            : undefined
                        }
                      >
                        <p className="mb-2 text-xs font-medium tracking-wide text-[#6B5560]">
                          {def.label}
                        </p>
                        <p
                          className={`font-display text-[22px] leading-[1.45] ${
                            isLastMessage
                              ? 'text-[#2A1A24]'
                              : 'text-[#2A1A24]/80'
                          }`}
                        >
                          {msg.text}
                        </p>
                      </div>

                      {/* Quick-reply chips under the active question */}
                      {isLastMessage && !isCompletedAll && !isThinking && (
                        <div
                          className="mt-4 flex flex-wrap items-center gap-2.5"
                          role="group"
                          aria-label="Quick replies"
                        >
                          {activeChips.map((chip) => {
                            const showTooltip =
                              hoveredChip === chip.key ||
                              focusedChip === chip.key;

                            return (
                              <div key={chip.key} className="relative">
                                <button
                                  type="button"
                                  aria-describedby={chip.id}
                                  onClick={() => void handleQuickChip(chip.key)}
                                  onMouseEnter={() => setHoveredChip(chip.key)}
                                  onMouseLeave={() =>
                                    setHoveredChip((prev) =>
                                      prev === chip.key ? null : prev,
                                    )
                                  }
                                  onFocus={() => setFocusedChip(chip.key)}
                                  onBlur={() =>
                                    setFocusedChip((prev) =>
                                      prev === chip.key ? null : prev,
                                    )
                                  }
                                  className="inline-flex h-[40px] items-center justify-center rounded-full border-[1.5px] border-[#9C8A93] bg-[#FFFFFF] px-4 text-[15px] font-medium text-[#3D2C36] transition-colors duration-150 hover:border-[#5B2147] hover:bg-[#F4ECEF] focus-visible:outline-2 focus-visible:outline-[#5B2147] focus-visible:outline-offset-2 motion-reduce:transition-none whitespace-nowrap cursor-pointer"
                                >
                                  {chip.label}
                                </button>
                                <span
                                  id={chip.id}
                                  role="tooltip"
                                  className={
                                    showTooltip
                                      ? `pointer-events-none absolute top-full z-30 mt-2 w-max max-w-[240px] rounded-[8px] bg-[#2A1A24] px-3 py-1.5 text-xs font-normal leading-snug text-[#FBF7F4] shadow-[0_6px_18px_rgba(42,26,36,0.18)] ${
                                          chip.key === 'skip'
                                            ? 'right-0 sm:left-0 sm:right-auto'
                                            : 'left-0'
                                        }`
                                      : 'sr-only'
                                  }
                                >
                                  {chip.hint}
                                </span>
                              </div>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => inputRef.current?.focus()}
                            className="px-1 text-sm text-[#6B5560] underline decoration-[#D9C3D0] underline-offset-4 transition-colors hover:text-[#2A1A24] hover:decoration-[#8E3870] cursor-pointer"
                          >
                            or just type your answer
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }

                // User message on the right
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div
                      className={`max-w-[88%] rounded-[20px] px-4.5 py-3.5 text-[15px] leading-relaxed sm:max-w-[80%] ${
                        msg.kind === 'chip'
                          ? 'border border-[#EADFE3] bg-[#FBF8F3] text-xs font-medium text-[#6B5560]'
                          : 'bg-[#E6D9C6]/55 text-[#2A1A24]'
                      }`}
                    >
                      {msg.kind === 'chip' ? (
                        <span>{msg.text}</span>
                      ) : (
                        <MaskedText
                          text={msg.text}
                          hiddenNames={project.hiddenNames}
                        />
                      )}
                    </div>
                  </div>
                );
              })}

              {/* AI Thinking Placeholder — matches interviewer message position & typography */}
              {isThinking && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex flex-col items-start animate-message-fade"
                >
                  <span className="sr-only">Worklore is thinking</span>
                  <div
                    aria-hidden="true"
                    className="max-w-[94%] sm:max-w-[88%]"
                  >
                    <p className="mb-2 text-xs font-medium tracking-wide text-[#6B5560]">
                      {currentDef.label}
                    </p>
                    <p className="min-h-[1.45em] font-display text-[22px] leading-[1.45] text-[#8A7480]">
                      <span>
                        {thinkingSlow ? 'Taking a moment' : 'Thinking'}
                      </span>
                      <span className="motion-reduce:hidden">
                        <span className="animate-thinking-dot-1">.</span>
                        <span className="animate-thinking-dot-2">.</span>
                        <span className="animate-thinking-dot-3">.</span>
                      </span>
                      <span className="hidden motion-reduce:inline">…</span>
                      <span className="animate-cursor-blink ml-[2px] inline-block h-[1em] w-[2px] align-[-0.14em] bg-[#5B2147]" />
                    </p>
                  </div>
                </div>
              )}

              {/* End-of-questions calm wrap-up card */}
              {isCompletedAll && !isThinking && (
                <div className="flex flex-col items-start pt-2">
                  <div className="max-w-[92%] rounded-[16px] border border-[#EADFE3] bg-[#FBF8F3] px-5 py-5 text-sm leading-relaxed text-[#2A1A24] sm:max-w-[86%]">
                    <p className="font-display text-[20px] leading-relaxed text-[#2A1A24]">
                      {stats.canFinish
                        ? `We went through all 6 questions and covered ${stats.coveredOrEstimateCount} of 6 parts of your story. You can review your answers and build your 3 bullets now, or click any element in Story strength to add more.`
                        : 'We reached the end of the 6 questions. Click any element in Story strength to add a bit more detail so we have at least 2 parts to build your bullets.'}
                    </p>
                    {stats.canFinish && (
                      <button
                        type="button"
                        onClick={onFinishToReview}
                        className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#5B2147] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap cursor-pointer"
                      >
                        <span>I&apos;m done, show my bullets</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div
                ref={chatEndRef}
                aria-hidden="true"
                className="!mt-0 h-px w-full"
                style={{ scrollMarginBottom: `${composerHeight + 40}px` }}
              />
            </div>

            {/* Sticky Bottom Area: optional floating "Jump to latest ↓" pill + Answer Composer */}
            <div className="sticky bottom-4 z-10 mt-auto">
              {showJumpToLatest && (
                <div className="pointer-events-none absolute bottom-full left-0 right-0 mb-3 flex justify-center">
                  <button
                    type="button"
                    onClick={() => scrollToEnd(true)}
                    className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#9C8A93] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#3D2C36] shadow-[0_6px_18px_rgba(42,26,36,0.12)] transition-colors duration-150 hover:border-[#5B2147] hover:bg-[#F4ECEF] focus-visible:outline-2 focus-visible:outline-[#5B2147] focus-visible:outline-offset-2 whitespace-nowrap cursor-pointer"
                  >
                    Jump to latest ↓
                  </button>
                </div>
              )}

              {/* Bottom Answer Composer — Soft Rounded Bar (textarea stays usable while AI thinks) */}
              <div
                ref={composerTargetRef}
                className="rounded-[28px] border-[1.5px] border-[#9C8A93] bg-[#FBF8F3] px-4 py-2.5 shadow-[0_12px_32px_rgba(42,26,36,0.08)] transition-colors focus-within:border-[#5B2147]"
              >
                {!isCompletedAll ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!isThinking) {
                        void submitAnswer(draft);
                      }
                    }}
                    className="flex items-end gap-3"
                  >
                    <div className="flex-1">
                      <label htmlFor="interview-answer" className="sr-only">
                        Your answer for {currentDef.label}
                      </label>
                      <textarea
                        ref={inputRef}
                        id="interview-answer"
                        rows={2}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={currentDef.placeholder}
                        className="max-h-40 w-full resize-none overflow-y-auto border-0 bg-transparent px-2 py-2 text-[15px] leading-relaxed text-[#2A1A24] placeholder:text-[#7A6A72] placeholder:opacity-100 focus:outline-none focus-visible:outline-none"
                      />
                    </div>
                    {speech.isSupported && (
                      <button
                        type="button"
                        onClick={() => {
                          if (speech.isListening) {
                            speech.stop();
                          } else {
                            speech.start();
                            trackEvent('voice_input_started');
                          }
                        }}
                        disabled={isThinking}
                        aria-pressed={speech.isListening}
                        aria-label={
                          speech.isListening ? 'Stop speaking' : 'Speak your answer'
                        }
                        title={speech.isListening ? 'Stop' : 'Speak your answer'}
                        className={`mb-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                          speech.isListening
                            ? 'animate-pulse border-[#8E3870] bg-[#8E3870] text-white motion-reduce:animate-none'
                            : 'border-[#9C8A93] bg-white text-[#5B2147] hover:border-[#5B2147] hover:bg-[#F4ECEF]'
                        }`}
                      >
                        {speech.isListening ? (
                          <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        ) : (
                          <Mic className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={!draft.trim() || isThinking}
                      aria-label="Send answer"
                      className={`mb-1 inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-5 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                        draft.trim() && !isThinking
                          ? 'bg-[#5B2147] text-white hover:bg-[#4A1A3A] cursor-pointer'
                          : 'bg-[#EFE6EA] text-[#7A6A72] cursor-not-allowed'
                      }`}
                    >
                      <span>Send</span>
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-2 py-2 text-xs text-[#6B5560]">
                    <span>
                      Select any question in Story strength to add more detail.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleJumpToElement(0)}
                      className="font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
                    >
                      Revisit from Goal
                    </button>
                  </div>
                )}

                {!isCompletedAll && !project.messages.some((m) => m.sender === 'user') && (
                  <p className="px-2 pb-1 pt-1 text-xs leading-relaxed text-[#6B5560]">
                    The more detail you give, the better your bullets: who was
                    involved, what changed, any numbers you remember. You can add
                    more to any answer later.
                  </p>
                )}

                {!isCompletedAll && speech.isListening && (
                  <p
                    role="status"
                    aria-live="polite"
                    className="px-2 pb-1 text-[11px] font-medium text-[#8E3870]"
                  >
                    Listening… speak naturally, then tap stop or Send.
                  </p>
                )}

                {!isCompletedAll && !speech.isListening && speech.error && (
                  <p role="alert" className="px-2 pb-1 text-[11px] text-[#8A5A12]">
                    {speech.error}
                  </p>
                )}

                {!isCompletedAll &&
                  !isCurrentRoughMarked &&
                  !speech.isSupported && (
                    <p className="px-2 pb-1 text-[11px] text-[#6B5560]">
                      Prefer talking? Use your keyboard&apos;s microphone to dictate.
                    </p>
                  )}

                {!isCompletedAll && isCurrentRoughMarked && (
                  <p className="px-2 pb-1 text-[11px] text-[#8A5A12]">
                    Marked as rough — share your best guess in your own words.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Right: Sticky Frosted Story Strength Panel (Desktop) */}
          <aside
            ref={desktopPanelTargetRef}
            aria-label="Story strength"
            className="hidden rounded-[16px] border border-[#EADFE3] bg-[#FBF8F3]/90 p-5 backdrop-blur-md lg:sticky lg:top-20 lg:block"
          >
            {StoryStrengthBody}
          </aside>
        </div>
      </main>

      <InterviewTour
        open={tourOpen}
        step={tourStep}
        steps={tourSteps}
        getTargetElement={getTourTargetElement}
        onNext={handleTourNext}
        onSkip={handleTourSkip}
      />
    </div>
  );
}
