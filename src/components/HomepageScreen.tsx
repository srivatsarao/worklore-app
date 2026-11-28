import {
  ArrowRight,
  EyeOff,
  MessagesSquare,
  ShieldCheck,
} from 'lucide-react';
import { ScreenId } from '../types/worklore';
import { CursiveTexture, Swoosh } from './EditMarks';
import { FaqSection } from './FaqSection';
import { HeroPreview } from './HeroPreview';
import { PricingSection } from './PricingSection';
import { WhatWorkloreDoes } from './WhatWorkloreDoes';

interface HomepageScreenProps {
  onStartNew: () => void;
  hasResumableDraft: boolean;
  resumableTitle: string;
  resumableScreen?: ScreenId;
  onResumeDraft: () => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    number: '1',
    title: 'Pick one past project',
    body: 'Add a title, your role and any client names you want swapped out.',
  },
  {
    number: '2',
    title: 'Answer friendly questions',
    body: "Talk through what happened while Story strength shows what's missing.",
  },
  {
    number: '3',
    title: 'Get 3 resume bullets in your own words',
    body: 'Shape your own words into resume lines with nothing invented.',
  },
];

export function HomepageScreen({
  onStartNew,
  hasResumableDraft,
  resumableTitle,
  onResumeDraft,
}: HomepageScreenProps) {
  return (
    <main>
      {/* b) Hero Section (Paper #FBF7F4) — overflow-hidden crops bottom of browser window cleanly */}
      <section className="relative overflow-hidden bg-[#FBF7F4]">
        <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-8 sm:pt-14 lg:pt-14">
          <div className="grid grid-cols-1 items-start gap-10 lg:h-[530px] lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-[clamp(64px,7vw,120px)]">
            {/* Left: Editorial Hero Copy (never shrinks) */}
            <div className="flex flex-col justify-start pb-2 lg:pb-8">
              <h1 className="font-display text-[clamp(3rem,5.2vw,4.5rem)] font-medium leading-[1.02] tracking-[-0.025em] text-[#2A1A24]">
                <span className="sr-only">
                  Remember what you actually achieved.
                </span>

                {/* Desktop (>=1024px): fixed 4 lines */}
                <span aria-hidden="true" className="hidden lg:block">
                  <span className="block">Remember</span>
                  <span className="block">what you</span>
                  <span className="-ml-[0.05em] block -rotate-3 origin-left font-handwriting text-[85.34700000000001px] font-medium leading-[84.40010000000001px] text-[#8E3870] whitespace-nowrap">
                    actually
                  </span>
                  <span className="block">achieved.</span>
                </span>

                {/* Below 1024px: natural wrapping, keeping "actually" on its own line */}
                <span aria-hidden="true" className="block lg:hidden">
                  <span className="block">Remember what you</span>
                  <span className="-ml-[0.05em] block -rotate-3 origin-left font-handwriting text-[1.18em] font-medium leading-[1.08] py-[0.06em] text-[#8E3870] whitespace-nowrap">
                    actually
                  </span>
                  <span className="block">achieved.</span>
                </span>
              </h1>

              <p className="mt-6 max-w-[560px] text-[clamp(1.125rem,1.5vw,1.3125rem)] font-normal leading-[1.5] text-[#6B5560]">
                <span className="block lg:whitespace-nowrap">
                  The results and story behind your work.
                </span>
                <span className="block lg:whitespace-nowrap">
                  Without AI making it up.
                </span>
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={onStartNew}
                  className="inline-flex h-[52px] items-center gap-2 rounded-full bg-[#5B2147] px-7 text-base font-medium text-[#FBF7F4] transition-colors duration-150 hover:bg-[#4A1A3A] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Rebuild a project</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                {hasResumableDraft && (
                  <button
                    type="button"
                    onClick={onResumeDraft}
                    className="text-base font-medium text-[#5B2147] underline decoration-[#EADFE3] underline-offset-4 transition-colors duration-150 hover:text-[#8E3870] hover:decoration-[#8E3870] cursor-pointer"
                  >
                    Continue: {resumableTitle || 'your project'}
                  </button>
                )}
              </div>
            </div>

            {/* Right: Static macOS BrowserWindow shrinks to fit inside container right edge */}
            <div className="-mx-4 min-w-0 px-4 pt-3 -mt-3 max-h-[420px] overflow-hidden lg:mx-0 lg:px-0 lg:pt-0 lg:mt-0 lg:max-h-none lg:overflow-visible">
              <HeroPreview />
            </div>
          </div>
        </div>
      </section>

      {/* c) Problem band (Aubergine #2D0C21 + Homemade Apple cursive texture) — sits on top of hero bottom edge */}
      <section
        aria-label="Research insight"
        className="relative z-10 w-full overflow-hidden bg-[#2D0C21] text-[#FBF7F4]"
      >
        <CursiveTexture />

        <div className="relative z-10 mx-auto max-w-4xl px-4 py-16 text-center sm:px-8 sm:py-24">
          <blockquote className="font-display text-[25px] font-normal italic leading-[1.3] tracking-[-0.02em] text-[#FBF7F4] sm:text-4xl lg:text-[44px] [text-wrap:balance]">
            “7 of 7 people we spoke to{' '}
            <Swoosh color="lime" className="whitespace-nowrap">
              couldn&apos;t easily recover
            </Swoosh>{' '}
            a past result.”
          </blockquote>
        </div>
      </section>

      {/* d) How it works (Blush #F9E8F2) — consistent equal-height cards */}
      <section className="border-y border-[#EDB2D4]/70 bg-[#F9E8F2] py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <h2 className="font-display text-2xl font-medium text-[#2A1A24] sm:text-3xl">
            How it works
          </h2>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-stretch md:gap-4">
            {HOW_IT_WORKS_STEPS.map((step, idx) => (
              <div key={step.number} className="contents">
                <div className="flex h-full min-h-[220px] flex-col rounded-[16px] border border-[#EDB2D4] bg-[#FBF7F4] p-8">
                  <span className="font-display text-[15px] font-medium text-[#8E3870] tabular-nums">
                    {step.number}
                  </span>
                  <h3 className="mt-4 font-display text-[22px] font-medium leading-snug text-[#2A1A24]">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-[17px] leading-[1.6] text-[#6B5560]">
                    {step.body}
                  </p>
                </div>

                {idx < HOW_IT_WORKS_STEPS.length - 1 && (
                  <div
                    aria-hidden="true"
                    className="hidden items-center justify-center self-center md:flex"
                  >
                    <ArrowRight
                      className="h-5 w-5 text-[#8E3870]"
                      strokeWidth={1.5}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* e) Feature tabs (Paper #FBF7F4) */}
      <WhatWorkloreDoes />

      {/* f) "Why Worklore" (Sand #EFE6DA) — clean cards, zero edit marks */}
      <section
        aria-labelledby="why-worklore-heading"
        className="border-y border-[#EADFE3] bg-[#EFE6DA] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <h2
            id="why-worklore-heading"
            className="font-display text-2xl font-medium text-[#2A1A24] sm:text-3xl"
          >
            Why Worklore
          </h2>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4] p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#EADFE3] bg-[#F9E8F2] text-[#5B2147]">
                <MessagesSquare
                  className="h-5 w-5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </span>
              <h3 className="mt-5 font-display text-xl font-medium text-[#2A1A24]">
                It asks, you answer
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#6B5560]">
                Worklore interviews you; it doesn&apos;t write for you.
              </p>
            </div>

            <div className="rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4] p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#EADFE3] bg-[#F9E8F2] text-[#5B2147]">
                <ShieldCheck
                  className="h-5 w-5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </span>
              <h3 className="mt-5 font-display text-xl font-medium text-[#2A1A24]">
                Never invents a number
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#6B5560]">
                Every figure comes from your answers.
              </p>
            </div>

            <div className="rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4] p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#EADFE3] bg-[#F9E8F2] text-[#5B2147]">
                <EyeOff
                  className="h-5 w-5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </span>
              <h3 className="mt-5 font-display text-xl font-medium text-[#2A1A24]">
                Names stay private
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#6B5560]">
                Client and company names become industries.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* g) Pricing (Paper #FBF7F4) */}
      <PricingSection onStartNew={onStartNew} />

      {/* h) FAQ Accordion (Paper #FBF7F4) */}
      <FaqSection />

      {/* i) Closing CTA (Aubergine #2D0C21 + cursive texture) */}
      <section className="relative w-full overflow-hidden bg-[#2D0C21] text-[#FBF7F4]">
        <CursiveTexture />

        <div className="relative z-10 mx-auto max-w-3xl px-4 py-16 text-center sm:px-8 sm:py-24">
          <h2 className="font-display text-3xl font-medium leading-[1.25] text-[#FBF7F4] sm:text-4xl [text-wrap:balance]">
            Your best work is already{' '}
            <Swoosh color="lime" className="whitespace-nowrap">
              behind you.
            </Swoosh>
          </h2>
          <div className="mt-8">
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex h-[52px] items-center gap-2 rounded-full bg-[#FBF7F4] px-7 text-base font-medium text-[#2D0C21] transition-colors duration-150 hover:bg-[#EFE6DA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Rebuild a project</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
