import { useEffect, useId, useRef, useState, KeyboardEvent } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { HiddenNameRule, ElementStatus } from '../types/worklore';
import { MaskedText } from './MaskedText';
import { StatusIndicator } from './StatusIndicator';

interface FeatureItem {
  id: string;
  heading: string;
  oneLiner: string;
  windowTitle: string;
}

const FEATURES: FeatureItem[] = [
  {
    id: 'guided-interview',
    heading: 'A guided interview',
    oneLiner: 'Friendly questions, one at a time. No blank page.',
    windowTitle: 'Interview · Onboarding workflow redesign',
  },
  {
    id: 'story-strength',
    heading: 'Story strength',
    oneLiner:
      'See which parts of your story are covered, estimated or missing.',
    windowTitle: 'Story strength · 4 of 6 recovered',
  },
  {
    id: 'names-private',
    heading: 'Names stay private',
    oneLiner: 'Client and company names become industries automatically.',
    windowTitle: 'Privacy masking · Automatic',
  },
  {
    id: 'bullets-your-words',
    heading: 'Bullets in your words',
    oneLiner:
      'Three resume bullets built only from your answers. Nothing invented.',
    windowTitle: 'Review · 3 resume bullets',
  },
];

const DEMO_HIDDEN_NAMES: HiddenNameRule[] = [
  { id: 'feat-pfizer', original: 'Pfizer', replacement: 'a pharma company' },
];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function GuidedInterviewVisual() {
  return (
    <div className="space-y-5">
      <div className="space-y-4">
        <div className="max-w-[92%] rounded-[14px] border border-[#EADFE3] bg-white px-5 py-4">
          <p className="mb-1.5 text-[11px] font-medium text-[#6B5560]">
            Result
          </p>
          <p className="font-display text-[19px] leading-snug text-[#2A1A24] sm:text-[21px]">
            What changed after it went live? Even a rough before-and-after
            works.
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Sample quick replies"
        >
          <span className="rounded-full border border-[#EADFE3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6B5560]">
            Not sure
          </span>
          <span className="rounded-full border border-[#EADFE3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#B7791F]">
            Estimate
          </span>
          <span className="rounded-full border border-[#EADFE3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6B5560]">
            Skip
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-full border border-[#EADFE3] bg-white px-4 py-2.5 shadow-[0_6px_20px_rgba(42,26,36,0.04)]">
        <span className="truncate text-xs text-[#6B5560]">
          Weekly handoff checks dropped from about 4 hours to 25 minutes…
        </span>
        <span className="rounded-full bg-[#5B2147] px-3.5 py-1.5 text-xs font-medium text-white shrink-0">
          Send
        </span>
      </div>
    </div>
  );
}

function StoryStrengthVisual() {
  const rows: { label: string; status: ElementStatus }[] = [
    { label: 'Goal', status: 'covered' },
    { label: 'Problem', status: 'covered' },
    { label: 'Your role', status: 'covered' },
    { label: 'Decisions and why', status: 'missing' },
    { label: 'What you did', status: 'covered' },
    { label: 'Result', status: 'estimate' },
  ];

  return (
    <div className="rounded-[14px] border border-[#EADFE3] bg-white p-5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-lg font-medium text-[#2A1A24]">
          Story strength
        </span>
        <span className="font-display text-xl font-semibold text-[#2A1A24] tabular-nums">
          4 of 6
        </span>
      </div>

      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EADFE3]">
        <div className="accent-gradient h-full w-2/3 rounded-full" />
      </div>

      <ul className="mt-4 divide-y divide-[#EADFE3]/60">
        {rows.map((row) => (
          <li
            key={row.label}
            className="flex items-center justify-between gap-3 py-2.5 text-sm"
          >
            <span className="text-[#2A1A24]">{row.label}</span>
            <StatusIndicator status={row.status} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function NamesPrivateVisual({
  isActive,
  prefersReducedMotion,
}: {
  isActive: boolean;
  prefersReducedMotion: boolean;
}) {
  const [masked, setMasked] = useState(true);

  useEffect(() => {
    if (prefersReducedMotion || !isActive) {
      setMasked(true);
      return;
    }

    setMasked(false);
    const interval = window.setInterval(() => {
      setMasked((prev) => !prev);
    }, 2200);

    return () => window.clearInterval(interval);
  }, [isActive, prefersReducedMotion]);

  const sampleSentence =
    'For Pfizer, weekly handoff checks across three regional teams dropped from ~4 hours to 25 minutes.';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#EADFE3] bg-white px-4 py-2.5 text-xs text-[#6B5560]">
        <span>Name hiding rule</span>
        <span className="font-medium text-[#2A1A24]">
          Pfizer → a pharma company
        </span>
      </div>

      <div className="rounded-[14px] border border-[#EADFE3] bg-white p-5">
        <p className="mb-2 text-[11px] font-medium text-[#6B5560]">
          {masked ? 'Stored & exported wording' : 'What you typed'}
        </p>
        <p className="min-h-[64px] text-base leading-relaxed text-[#2A1A24] transition-opacity duration-300">
          {masked ? (
            <MaskedText
              text={sampleSentence}
              hiddenNames={DEMO_HIDDEN_NAMES}
            />
          ) : (
            <>
              For{' '}
              <span className="rounded-[6px] border border-[#EADFE3] bg-[#F7F2EA] px-1.5 py-0.5 font-medium text-[#5B2147]">
                Pfizer
              </span>
              , weekly handoff checks across three regional teams dropped from
              ~4 hours to 25 minutes.
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function BulletsInYourWordsVisual() {
  const bullets = [
    {
      text: 'Redesigned weekly onboarding handoffs for a pharma company, cutting review time from ~4 hours to 25 minutes.',
      source: 'From your answers · Result (estimate)',
    },
    {
      text: 'Mapped 14 recurring validation bottlenecks across engineering and operations to eliminate manual rework.',
      source: 'From your answers · Problem & What you did',
    },
    {
      text: 'Removed two manual sign-off stages in favor of automated pre-flight checks before launch.',
      source: 'From your answers · Decisions and why',
    },
  ];

  return (
    <div className="space-y-3">
      {bullets.map((bullet, i) => (
        <div
          key={i}
          className="rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3.5"
        >
          <p className="text-sm leading-relaxed text-[#2A1A24]">
            • {bullet.text}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-[#5B2147] underline decoration-[#EADFE3] underline-offset-4">
            {bullet.source}
          </p>
        </div>
      ))}
    </div>
  );
}

function renderFeatureVisual(
  featureId: string,
  isActive: boolean,
  prefersReducedMotion: boolean,
) {
  switch (featureId) {
    case 'guided-interview':
      return <GuidedInterviewVisual />;
    case 'story-strength':
      return <StoryStrengthVisual />;
    case 'names-private':
      return (
        <NamesPrivateVisual
          isActive={isActive}
          prefersReducedMotion={prefersReducedMotion}
        />
      );
    case 'bullets-your-words':
      return <BulletsInYourWordsVisual />;
    default:
      return <GuidedInterviewVisual />;
  }
}

export function WhatWorkloreDoes() {
  const baseId = useId();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [activeIndex, setActiveIndex] = useState(0);
  const [restartToken, setRestartToken] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [mobileOpenIndex, setMobileOpenIndex] = useState<number | null>(0);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isPaused = isHovered || isFocused || prefersReducedMotion;

  const activeFeature = FEATURES[activeIndex];

  const selectTab = (index: number, moveFocus = false) => {
    setActiveIndex(index);
    setRestartToken((t) => t + 1);
    if (moveFocus) {
      tabRefs.current[index]?.focus();
    }
  };

  const handleTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectTab((index + 1) % FEATURES.length, true);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectTab((index - 1 + FEATURES.length) % FEATURES.length, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectTab(0, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      selectTab(FEATURES.length - 1, true);
    }
  };

  return (
    <section
      aria-labelledby={`${baseId}-heading`}
      className="border-t border-[#EADFE3] py-14 sm:py-20"
    >
      <h2
        id={`${baseId}-heading`}
        className="font-display text-2xl font-medium text-[#2A1A24] sm:text-3xl"
      >
        What Worklore does
      </h2>

      {/* Desktop Two-Column Interactive Feature Showcase */}
      <div
        className="mt-10 hidden md:grid md:grid-cols-12 md:items-start md:gap-10"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsFocused(false);
          }
        }}
      >
        {/* Left: Vertical Tablist */}
        <div
          role="tablist"
          aria-label="What Worklore does"
          aria-orientation="vertical"
          className="md:col-span-5 divide-y divide-[#EADFE3]"
        >
          {FEATURES.map((feature, idx) => {
            const isActive = idx === activeIndex;
            const tabId = `${baseId}-tab-${feature.id}`;
            const panelId = `${baseId}-panel-${feature.id}`;

            return (
              <button
                key={feature.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                id={tabId}
                aria-selected={isActive}
                aria-controls={panelId}
                tabIndex={isActive ? 0 : -1}
                onClick={() => selectTab(idx)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className="group block w-full py-5 text-left transition-colors duration-150 cursor-pointer focus-visible:rounded-[8px]"
              >
                <span
                  className={`block font-display text-xl font-medium transition-colors duration-200 ${
                    isActive
                      ? 'text-[#2A1A24]'
                      : 'text-[#6B5560] group-hover:text-[#2A1A24]'
                  }`}
                >
                  {feature.heading}
                </span>

                {isActive && (
                  <div className="mt-2.5 space-y-3.5">
                    <p className="text-sm leading-relaxed text-[#6B5560]">
                      {feature.oneLiner}
                    </p>

                    {/* 2px progress bar under active feature */}
                    <div
                      aria-hidden="true"
                      className="h-[2px] w-full overflow-hidden rounded-full bg-[#EADFE3]"
                    >
                      {prefersReducedMotion ? (
                        <div className="h-full w-full bg-[#5B2147]" />
                      ) : (
                        <div
                          key={`${activeIndex}-${restartToken}`}
                          onAnimationEnd={() => {
                            setActiveIndex((prev) => (prev + 1) % FEATURES.length);
                            setRestartToken((t) => t + 1);
                          }}
                          className="animate-feature-progress h-full w-full bg-[#5B2147]"
                          style={{
                            animationPlayState: isPaused ? 'paused' : 'running',
                          }}
                        />
                      )}
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Right: Large Paper Visual Panel with macOS window dots */}
        <div className="md:col-span-7">
          <div
            role="tabpanel"
            id={`${baseId}-panel-${activeFeature.id}`}
            aria-labelledby={`${baseId}-tab-${activeFeature.id}`}
            className="overflow-hidden rounded-[16px] border border-[#EADFE3] bg-[#FBF8F3] shadow-[0_20px_50px_rgba(42,26,36,0.08)]"
          >
            {/* Window Top Bar */}
            <div className="flex items-center gap-3 border-b border-[#EADFE3] px-5 py-3.5">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D8C9CE]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#E6D9C6]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#C4B2B8]" />
              </div>
              <span className="border-l border-[#EADFE3] pl-3 text-xs font-medium text-[#6B5560]">
                {activeFeature.windowTitle}
              </span>
            </div>

            {/* 300ms Crossfading Panel Body */}
            <div className="min-h-[340px] p-6 sm:p-7 flex flex-col justify-center">
              <div key={activeFeature.id} className="animate-soft-fade">
                {renderFeatureVisual(
                  activeFeature.id,
                  true,
                  prefersReducedMotion,
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Stacked Accordion (< 768px, no auto-advance) */}
      <div className="mt-8 space-y-3 md:hidden">
        {FEATURES.map((feature, idx) => {
          const isOpen = mobileOpenIndex === idx;
          return (
            <div
              key={feature.id}
              className="overflow-hidden rounded-[16px] border border-[#EADFE3] bg-[#FBF8F3]"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setMobileOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer"
              >
                <div>
                  <span
                    className={`block font-display text-lg font-medium ${
                      isOpen ? 'text-[#2A1A24]' : 'text-[#6B5560]'
                    }`}
                  >
                    {feature.heading}
                  </span>
                  {isOpen && (
                    <span className="mt-1 block text-sm leading-relaxed text-[#6B5560]">
                      {feature.oneLiner}
                    </span>
                  )}
                </div>
                {isOpen ? (
                  <ChevronUp
                    className="h-4 w-4 shrink-0 text-[#6B5560]"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-[#6B5560]"
                    aria-hidden="true"
                  />
                )}
              </button>

              {isOpen && (
                <div className="border-t border-[#EADFE3] bg-[#FBF8F3] px-4 py-4">
                  {renderFeatureVisual(feature.id, true, prefersReducedMotion)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
