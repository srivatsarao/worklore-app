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
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import {
  ChatMessage,
  ElementKey,
  WorkloreProject,
} from '../types/worklore';
import {
  applyHiddenNamesPlainText,
  countWords,
  ELEMENT_DEFINITIONS,
  ELEMENT_MAP,
  ESTIMATE_FOLLOWUP_PROMPT,
  evaluateElementStatus,
  getStorySummaryStats,
  hasEstimateWording,
  hasResultMetricOrBeforeAfter,
  loadProject,
  makeId,
  MEMORY_NUDGE_PROMPT,
  persistInterviewScrollY,
  RESULT_ESTIMATE_PROMPT,
} from '../utils/workloreEngine';
import { InterviewTour, TourStep } from './InterviewTour';
import { MaskedText } from './MaskedText';
import { StatusIndicator } from './StatusIndicator';

const TOUR_SEEN_KEY = 'tour_seen';

const CHIP_META: Record<
  'Not sure' | 'Estimate' | 'Skip',
  { id: string; hint: string }
> = {
  'Not sure': {
    id: 'chip-hint-not-sure',
    hint: 'Move on. This part stays missing.',
  },
  Estimate: {
    id: 'chip-hint-estimate',
    hint: "Give a rough number, like 'about 20%'.",
  },
  Skip: {
    id: 'chip-hint-skip',
    hint: 'Come back to this later.',
  },
};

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
  const [isThinking, setIsThinking] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [recoveredNotice, setRecoveredNotice] = useState<{
    key: ElementKey;
    label: string;
  } | null>(null);

  const [hoveredChip, setHoveredChip] = useState<
    'Not sure' | 'Estimate' | 'Skip' | null
  >(null);
  const [focusedChip, setFocusedChip] = useState<
    'Not sure' | 'Estimate' | 'Skip' | null
  >(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState<TourStep>(1);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const questionTargetRef = useRef<HTMLDivElement | null>(null);
  const composerTargetRef = useRef<HTMLDivElement | null>(null);
  const desktopPanelTargetRef = useRef<HTMLElement | null>(null);
  const mobilePanelTargetRef = useRef<HTMLDivElement | null>(null);
  const tourAutoCheckedRef = useRef<boolean>(false);
  const previousMessageCountRef = useRef<number>(project.messages.length);
  const isRestoringScrollRef = useRef<boolean>(false);

  const currentDef =
    ELEMENT_DEFINITIONS[project.currentElementIndex] ?? ELEMENT_DEFINITIONS[0];
  const currentElement = project.elements[currentDef.key];
  const stats = getStorySummaryStats(project.elements);

  const isCompletedAll =
    project.currentElementIndex >= ELEMENT_DEFINITIONS.length;

  // Restore saved scroll position on mount (after page refresh or returning to interview)
  useEffect(() => {
    const savedScrollY = loadProject().interviewScrollY;
    if (typeof savedScrollY !== 'number' || savedScrollY < 0) {
      if (project.messages.length > 1) {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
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
      // Re-apply once more after layout settles so tall transcripts match exact offset
      raf2 = window.requestAnimationFrame(() => {
        window.scrollTo({
          top: savedScrollY,
          behavior: 'instant' as ScrollBehavior,
        });
        isRestoringScrollRef.current = false;
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      isRestoringScrollRef.current = false;
    };
  }, []);

  // Periodically auto-save scroll position (plus debounced scroll & unload flush)
  useEffect(() => {
    let debounceTimer: number | null = null;

    const saveCurrentScroll = () => {
      if (isRestoringScrollRef.current) return;
      persistInterviewScrollY(window.scrollY);
    };

    const handleScroll = () => {
      if (isRestoringScrollRef.current) return;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        saveCurrentScroll();
      }, 200);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        saveCurrentScroll();
      }
    };

    const intervalId = window.setInterval(saveCurrentScroll, 1000);
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('pagehide', saveCurrentScroll);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pagehide', saveCurrentScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Only scroll to bottom when new messages are appended during the active session
  useEffect(() => {
    if (project.messages.length > previousMessageCountRef.current) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    previousMessageCountRef.current = project.messages.length;
  }, [project.messages.length]);

  useEffect(() => {
    if (!recoveredNotice) return;
    const timer = window.setTimeout(() => {
      setRecoveredNotice(null);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [recoveredNotice]);

  // Auto-open the 3-step tour once on first visit after the first question appears
  useEffect(() => {
    if (tourAutoCheckedRef.current) return;
    const hasFirstQuestion = project.messages.some(
      (m) => m.sender === 'interviewer',
    );
    if (!hasFirstQuestion) return;
    tourAutoCheckedRef.current = true;

    try {
      if (window.localStorage.getItem(TOUR_SEEN_KEY)) {
        return;
      }
      window.localStorage.setItem(TOUR_SEEN_KEY, '1');
    } catch {
      // Continue if storage is restricted
    }

    setTourStep(1);
    setTourOpen(true);
    trackEvent('tour_started');
    trackEvent('tour_step_viewed', { step: 1 });
  }, [project.messages]);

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
    setTourStep(1);
    setTourOpen(true);
    trackEvent('tour_started');
    trackEvent('tour_step_viewed', { step: 1 });
  };

  const handleTourNext = () => {
    if (tourStep < 3) {
      const next = (tourStep + 1) as TourStep;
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
    // Advance sequentially first; if all visited, mark completed (index = 6)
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
      alreadyAsked && el.answerText.trim()
        ? `Let's add to ${def.label}. ${def.question}`
        : def.question;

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
    trimmed: string,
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

    const canFollowUp = prevEl.followUpCount < 2;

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
          nextStatus === 'covered' || nextStatus === 'estimate'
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
      prevEl.status === 'missing' &&
      (nextStatus === 'covered' || nextStatus === 'estimate');

    if (didRecover) {
      setRecoveredNotice({ key: def.key, label: def.shortLabel });
    }

    const updatedElements = {
      ...project.elements,
      [def.key]: {
        ...project.elements[def.key],
        answerText: combinedText,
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
      });
    }

    onUpdateProject((prev) => ({
      ...prev,
      currentElementIndex: nextIndex,
      activeFollowUpPrompt: nextFollowUpPrompt,
      elements: {
        ...prev.elements,
        [def.key]: {
          ...prev.elements[def.key],
          answerText: combinedText,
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
    combinedText: string;
    isEstimateFlagged: boolean;
    skippedOrNotSure: boolean;
  }) => {
    const {
      activeIndex,
      latestUserText,
      combinedText,
      isEstimateFlagged,
      skippedOrNotSure,
    } = params;
    const def = ELEMENT_DEFINITIONS[activeIndex];
    const prevEl = project.elements[def.key];

    const earlierAnswers = ELEMENT_DEFINITIONS.filter(
      (d) =>
        d.key !== def.key && project.elements[d.key].answerText.trim().length > 0,
    ).map((d) => ({
      key: d.key,
      label: d.label,
      status: project.elements[d.key].status,
      answer: applyHiddenNamesPlainText(
        project.elements[d.key].answerText,
        project.hiddenNames,
      ),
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
          ),
          roleAtTime: applyHiddenNamesPlainText(
            project.roleAtTime,
            project.hiddenNames,
          ),
          currentElementKey: def.key,
          currentElementLabel: def.label,
          questionAsked: getLatestQuestionAsked(def.key),
          userAnswer: applyHiddenNamesPlainText(
            isEstimateFlagged && !skippedOrNotSure
              ? `${latestUserText} (marked as rough estimate)`
              : latestUserText,
            project.hiddenNames,
          ),
          combinedAnswer: applyHiddenNamesPlainText(
            combinedText,
            project.hiddenNames,
          ),
          previousStatus: prevEl.status,
          followUpCount: prevEl.followUpCount,
          earlierAnswers,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        status?: 'covered' | 'estimate' | 'missing';
        detail_recovered?: boolean;
        follow_up?: string | null;
        move_on?: boolean;
      };

      if (
        (data.status !== 'covered' &&
          data.status !== 'estimate' &&
          data.status !== 'missing') ||
        typeof data.move_on !== 'boolean'
      ) {
        throw new Error('Malformed interview response');
      }

      const resolvedStatus =
        isEstimateFlagged && data.status === 'covered' ? 'estimate' : data.status;

      const didRecover =
        Boolean(data.detail_recovered) ||
        (prevEl.status === 'missing' &&
          (resolvedStatus === 'covered' || resolvedStatus === 'estimate'));

      if (didRecover) {
        setRecoveredNotice({ key: def.key, label: def.shortLabel });
      }

      const followUpText =
        typeof data.follow_up === 'string' && data.follow_up.trim()
          ? data.follow_up.trim()
          : null;

      const canAskFollowUp = prevEl.followUpCount < 2;
      const shouldAskFollowUp = !data.move_on && Boolean(followUpText) && canAskFollowUp;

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
          const transitionPrefix =
            followUpText && data.move_on
              ? followUpText
              : resolvedStatus === 'covered' || resolvedStatus === 'estimate'
                ? "That's useful."
                : skippedOrNotSure
                  ? "That's completely fine — we'll leave this open for now."
                  : 'Got it.';
          newMessages.push({
            id: makeId('msg'),
            sender: 'interviewer',
            elementKey: nextDef.key,
            text: `${transitionPrefix} ${nextDef.question}`,
            kind: 'question',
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
        });
      }

      onUpdateProject((prev) => ({
        ...prev,
        currentElementIndex: nextIndex,
        activeFollowUpPrompt: nextFollowUpPrompt,
        elements: {
          ...prev.elements,
          [def.key]: {
            ...prev.elements[def.key],
            answerText: combinedText,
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
        (err instanceof DOMException && err.name === 'AbortError')
          ? 'timeout'
          : 'error';
      trackEvent('ai_fallback_used', { reason });
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  const submitAnswer = async (rawText: string, forceEstimate = false) => {
    const trimmed = rawText.trim();
    if (!trimmed || isCompletedAll || isThinking) return;

    const activeIndex = project.currentElementIndex;
    const def = ELEMENT_DEFINITIONS[activeIndex];
    const prevEl = project.elements[def.key];

    const combinedText = prevEl.answerText.trim()
      ? `${prevEl.answerText.trim()} ${trimmed}`
      : trimmed;

    const isEstimateFlagged =
      prevEl.isEstimateFlagged || forceEstimate || hasEstimateWording(trimmed);

    const userMessage: ChatMessage = {
      id: makeId('msg'),
      sender: 'user',
      elementKey: def.key,
      text: trimmed,
      kind: 'answer',
      timestamp: Date.now(),
    };

    onUpdateProject((prev) => ({
      ...prev,
      messages: [...prev.messages, userMessage],
    }));
    setDraft('');
    setIsThinking(true);

    try {
      await requestGeminiInterview({
        activeIndex,
        latestUserText: trimmed,
        combinedText,
        isEstimateFlagged,
        skippedOrNotSure: false,
      });
    } catch {
      applyRuleBasedOutcome(activeIndex, trimmed, combinedText, isEstimateFlagged);
    } finally {
      setIsThinking(false);
    }
  };

  const handleQuickChip = async (chip: 'Not sure' | 'Estimate' | 'Skip') => {
    if (isCompletedAll || isThinking) return;
    const activeIndex = project.currentElementIndex;
    const def = ELEMENT_DEFINITIONS[activeIndex];
    const prevEl = project.elements[def.key];

    if (chip === 'Estimate') {
      if (draft.trim().length > 0) {
        void submitAnswer(draft, true);
        return;
      }

      onUpdateProject((prev) => ({
        ...prev,
        activeFollowUpPrompt: ESTIMATE_FOLLOWUP_PROMPT,
        elements: {
          ...prev.elements,
          [def.key]: {
            ...prev.elements[def.key],
            isEstimateFlagged: true,
          },
        },
        messages: [
          ...prev.messages,
          {
            id: makeId('msg'),
            sender: 'user',
            elementKey: def.key,
            text: 'Estimate',
            kind: 'chip',
            timestamp: Date.now(),
          },
          {
            id: makeId('msg'),
            sender: 'interviewer',
            elementKey: def.key,
            text: ESTIMATE_FOLLOWUP_PROMPT,
            kind: 'followUp',
            timestamp: Date.now() + 1,
          },
        ],
      }));
      window.setTimeout(() => inputRef.current?.focus(), 60);
      return;
    }

    if (chip === 'Not sure') {
      trackEvent('question_skipped', { element: def.key });
      const chipMsg: ChatMessage = {
        id: makeId('msg'),
        sender: 'user',
        elementKey: def.key,
        text: 'Not sure',
        kind: 'chip',
        timestamp: Date.now(),
      };
      onUpdateProject((prev) => ({
        ...prev,
        messages: [...prev.messages, chipMsg],
      }));
      setIsThinking(true);

      try {
        await requestGeminiInterview({
          activeIndex,
          latestUserText: "I'm not sure.",
          combinedText: prevEl.answerText,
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
      chip === 'Not sure'
        ? "That's completely fine — we'll leave this open for now."
        : 'Skipped for now — no problem.';

    const nextMessages: ChatMessage[] = [];
    if (chip === 'Skip') {
      nextMessages.push({
        id: makeId('msg'),
        sender: 'user',
        elementKey: def.key,
        text: chip,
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
      prevEl.answerText,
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
      });
    }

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
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitAnswer(draft);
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
          <span>I'm done, show my bullets</span>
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
                  {project.projectTitle}
                </h1>
                <p className="mt-0.5 text-xs text-[#6B5560]">
                  {project.roleAtTime}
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

            {/* Chat Transcript */}
            <div className="flex-1 space-y-8 pb-10">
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
                      className="flex flex-col items-start"
                    >
                      <div className="max-w-[94%] sm:max-w-[88%]">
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
                      {isLastMessage && !isCompletedAll && (
                        <div
                          className="mt-4 flex flex-wrap items-center gap-2.5"
                          role="group"
                          aria-label="Quick replies"
                        >
                          {(['Not sure', 'Estimate', 'Skip'] as const).map(
                            (chip) => {
                              const meta = CHIP_META[chip];
                              const showTooltip =
                                hoveredChip === chip || focusedChip === chip;

                              return (
                                <div key={chip} className="relative">
                                  <button
                                    type="button"
                                    aria-describedby={meta.id}
                                    onClick={() => handleQuickChip(chip)}
                                    onMouseEnter={() => setHoveredChip(chip)}
                                    onMouseLeave={() =>
                                      setHoveredChip((prev) =>
                                        prev === chip ? null : prev,
                                      )
                                    }
                                    onFocus={() => setFocusedChip(chip)}
                                    onBlur={() =>
                                      setFocusedChip((prev) =>
                                        prev === chip ? null : prev,
                                      )
                                    }
                                    className="inline-flex h-[40px] items-center justify-center rounded-full border-[1.5px] border-[#9C8A93] bg-[#FFFFFF] px-4 text-[15px] font-medium text-[#3D2C36] transition-colors duration-150 hover:border-[#5B2147] hover:bg-[#F4ECEF] focus-visible:outline-2 focus-visible:outline-[#5B2147] focus-visible:outline-offset-2 motion-reduce:transition-none whitespace-nowrap cursor-pointer"
                                  >
                                    {chip}
                                  </button>
                                  <span
                                    id={meta.id}
                                    role="tooltip"
                                    className={
                                      showTooltip
                                        ? `pointer-events-none absolute top-full z-30 mt-2 w-max max-w-[240px] rounded-[8px] bg-[#2A1A24] px-3 py-1.5 text-xs font-normal leading-snug text-[#FBF7F4] shadow-[0_6px_18px_rgba(42,26,36,0.18)] ${
                                            chip === 'Skip'
                                              ? 'right-0 sm:left-0 sm:right-auto'
                                              : 'left-0'
                                          }`
                                        : 'sr-only'
                                    }
                                  >
                                    {meta.hint}
                                  </span>
                                </div>
                              );
                            },
                          )}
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

              {/* Calm interviewer thinking state while waiting up to 8s for Gemini */}
              {isThinking && (
                <div className="flex flex-col items-start" aria-live="polite">
                  <p className="font-display text-[19px] text-[#6B5560]">
                    Thinking through your answer…
                  </p>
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
                        <span>I'm done, show my bullets</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Bottom Answer Composer — Soft Rounded Bar */}
            <div
              ref={composerTargetRef}
              className="sticky bottom-4 mt-auto rounded-[28px] border-[1.5px] border-[#9C8A93] bg-[#FBF8F3] px-4 py-2.5 shadow-[0_12px_32px_rgba(42,26,36,0.08)] transition-colors focus-within:border-[#5B2147]"
            >
              {!isCompletedAll ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitAnswer(draft);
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
                      disabled={isThinking}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={currentDef.placeholder}
                      className="w-full resize-none border-0 bg-transparent px-2 py-2 text-[15px] leading-relaxed text-[#2A1A24] placeholder:text-[#7A6A72] placeholder:opacity-100 focus:outline-none focus-visible:outline-none disabled:opacity-60"
                    />
                  </div>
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

              {!isCompletedAll && currentElement.isEstimateFlagged && (
                <p className="px-2 pb-1 text-[11px] text-[#8A5A12]">
                  Marked as estimate — share your rough best guess in your own words.
                </p>
              )}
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
        getTargetElement={getTourTargetElement}
        onNext={handleTourNext}
        onSkip={handleTourSkip}
      />
    </div>
  );
}
