import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { StatusIndicator } from './StatusIndicator';

const DEMO_Q1 =
  'What changed after it went live? A rough number or a before-and-after works.';
const DEMO_A1 = 'Tickets went down a lot.';
const DEMO_Q2 =
  'Do you remember roughly how many tickets came in each week, before and after?';
const DEMO_A2 = 'About 150 a week before, about 40 after, within 2 months.';
const DEMO_BULLET =
  'Built a self-serve loan application status page and SMS updates, reducing status tickets from about 150 to about 40 a week within 2 months.';

const CHAR_INTERVAL_MS = 35;

type DemoPhase =
  | 'q1'
  | 'pause_q1'
  | 'a1'
  | 'pause_a1'
  | 'thinking'
  | 'q2'
  | 'pause_q2'
  | 'a2'
  | 'pause_a2'
  | 'recovered'
  | 'bullet'
  | 'fading';

const VALUE_POINTS = [
  'It asks; you answer. Nothing is written for you.',
  'Every number comes from you. Estimates stay labelled.',
  'Client names you list are hidden before anything is saved or sent.',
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

export function InterviewDemoSection() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);

  const [isInView, setIsInView] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const [phase, setPhase] = useState<DemoPhase>('q1');
  const [q1Len, setQ1Len] = useState(0);
  const [a1Len, setA1Len] = useState(0);
  const [q2Len, setQ2Len] = useState(0);
  const [a2Len, setA2Len] = useState(0);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.15 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isRunning = !prefersReducedMotion && isInView && !isHovered;

  useEffect(() => {
    if (!isRunning) return;

    let timerId: number;

    switch (phase) {
      case 'q1':
        if (q1Len < DEMO_Q1.length) {
          timerId = window.setTimeout(
            () => setQ1Len((n) => n + 1),
            CHAR_INTERVAL_MS,
          );
        } else {
          timerId = window.setTimeout(() => setPhase('pause_q1'), 0);
        }
        break;
      case 'pause_q1':
        timerId = window.setTimeout(() => setPhase('a1'), 420);
        break;
      case 'a1':
        if (a1Len < DEMO_A1.length) {
          timerId = window.setTimeout(
            () => setA1Len((n) => n + 1),
            CHAR_INTERVAL_MS,
          );
        } else {
          timerId = window.setTimeout(() => setPhase('pause_a1'), 0);
        }
        break;
      case 'pause_a1':
        timerId = window.setTimeout(() => setPhase('thinking'), 260);
        break;
      case 'thinking':
        timerId = window.setTimeout(() => setPhase('q2'), 1000);
        break;
      case 'q2':
        if (q2Len < DEMO_Q2.length) {
          timerId = window.setTimeout(
            () => setQ2Len((n) => n + 1),
            CHAR_INTERVAL_MS,
          );
        } else {
          timerId = window.setTimeout(() => setPhase('pause_q2'), 0);
        }
        break;
      case 'pause_q2':
        timerId = window.setTimeout(() => setPhase('a2'), 420);
        break;
      case 'a2':
        if (a2Len < DEMO_A2.length) {
          timerId = window.setTimeout(
            () => setA2Len((n) => n + 1),
            CHAR_INTERVAL_MS,
          );
        } else {
          timerId = window.setTimeout(() => setPhase('pause_a2'), 0);
        }
        break;
      case 'pause_a2':
        timerId = window.setTimeout(() => setPhase('recovered'), 300);
        break;
      case 'recovered':
        timerId = window.setTimeout(() => setPhase('bullet'), 750);
        break;
      case 'bullet':
        timerId = window.setTimeout(() => setPhase('fading'), 3000);
        break;
      case 'fading':
        timerId = window.setTimeout(() => {
          setQ1Len(0);
          setA1Len(0);
          setQ2Len(0);
          setA2Len(0);
          setPhase('q1');
        }, 450);
        break;
    }

    return () => window.clearTimeout(timerId);
  }, [isRunning, phase, q1Len, a1Len, q2Len, a2Len]);

  // Derived display state (static final state under prefers-reduced-motion)
  const visibleQ1 = prefersReducedMotion ? DEMO_Q1 : DEMO_Q1.slice(0, q1Len);
  const visibleA1 = prefersReducedMotion ? DEMO_A1 : DEMO_A1.slice(0, a1Len);
  const visibleQ2 = prefersReducedMotion ? DEMO_Q2 : DEMO_Q2.slice(0, q2Len);
  const visibleA2 = prefersReducedMotion ? DEMO_A2 : DEMO_A2.slice(0, a2Len);

  const showA1 = prefersReducedMotion || a1Len > 0 || phase !== 'q1' && phase !== 'pause_q1';
  const showThinking = !prefersReducedMotion && phase === 'thinking';
  const showQ2 =
    prefersReducedMotion ||
    q2Len > 0 ||
    phase === 'q2' ||
    phase === 'pause_q2' ||
    phase === 'a2' ||
    phase === 'pause_a2' ||
    phase === 'recovered' ||
    phase === 'bullet' ||
    phase === 'fading';
  const showA2 =
    prefersReducedMotion ||
    a2Len > 0 ||
    phase === 'a2' ||
    phase === 'pause_a2' ||
    phase === 'recovered' ||
    phase === 'bullet' ||
    phase === 'fading';
  const isRecovered =
    prefersReducedMotion ||
    phase === 'recovered' ||
    phase === 'bullet' ||
    phase === 'fading';
  const showBullet =
    prefersReducedMotion || phase === 'bullet' || phase === 'fading';
  const isFading = !prefersReducedMotion && phase === 'fading';

  const renderStoryStrengthRow = (recovered: boolean) => {
    const count = recovered ? 5 : 4;
    const width = recovered ? '83.333%' : '66.667%';
    return (
      <div className="mt-4 border-t border-[#EADFE3] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <span className="font-display text-[15px] font-medium text-[#2A1A24]">
              Story strength
            </span>
            <span className="font-display text-[16px] font-semibold text-[#2A1A24] tabular-nums">
              {count} of 6
            </span>
          </div>

          <div className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-[#EADFE3] sm:block">
            <div
              className="accent-gradient h-full rounded-full transition-[width] duration-500 ease-out"
              style={{ width }}
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs whitespace-nowrap">
            <span className="text-[#6B5560]">Result:</span>
            <span className="inline-flex min-w-[66px] justify-start">
              <StatusIndicator status={recovered ? 'rough' : 'missing'} />
            </span>
          </div>
        </div>

        {/* Mobile progress bar */}
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EADFE3] sm:hidden">
          <div
            className="accent-gradient h-full rounded-full transition-[width] duration-500 ease-out"
            style={{ width }}
          />
        </div>
      </div>
    );
  };

  const renderBulletBox = (visible: boolean) => (
    <div
      className={`mt-4 rounded-[14px] border border-[#EADFE3] bg-[#FBF7F4] px-4 py-3.5 transition-all duration-500 ease-out ${
        visible
          ? 'translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-2 opacity-0'
      }`}
    >
      <p className="mb-1 font-sans text-[11px] font-medium text-[#6B5560]">
        Resume bullet
      </p>
      <p className="font-sans text-[14px] leading-[1.55] text-[#2A1A24]">
        {DEMO_BULLET}
        <span className="ml-1.5 whitespace-nowrap font-medium text-[#8A5A12]">
          (estimate)
        </span>
      </p>
    </div>
  );

  return (
    <section
      id="interview"
      ref={sectionRef}
      aria-labelledby="interview-demo-heading"
      className="bg-[#8E3870] py-[72px] md:py-[120px]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="grid grid-cols-1 items-start gap-10 md:grid-cols-12 md:gap-[64px]">
          {/* Left column (5/12): Three-line heading, three check lines */}
          <div className="md:col-span-5">
            <h2
              id="interview-demo-heading"
              className="font-display text-[clamp(44px,12vw,56px)] font-medium leading-[0.98] tracking-[-0.025em] text-[#FBF7F4] md:text-[clamp(56px,6vw,88px)]"
            >
              <span className="block">Forgotten</span>{' '}
              <span className="block">details,</span>{' '}
              <span className="block">found.</span>
            </h2>

            <ul className="mt-8 space-y-[12px] md:mt-10">
              {VALUE_POINTS.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-3 font-sans text-[17px] font-normal leading-[1.5] text-[#F3D9E7]"
                >
                  <Check
                    className="mt-[4px] h-[18px] w-[18px] shrink-0 text-[#F3D9E7]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right column (7/12): Scripted, auto-playing React interview card */}
          <div className="md:col-span-7">
            <div
              role="img"
              aria-label="Animated Worklore interview example: Worklore asks what changed after a project went live. The user answers that tickets went down a lot. Worklore pauses to think, then follows up asking roughly how many tickets came in each week before and after. The user answers about 150 a week before, about 40 after, within 2 months. Result is marked recovered, Story strength updates from 4 of 6 to 5 of 6 with Result set to Rough, and a resume bullet appears labelled as an estimate."
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
              className="rounded-[24px] bg-[#FFFFFF] p-6 text-[#2A1A24] shadow-[0_24px_60px_rgba(45,12,33,0.28)] sm:p-8"
            >
              <div aria-hidden="true">
                {/* Card header */}
                <div className="flex items-center justify-between gap-3 border-b border-[#EADFE3] pb-3.5">
                  <div className="min-w-0">
                    <p className="truncate font-sans text-[13px] font-medium text-[#2A1A24]">
                      Loan application status tracker
                    </p>
                    <p className="truncate font-sans text-[12px] text-[#6B5560]">
                      Software engineering intern
                    </p>
                  </div>
                  <span className="shrink-0 font-sans text-[12px] font-medium text-[#8E3870]">
                    Result
                  </span>
                </div>

                {/* Single-cell CSS grid locking the card height to the finished state */}
                <div className="mt-5 grid grid-cols-1">
                  {/* Layer 1: Invisible finished-state ghost layer reserving exact height */}
                  {!prefersReducedMotion && (
                    <div
                      aria-hidden="true"
                      className="invisible pointer-events-none select-none flex flex-col [grid-area:1/1]"
                    >
                      <div className="flex-1 space-y-4">
                        <div className="max-w-[92%]">
                          <p className="mb-1 font-sans text-[11px] font-medium text-[#6B5560]">
                            Result
                          </p>
                          <p className="font-display text-[17px] leading-[1.42] text-[#2A1A24] sm:text-[18px]">
                            {DEMO_Q1}
                          </p>
                        </div>

                        <div className="flex justify-end">
                          <div className="max-w-[82%] rounded-[18px] bg-[#EFE6DA]/75 px-4 py-2.5 font-sans text-[14px] leading-[1.5] text-[#2A1A24]">
                            {DEMO_A1}
                          </div>
                        </div>

                        <div className="max-w-[92%]">
                          <p className="mb-1 font-sans text-[11px] font-medium text-[#8E3870]">
                            Follow-up · Result
                          </p>
                          <p className="font-display text-[17px] leading-[1.42] text-[#2A1A24] sm:text-[18px]">
                            {DEMO_Q2}
                          </p>
                        </div>

                        <div className="flex flex-col items-end">
                          <div className="max-w-[86%] rounded-[18px] bg-[#F9E8F2] px-4 py-2.5 font-sans text-[14px] leading-[1.5] text-[#2A1A24] ring-1 ring-[#8E3870]/35">
                            {DEMO_A2}
                          </div>
                          <div className="mt-1.5 flex items-center gap-1 font-sans text-[11px] font-medium text-[#8E3870]">
                            <Check className="h-3 w-3" strokeWidth={2.25} />
                            <span>Result recovered</span>
                          </div>
                        </div>
                      </div>

                      <div>
                        {renderStoryStrengthRow(true)}
                        {renderBulletBox(true)}
                      </div>
                    </div>
                  )}

                  {/* Layer 2: Animated layer (or sole finished state under prefers-reduced-motion) */}
                  <div
                    className={`flex flex-col [grid-area:1/1] transition-opacity duration-[420ms] ease-out ${
                      isFading ? 'opacity-0' : 'opacity-100'
                    }`}
                  >
                    <div className="flex-1 space-y-4">
                      {/* 1. Interviewer Q1 */}
                      <div className="max-w-[92%]">
                        <p className="mb-1 font-sans text-[11px] font-medium text-[#6B5560]">
                          Result
                        </p>
                        <p className="min-h-[1.42em] font-display text-[17px] leading-[1.42] text-[#2A1A24] sm:text-[18px]">
                          {visibleQ1}
                          {!prefersReducedMotion && phase === 'q1' && (
                            <span className="relative inline-block h-[1em] w-0 align-baseline">
                              <span className="absolute left-[2px] top-[2px] h-[1em] w-[1.5px] bg-[#8E3870]" />
                            </span>
                          )}
                        </p>
                      </div>

                      {/* 2. User A1 */}
                      {showA1 && (
                        <div className="flex justify-end">
                          <div className="max-w-[82%] rounded-[18px] bg-[#EFE6DA]/75 px-4 py-2.5 font-sans text-[14px] leading-[1.5] text-[#2A1A24]">
                            {visibleA1}
                            {!prefersReducedMotion && phase === 'a1' && (
                              <span className="relative inline-block h-[1em] w-0 align-baseline">
                                <span className="absolute left-[2px] top-[2px] h-[1em] w-[1.5px] bg-[#5B2147]" />
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* 3. Thinking placeholder — matches interviewer follow-up position & typography */}
                      {showThinking && (
                        <div className="max-w-[92%] animate-message-fade">
                          <p className="mb-1 font-sans text-[11px] font-medium text-[#8E3870]">
                            Follow-up · Result
                          </p>
                          <p className="min-h-[1.42em] font-display text-[17px] leading-[1.42] text-[#8A7480] sm:text-[18px]">
                            <span>Thinking</span>
                            <span className="motion-reduce:hidden">
                              <span className="animate-thinking-dot-1">.</span>
                              <span className="animate-thinking-dot-2">.</span>
                              <span className="animate-thinking-dot-3">.</span>
                            </span>
                            <span className="hidden motion-reduce:inline">…</span>
                            <span className="animate-cursor-blink ml-[2px] inline-block h-[1em] w-[2px] align-[-0.14em] bg-[#5B2147]" />
                          </p>
                        </div>
                      )}

                      {/* 4. Follow-up Q2 */}
                      {showQ2 && (
                        <div className="max-w-[92%]">
                          <p className="mb-1 font-sans text-[11px] font-medium text-[#8E3870]">
                            Follow-up · Result
                          </p>
                          <p className="min-h-[1.42em] font-display text-[17px] leading-[1.42] text-[#2A1A24] sm:text-[18px]">
                            {visibleQ2}
                            {!prefersReducedMotion && phase === 'q2' && (
                              <span className="relative inline-block h-[1em] w-0 align-baseline">
                                <span className="absolute left-[2px] top-[2px] h-[1em] w-[1.5px] bg-[#8E3870]" />
                              </span>
                            )}
                          </p>
                        </div>
                      )}

                      {/* 5 & 6. User A2 + "Result recovered" highlight */}
                      {showA2 && (
                        <div className="flex flex-col items-end">
                          <div
                            className={`max-w-[86%] rounded-[18px] px-4 py-2.5 font-sans text-[14px] leading-[1.5] text-[#2A1A24] transition-colors duration-300 ${
                              isRecovered
                                ? 'bg-[#F9E8F2] ring-1 ring-[#8E3870]/35'
                                : 'bg-[#EFE6DA]/75'
                            }`}
                          >
                            {visibleA2}
                            {!prefersReducedMotion && phase === 'a2' && (
                              <span className="relative inline-block h-[1em] w-0 align-baseline">
                                <span className="absolute left-[2px] top-[2px] h-[1em] w-[1.5px] bg-[#5B2147]" />
                              </span>
                            )}
                          </div>
                          <div
                            className={`mt-1.5 flex items-center gap-1 font-sans text-[11px] font-medium text-[#8E3870] transition-opacity duration-300 ${
                              isRecovered ? 'opacity-100' : 'opacity-0'
                            }`}
                          >
                            <Check className="h-3 w-3" strokeWidth={2.25} />
                            <span>Result recovered</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Fixed-position bottom rows matching the ghost layer */}
                    <div>
                      {renderStoryStrengthRow(isRecovered)}
                      {renderBulletBox(showBullet)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
