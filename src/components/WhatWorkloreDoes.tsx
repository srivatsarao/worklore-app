import { useEffect, useId, useRef, useState, KeyboardEvent } from 'react';
import { ElementStatus } from '../types/worklore';
import { SectionHeading } from './SectionHeading';
import { StatusIndicator } from './StatusIndicator';

interface FeatureItem {
  id: string;
  heading: string;
  body: string;
  deskPosition: string;
  visualAriaLabel: string;
}

const FEATURES: FeatureItem[] = [
  {
    id: 'remember-more',
    heading: 'Remember more than you think',
    body: "You don't need old files to tell a good story. Answer one question at a time, and Worklore follows up on what you skipped: the decision, the number, the before and after.",
    deskPosition: '0% 0%',
    visualAriaLabel:
      'Zoomed preview of a Worklore Result question and recovered answer: Tickets dropped from about 150 to about 40 a week within 2 months.',
  },
  {
    id: 'story-strength',
    heading: 'See your story come together',
    body: "Don't guess whether you've said enough. Story strength shows what's covered, what's rough and what's missing, so you know exactly where to dig.",
    deskPosition: '100% 50%',
    visualAriaLabel:
      'Zoomed preview of the Story strength panel at 5 of 6, with Goal, Problem, Your role and Decisions Covered, What you did Missing, and Result Rough.',
  },
  {
    id: 'names-private',
    heading: 'Keep your clients to yourself',
    body: 'Name the bank, the brand, the client. Worklore swaps the names you list for their industry before anything is saved, so your story stays shareable.',
    deskPosition: '85% 0%',
    visualAriaLabel:
      'Zoomed preview of name hiding replacing Pfizer with a pharma company labelled hidden.',
  },
  {
    id: 'bullets-sound-like-you',
    heading: 'Bullets that sound like you',
    body: "Don't settle for AI that inflates your work. Every bullet is built from your own answers, every number traces back to something you said, and estimates stay labelled.",
    deskPosition: '50% 100%',
    visualAriaLabel:
      'Zoomed preview of two generated resume bullets built from user answers, with the estimate label shown on the approximate result.',
  },
];

const CANVAS_WIDTH = 600;
const CANVAS_HEIGHT = 450;

const CARD_SURFACE_CLASS =
  'rounded-[16px] border border-[#E2D6DC] bg-white shadow-[0_24px_48px_-16px_rgba(45,12,33,0.28)]';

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

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

function GuidedInterviewVisual() {
  return (
    <div
      className={`absolute left-[10%] top-[22%] w-[580px] min-h-[395px] p-7 ${CARD_SURFACE_CLASS}`}
    >
      <p className="mb-2 text-xs font-medium text-[#6B5560]">Result</p>
      <p className="font-display text-[26px] leading-[1.3] text-[#2A1A24]">
        What changed after it went live? A rough number or a before-and-after
        works.
      </p>

      <div className="mt-6 flex flex-col items-end gap-1.5">
        <span className="inline-flex items-center text-xs font-medium text-[#8E3870] whitespace-nowrap">
          Result recovered
        </span>
        <div className="max-w-[430px] rounded-[18px] border border-[#8E3870]/30 bg-[#F9E8F2] px-5 py-4 text-[16px] leading-[1.55] text-[#2A1A24] shadow-[0_2px_10px_rgba(142,56,112,0.08)]">
          Tickets dropped from about 150 to about 40 a week within 2 months.
        </div>
      </div>
    </div>
  );
}

