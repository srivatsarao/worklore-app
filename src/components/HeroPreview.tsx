import { useEffect, useState } from 'react';
import { HiddenNameRule, ElementStatus } from '../types/worklore';
import { MaskedText } from './MaskedText';
import { StatusIndicator } from './StatusIndicator';

const DEMO_HIDDEN_NAMES: HiddenNameRule[] = [
  { id: 'hero-pfizer', original: 'Pfizer', replacement: 'a pharma company' },
];

type PreviewBeat = 0 | 1 | 2 | 3;

const BEAT_DURATION_MS = 3400;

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

export function HeroPreview() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [beat, setBeat] = useState<PreviewBeat>(1);

  useEffect(() => {
    if (prefersReducedMotion) {
      setBeat(1);
      return;
    }

    setBeat(0);
    const timer = window.setInterval(() => {
      setBeat((prev) => ((prev + 1) % 4) as PreviewBeat);
    }, BEAT_DURATION_MS);

    return () => window.clearInterval(timer);
  }, [prefersReducedMotion]);

  const strengthCount = beat === 0 ? 3 : beat === 1 ? 4 : 5;
  const strengthPercent = Math.round((strengthCount / 6) * 100);

  const decisionsStatus: ElementStatus = beat >= 2 ? 'covered' : 'missing';
  const resultStatus: ElementStatus = beat >= 1 ? 'estimate' : 'missing';

  const statusRows: { label: string; status: ElementStatus }[] = [
    { label: 'Goal', status: 'covered' },
    { label: 'Problem', status: 'covered' },
    { label: 'Your role', status: 'covered' },
    { label: 'Decisions', status: decisionsStatus },
    { label: 'What you did', status: 'missing' },
    { label: 'Result', status: resultStatus },
  ];

  return (
    <div className="relative flex items-center px-3 py-4 sm:px-5 sm:py-5 lg:col-span-6">
      {/* Overlapping editorial blocks (CSS-only, no photos) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-[78%] w-[82%] rounded-[20px] bg-[#5B2147]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-[76%] w-[82%] rounded-[20px] bg-[#E6D9C6]"
      />

      {/* Main macOS Window Card */}
      <div
        aria-label="Animated preview of the Worklore interview workspace"
        className="relative z-10 w-full overflow-hidden rounded-[16px] border border-[#EADFE3] bg-[#FBF8F3] shadow-[0_24px_60px_rgba(42,26,36,0.14)]"
      >
        {/* macOS Window Chrome Header (no duplicate story strength counter here) */}
        <div className="flex items-center justify-between gap-3 border-b border-[#EADFE3] bg-[#FBF8F3] px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-[#D8C9CE]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#E6D9C6]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#C4B2B8]" />
            </div>
            <div className="min-w-0 border-l border-[#EADFE3] pl-3">
              <p className="truncate text-xs font-medium text-[#2A1A24]">
                Onboarding workflow redesign
              </p>
              <p className="truncate text-[11px] text-[#6B5560]">
                Delivery Lead · {beat === 3 ? 'Resume bullets' : 'Interview'}
              </p>
            </div>
          </div>

          {/* Subtle scene indicator dots */}
          <div
            className="flex items-center gap-1.5 shrink-0"
            aria-hidden="true"
          >
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  beat === idx ? 'w-4 bg-[#5B2147]' : 'w-1.5 bg-[#EADFE3]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Stable-height body so looping beats never jump */}
        <div className="p-5 sm:p-6 min-h-[312px] flex flex-col justify-between">
          {beat < 3 ? (
            <div
              key={beat === 2 ? 'beat-decisions' : 'beat-result'}
              className="grid grid-cols-1 gap-4 sm:grid-cols-12 animate-soft-fade"
            >
              {/* Left: Mini Conversational Interview */}
              <div className="flex flex-col justify-between space-y-3 sm:col-span-7">
                <div className="space-y-3">
                  {beat < 2 ? (
                    <>
                      <div className="rounded-[12px] border border-[#EADFE3] bg-white px-3.5 py-3">
                        <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-[#6B5560]">
                          Result
                        </p>
                        <p className="font-display text-[14px] leading-snug text-[#2A1A24]">
                          What changed after it went live? A rough number or
                          before-and-after works.
                        </p>
                      </div>

                      <div className="ml-4 rounded-[12px] bg-[#F5EDF1] px-3.5 py-3 text-xs leading-relaxed text-[#2A1A24]">
                        {beat === 0 ? (
                          <span>
                            For Pfizer, weekly handoff checks dropped from ~4
                            hours to 25 mins.
                          </span>
                        ) : (
                          <MaskedText
                            text="For Pfizer, weekly handoff checks dropped from ~4 hours to 25 mins."
                            hiddenNames={DEMO_HIDDEN_NAMES}
                          />
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-[12px] border border-[#EADFE3] bg-white px-3.5 py-3">
                        <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-[#6B5560]">
                          Decisions and why
                        </p>
                        <p className="font-display text-[14px] leading-snug text-[#2A1A24]">
                          What trade-off did you make to speed up those weekly
                          checks?
                        </p>
                      </div>

                      <div className="ml-4 rounded-[12px] bg-[#F5EDF1] px-3.5 py-3 text-xs leading-relaxed text-[#2A1A24]">
                        Cut two manual sign-off stages and added an automated
                        pre-flight check before launch.
                      </div>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="rounded-full border border-[#EADFE3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#6B5560]">
                    Not sure
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors duration-300 ${
                      beat === 1
                        ? 'border-[#B7791F] bg-[#B7791F]/10 text-[#B7791F]'
                        : 'border-[#EADFE3] bg-white text-[#B7791F]'
                    }`}
                  >
                    Estimate
                  </span>
                  <span className="rounded-full border border-[#EADFE3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#6B5560]">
                    Skip
                  </span>
                </div>
              </div>

              {/* Right: Mini Story Strength Panel */}
              <div className="rounded-[12px] border border-[#EADFE3] bg-white/80 p-3.5 sm:col-span-5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-[#2A1A24]">
                    Story strength
                  </span>
                  <span className="font-display text-sm font-semibold text-[#2A1A24] tabular-nums">
                    {strengthCount} of 6
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EADFE3]">
                  <div
                    className="accent-gradient h-full rounded-full transition-[width] duration-500 ease-out"
                    style={{ width: `${strengthPercent}%` }}
                  />
                </div>

                <ul className="mt-3.5 space-y-2 text-[11px]">
                  {statusRows.map((row) => (
                    <li
                      key={row.label}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-[#2A1A24]">{row.label}</span>
                      <StatusIndicator status={row.status} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            /* Beat 3: Bullets in your words */
            <div key="beat-bullets" className="space-y-3.5 animate-soft-fade">
              <div className="flex items-center justify-between border-b border-[#EADFE3] pb-2.5">
                <span className="font-display text-sm font-medium text-[#2A1A24]">
                  Bullets in your words
                </span>
                <span className="text-[11px] text-[#6B5560]">
                  Built from 5 recovered facts
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3">
                  <p className="text-xs leading-relaxed text-[#2A1A24]">
                    • Redesigned weekly onboarding handoffs for{' '}
                    <MaskedText
                      text="Pfizer"
                      hiddenNames={DEMO_HIDDEN_NAMES}
                    />
                    , cutting review time from ~4 hours to 25 minutes.
                  </p>
                  <p className="mt-1.5 text-[10px] text-[#6B5560]">
                    From your answers · Result (estimate)
                  </p>
                </div>

                <div className="rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3">
                  <p className="text-xs leading-relaxed text-[#2A1A24]">
                    • Removed two redundant manual sign-off stages in favor of
                    automated pre-flight checks before launch.
                  </p>
                  <p className="mt-1.5 text-[10px] text-[#6B5560]">
                    From your answers · Decisions and why
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
