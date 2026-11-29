import { useEffect, useId, useRef, useState, KeyboardEvent } from 'react';
import { ChevronDown, ChevronUp, CircleDot } from 'lucide-react';
import { ElementStatus } from '../types/worklore';
import { BrowserWindow } from './BrowserWindow';
import { Arrow, Highlight, Strike } from './EditMarks';
import { SectionHeading } from './SectionHeading';
import { StatusIndicator } from './StatusIndicator';

interface FeatureItem {
  id: string;
  heading: string;
  body: string;
}

const FEATURES: FeatureItem[] = [
  {
    id: 'remember-more',
    heading: 'Remember more than you think',
    body: "You don't need old files to tell a good story. Answer one question at a time, and Worklore follows up on what you skipped: the decision, the number, the before and after.",
  },
  {
    id: 'story-strength',
    heading: 'See your story come together',
    body: "Don't guess whether you've said enough. Story strength shows what's covered, what's rough and what's missing, so you know exactly where to dig.",
  },
  {
    id: 'names-private',
    heading: 'Keep your clients to yourself',
    body: 'Name the bank, the brand, the client. Worklore swaps the names you list for their industry before anything is saved, so your story stays shareable.',
  },
  {
    id: 'bullets-sound-like-you',
    heading: 'Bullets that sound like you',
    body: "Don't settle for AI that inflates your work. Every bullet is built from your own answers, every number traces back to something you said, and estimates stay labelled.",
  },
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
    <div className="space-y-3.5">
      <div className="border-b border-[#EADFE3] pb-2.5">
        <p className="text-xs font-medium text-[#2A1A24]">
          Loan application status tracker
        </p>
        <p className="text-[11px] text-[#6B5560]">Software engineering intern</p>
      </div>

      <div className="rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3.5">
        <p className="mb-1 text-[11px] font-medium text-[#6B5560]">Result</p>
        <p className="font-display text-[17px] leading-snug text-[#2A1A24]">
          What changed after it went live? Even a rough before-and-after helps.
        </p>
      </div>

      <div className="ml-4 rounded-[12px] bg-[#F9E8F2] px-4 py-3 text-sm leading-relaxed text-[#2A1A24]">
        Built the status tracker for a retail bank and support calls went way
        down.
      </div>

      <div className="rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3.5">
        <p className="mb-1 text-[11px] font-medium text-[#8E3870]">
          Follow-up · Result
        </p>
        <p className="font-display text-[17px] leading-snug text-[#2A1A24]">
          Roughly how many fewer tickets a week did that save?
        </p>
      </div>

      <div
        className="flex items-center gap-2 pt-0.5"
        aria-label="Sample quick replies"
      >
        <span className="rounded-full border border-[#9C8A93] bg-white px-3.5 py-1.5 text-xs font-medium text-[#3D2C36] whitespace-nowrap">
          Not sure
        </span>
        <span className="rounded-full border border-[#9C8A93] bg-white px-3.5 py-1.5 text-xs font-medium text-[#3D2C36] whitespace-nowrap">
          Rough number
        </span>
        <span className="rounded-full border border-[#9C8A93] bg-white px-3.5 py-1.5 text-xs font-medium text-[#3D2C36] whitespace-nowrap">
          Skip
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
    { label: 'Result', status: 'rough' },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2 border-b border-[#EADFE3] pb-2.5">
        <div>
          <p className="text-xs font-medium text-[#2A1A24]">
            Loan application status tracker
          </p>
          <p className="text-[11px] text-[#6B5560]">Software engineering intern</p>
        </div>
        <span className="font-display text-lg font-semibold text-[#2A1A24] tabular-nums">
          4 of 6
        </span>
      </div>

      <div className="rounded-[12px] border border-[#EADFE3] bg-white p-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-base font-medium text-[#2A1A24]">
            Story strength
          </span>
          <span className="text-xs text-[#6B5560]">
            Missing: Decisions and why
          </span>
        </div>

        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EADFE3]">
          <div className="accent-gradient h-full w-2/3 rounded-full" />
        </div>

        <ul className="mt-3.5 divide-y divide-[#EADFE3]/60">
          {rows.map((row) => (
            <li
              key={row.label}
              className="flex items-center justify-between gap-3 py-2 text-sm whitespace-nowrap"
            >
              <span className="text-[#2A1A24] whitespace-nowrap">{row.label}</span>
              <StatusIndicator status={row.status} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function NamesPrivateVisual() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3 text-xs text-[#6B5560]">
        <span>Name hiding rule</span>
        <span className="font-medium text-[#2A1A24]">
          Pfizer → a pharma company
        </span>
      </div>

      {/* Extra top padding reserves clean empty space above line 1 for handwritten note */}
      <div className="rounded-[12px] border border-[#EADFE3] bg-white px-5 pb-5 pt-10">
        <p className="text-[15px] leading-relaxed text-[#2A1A24]">
          For{' '}
          <Strike
            text="Pfizer"
            replacement="a pharma company"
            align="left"
            replacementClassName="text-[20px]"
          />
          <span className="sr-only">a pharma company</span>, I shipped an internal
          tracker that cut weekly status follow-ups across regional teams.
        </p>
      </div>
    </div>
  );
}

function BulletsInYourWordsVisual() {
  return (
    <div className="space-y-3">
      <div className="border-b border-[#EADFE3] pb-2.5">
        <p className="text-xs font-medium text-[#2A1A24]">
          Loan application status tracker
        </p>
        <p className="text-[11px] text-[#6B5560]">
          Software engineering intern · 3 resume bullets
        </p>
      </div>

      <div>
        <div className="rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3.5">
          <p className="text-sm leading-relaxed text-[#2A1A24]">
            • Built a loan application status tracker for a retail bank, cutting
            support tickets from{' '}
            <Highlight>about 150 to about 40 a week</Highlight>
            <span className="ml-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#B7791F] align-baseline">
              <CircleDot className="h-3 w-3" aria-hidden="true" />
              <span>estimate</span>
            </span>
            .
          </p>
        </div>

        {/* Handwritten note outside/below the card with upward arrow pointing at the highlight */}
        <div
          aria-hidden="true"
          className="mt-1.5 flex items-start justify-end pr-6 sm:pr-12"
        >
          <div className="inline-flex flex-col items-center">
            <Arrow direction="up" />
            <span className="-mt-1 -rotate-2 font-handwriting text-[20px] font-semibold leading-none text-[#8E3870]">
              from your answer
            </span>
          </div>
        </div>
      </div>

      <div className="rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3.5">
        <p className="text-sm leading-relaxed text-[#2A1A24]">
          • Scoped the first release to read-only milestones over existing APIs,
          shipping in three weeks without core banking changes.
        </p>
      </div>
    </div>
  );
}

function renderFeatureVisual(featureId: string) {
  switch (featureId) {
    case 'remember-more':
      return <GuidedInterviewVisual />;
    case 'story-strength':
      return <StoryStrengthVisual />;
    case 'names-private':
      return <NamesPrivateVisual />;
    case 'bullets-sound-like-you':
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
      id="features"
      aria-labelledby={`${baseId}-heading`}
      className="bg-[#EFE6DA] py-[72px] md:py-[96px]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <SectionHeading
          id={`${baseId}-heading`}
          line1="From a vague memory"
          line2="to a story you can use."
        />

        {/* Desktop Two-Column Interactive Feature Showcase */}
        <div
          className="hidden md:grid md:grid-cols-12 md:items-start md:gap-10"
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
            className="md:col-span-5 divide-y divide-[#DDD1C5]"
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
                    className={`block font-display text-[20px] font-medium leading-[1.3] transition-colors duration-200 ${
                      isActive
                        ? 'text-[#2A1A24]'
                        : 'text-[#6B5560] group-hover:text-[#2A1A24]'
                    }`}
                  >
                    {feature.heading}
                  </span>

                  {isActive && (
                    <div className="mt-2.5 space-y-3.5">
                      <p className="font-sans text-[16px] leading-[1.6] text-[#6B5560]">
                        {feature.body}
                      </p>

                      {/* 2px 7-second progress bar under active feature */}
                      <div
                        aria-hidden="true"
                        className="h-[2px] w-full overflow-hidden rounded-full bg-[#DDD1C5]"
                      >
                        {prefersReducedMotion ? (
                          <div className="h-full w-full bg-[#5B2147]" />
                        ) : (
                          <div
                            key={`${activeIndex}-${restartToken}`}
                            onAnimationEnd={() => {
                              setActiveIndex(
                                (prev) => (prev + 1) % FEATURES.length,
                              );
                              setRestartToken((t) => t + 1);
                            }}
                            className={`animate-feature-progress h-full w-full bg-[#5B2147] ${
                              isPaused
                                ? '[animation-play-state:paused]'
                                : '[animation-play-state:running]'
                            }`}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right: Realistic macOS BrowserWindow on a Paper #FBF7F4 panel */}
          <div className="md:col-span-7">
            <div
              role="tabpanel"
              id={`${baseId}-panel-${activeFeature.id}`}
              aria-labelledby={`${baseId}-tab-${activeFeature.id}`}
              className="rounded-[20px] border border-[#EADFE3] bg-[#FBF7F4] p-5 sm:p-7"
            >
              <BrowserWindow>
                <div
                  key={activeFeature.id}
                  className="min-h-[360px] p-5 sm:p-6 flex flex-col justify-center animate-soft-fade"
                >
                  {renderFeatureVisual(activeFeature.id)}
                </div>
              </BrowserWindow>
            </div>
          </div>
        </div>

        {/* Mobile Stacked Accordion (< 768px, no auto-advance) */}
        <div className="space-y-3 md:hidden">
          {FEATURES.map((feature, idx) => {
            const isOpen = mobileOpenIndex === idx;
            return (
              <div
                key={feature.id}
                className="overflow-hidden rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4]"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setMobileOpenIndex(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer"
                >
                  <div>
                    <span
                      className={`block font-display text-[20px] font-medium leading-[1.3] ${
                        isOpen ? 'text-[#2A1A24]' : 'text-[#6B5560]'
                      }`}
                    >
                      {feature.heading}
                    </span>
                    {isOpen && (
                      <span className="mt-1.5 block font-sans text-[16px] leading-[1.6] text-[#6B5560]">
                        {feature.body}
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
                  <div className="border-t border-[#EADFE3] bg-[#FBF7F4] p-3.5">
                    <BrowserWindow>
                      <div className="p-4">{renderFeatureVisual(feature.id)}</div>
                    </BrowserWindow>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