function StoryStrengthVisual() {
  const rows: { label: string; status: ElementStatus }[] = [
    { label: 'Goal', status: 'covered' },
    { label: 'Problem', status: 'covered' },
    { label: 'Your role', status: 'covered' },
    { label: 'Decisions', status: 'covered' },
    { label: 'What you did', status: 'missing' },
    { label: 'Result', status: 'rough' },
  ];

  return (
    <div
      style={{
        transform: 'scale(1.35)',
        transformOrigin: 'top left',
      }}
      className={`absolute left-[18%] top-[12%] w-[380px] px-6 pt-5 pb-10 ${CARD_SURFACE_CLASS}`}
    >
      <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
        <span className="font-display text-base font-medium text-[#2A1A24]">
          Story strength
        </span>
        <span className="font-display text-lg font-medium text-[#2A1A24] tabular-nums">
          5 of 6
        </span>
      </div>

      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EADFE3]">
        <div className="accent-gradient h-full w-5/6 rounded-full" />
      </div>

      <ul className="mt-3 divide-y divide-[#EADFE3]/60 text-[13px]">
        {rows.map((row) => (
          <li
            key={row.label}
            className="flex items-center justify-between gap-3 py-2 whitespace-nowrap"
          >
            <span className="text-[#2A1A24] whitespace-nowrap">{row.label}</span>
            <StatusIndicator status={row.status} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function NamesPrivateVisual() {
  return (
    <div
      className={`absolute -left-[6%] top-[35%] w-[590px] pl-16 pr-8 py-8 ${CARD_SURFACE_CLASS}`}
    >
      <p className="font-display text-[30px] leading-[1.35] text-[#2A1A24]">
        We built a status tracker for{' '}
        <span className="line-through decoration-[#8E3870]/60 decoration-2 text-[#8A7480]">
          Pfizer
        </span>{' '}
        <span className="text-[#8E3870]">a pharma company</span>
        <span className="ml-2 inline-flex align-middle rounded-full border border-[#8E3870]/25 bg-[#F9E8F2] px-2.5 py-0.5 font-sans text-[11px] font-medium tracking-normal text-[#8E3870]">
          hidden
        </span>
        .
      </p>
    </div>
  );
}

function BulletsInYourWordsVisual() {
  return (
    <div className="absolute left-[14%] top-[30%] flex flex-col gap-4">
      <div className={`w-[465px] p-7 ${CARD_SURFACE_CLASS}`}>
        <p className="text-[17px] leading-[1.6] text-[#2A1A24]">
          Built a self-serve loan application status page and SMS updates for a
          retail bank, reducing status tickets from about 150 to about 40 a week
          within 2 months.{' '}
          <span className="text-xs font-medium text-[#8A5A12]">(estimate)</span>
        </p>
      </div>

      <div className={`ml-6 w-[465px] p-7 ${CARD_SURFACE_CLASS}`}>
        <p className="text-[17px] leading-[1.6] text-[#2A1A24]">
          Chose a status page and SMS updates over a chatbot after reviewing
          ticket data, which showed most applicants only needed their status.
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
  const isMobile = useIsMobile();

  const [activeIndex, setActiveIndex] = useState(0);
  const [restartToken, setRestartToken] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [shouldLoadDesk, setShouldLoadDesk] = useState(false);
  const [deskImgLoaded, setDeskImgLoaded] = useState(false);
  const [panelScale, setPanelScale] = useState(1);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const disableAutoAdvance = prefersReducedMotion || isMobile;
  const isPaused = isHovered || isFocused || disableAutoAdvance;

  const activeFeature = FEATURES[activeIndex];

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const measure = () => {
      const width = panel.getBoundingClientRect().width;
      if (width > 0) {
        setPanelScale(width / CANVAS_WIDTH);
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure, { passive: true });
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (shouldLoadDesk) return;
    const panel = panelRef.current;
    if (!panel || typeof IntersectionObserver === 'undefined') {
      setShouldLoadDesk(true);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoadDesk(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(panel);
    return () => io.disconnect();
  }, [shouldLoadDesk]);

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

        {/* Two-column on desktop (>=768px), stacked on mobile (<768px) */}
        <div
          className="grid grid-cols-1 gap-8 md:grid-cols-12 md:items-start md:gap-10"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onFocus={() => setIsFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsFocused(false);
            }
          }}
        >
          {/* Left: Fixed-height Feature Tablist (ghost copies lock height to the tallest state) */}
          <div className="grid md:col-span-5">
            {/* Hidden ghost layers reserve the maximum height across all four expanded states */}
            {FEATURES.map((expandedFeature) => (
              <div
                key={`ghost-${expandedFeature.id}`}
                aria-hidden="true"
                className="invisible pointer-events-none select-none col-start-1 row-start-1 divide-y divide-[#DDD1C5]"
              >
                {FEATURES.map((feature) => {
                  const isExpanded = feature.id === expandedFeature.id;
                  return (
                    <div key={feature.id} className="w-full py-5">
                      <span className="block font-display text-[20px] font-medium leading-[1.3]">
                        {feature.heading}
                      </span>
                      {isExpanded && (
                        <div className="pt-2.5 space-y-3.5">
                          <p className="font-sans text-[16px] leading-[1.6]">
                            {feature.body}
                          </p>
                          <div className="h-[2px] w-full" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}

            {/* Interactive tablist overlaid in the same grid cell */}
            <div
              role="tablist"
              aria-label="What Worklore does"
              aria-orientation="vertical"
              className="col-start-1 row-start-1 self-start divide-y divide-[#DDD1C5]"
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

                    <div
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                        isActive
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="pt-2.5 space-y-3.5">
                          <p className="font-sans text-[16px] leading-[1.6] text-[#6B5560]">
                            {feature.body}
                          </p>

                          {/* 2px 7-second progress bar under active feature */}
                          <div
                            aria-hidden="true"
                            className="h-[2px] w-full overflow-hidden rounded-full bg-[#DDD1C5]"
                          >
                            {isActive &&
                              (disableAutoAdvance ? (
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
                                  style={{
                                    animationPlayState: isPaused
                                      ? 'paused'
                                      : 'running',
                                  }}
                                  className="animate-feature-progress h-full w-full bg-[#5B2147]"
                                />
                              ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right (below list on mobile): Fixed 4:3 visual panel with desk background & zoomed crops */}
          <div className="md:col-span-7">
            <div
              ref={panelRef}
              role="tabpanel"
              id={`${baseId}-panel-${activeFeature.id}`}
              aria-labelledby={`${baseId}-tab-${activeFeature.id}`}
              aria-label={activeFeature.visualAriaLabel}
              className="relative grid aspect-[4/3] w-full overflow-hidden rounded-[20px] [background-image:radial-gradient(circle_at_30%_25%,#F3EADF_0%,#E6D9C6_100%)]"
            >
              {/* Single lazy-loaded probe triggers cached desk photo background once loaded */}
              {shouldLoadDesk && (
                <img
                  src="/images/desk.webp"
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  onLoad={() => setDeskImgLoaded(true)}
                  onError={() => setDeskImgLoaded(false)}
                  className="pointer-events-none absolute h-px w-px opacity-0"
                />
              )}

              {FEATURES.map((feature, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <div
                    key={feature.id}
                    aria-hidden="true"
                    data-feature-slide={feature.id}
                    className={`col-start-1 row-start-1 relative h-full w-full pointer-events-none select-none transition-opacity duration-300 ease-out motion-reduce:transition-none ${
                      isActive ? 'z-10 opacity-100' : 'z-0 opacity-0'
                    }`}
                  >
                    {/* Isolated desk photo + warm multiply overlay (never affects white cards) */}
                    <div className="absolute inset-0 isolate">
                      {deskImgLoaded && (
                        <div
                          data-desk-photo={feature.id}
                          className="absolute inset-0"
                          style={{
                            backgroundImage: "url('/images/desk.webp')",
                            backgroundSize: '220%',
                            backgroundRepeat: 'no-repeat',
                            backgroundPosition: feature.deskPosition,
                            filter: 'saturate(0.85)',
                          }}
                        />
                      )}

                      {/* Warm palette multiply tint (#2D0C21 at 8%) */}
                      <div className="absolute inset-0 bg-[#2D0C21]/[0.08] mix-blend-multiply" />
                    </div>

                    {/* Proportionally scaled 600x450 canonical canvas so crops match across desktop & mobile */}
                    <div
                      className="absolute left-0 top-0"
                      style={{
                        width: `${CANVAS_WIDTH}px`,
                        height: `${CANVAS_HEIGHT}px`,
                        transform: `scale(${panelScale})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      {renderFeatureVisual(feature.id)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
