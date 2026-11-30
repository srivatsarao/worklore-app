import { ArrowRight } from 'lucide-react';
import { ScreenId } from '../types/worklore';
import { CursiveTexture, Swoosh } from './EditMarks';
import { FaqSection } from './FaqSection';
import { HeroMobilePreview, HeroPreview } from './HeroPreview';
import { InterviewDemoSection } from './InterviewDemoSection';
import { PricingSection } from './PricingSection';
import { SectionHeading } from './SectionHeading';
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
    number: '01',
    title: 'Pick one past project',
    body: 'Name it, add your role, and list any client names to hide. A half-remembered resume line is enough to start.',
  },
  {
    number: '02',
    title: 'Answer one question at a time',
    body: "Worklore asks about the goal, your decisions and the result, and follows up when something's missing. Story strength shows what you've covered.",
  },
  {
    number: '03',
    title: 'Get 3 resume bullets',
    body: 'In your own words, built only from your answers, with estimates labelled. Edit them, copy them, or save the project for later.',
  },
];

export function HomepageScreen({
  onStartNew,
  hasResumableDraft,
  resumableTitle,
  onResumeDraft,
}: HomepageScreenProps) {
  const fullResumableName = (resumableTitle || 'your project').trim();
  const truncatedResumableName =
    fullResumableName.length > 28
      ? `${fullResumableName.slice(0, 28).trimEnd()}…`
      : fullResumableName;

  return (
    <main>
      {/* b) Hero Section (Paper #FBF7F4) — overflow-hidden crops bottom of browser window cleanly */}
      <section className="relative overflow-hidden bg-[#FBF7F4]">
        <div className="mx-auto w-full max-w-6xl px-4 pt-10 pb-12 sm:px-8 sm:pt-14 md:pb-16 lg:pt-[88px] lg:pb-0">
          <div className="grid grid-cols-1 items-start gap-6 md:gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-[clamp(64px,7vw,120px)]">
            {/* Left: Editorial Hero Copy */}
            <div className="flex min-w-0 flex-col justify-start pb-0 md:pb-2 lg:pb-[72px]">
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
                  Answer a few questions about a past project.
                </span>
                <span className="block lg:whitespace-nowrap">
                  Get resume bullets, with nothing made up.
                </span>
              </p>

              <div className="mt-9 flex min-w-0 flex-wrap items-center gap-x-6 gap-y-4">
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
                    title={`Continue: ${fullResumableName}`}
                    aria-label={`Continue: ${fullResumableName}`}
                    className="block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-left text-base font-medium text-[#5B2147] underline decoration-[#EADFE3] underline-offset-4 transition-colors duration-150 hover:text-[#8E3870] hover:decoration-[#8E3870] cursor-pointer"
                  >
                    Continue: {truncatedResumableName}
                  </button>
                )}
              </div>
            </div>

            {/* Mobile (<768px): Native white preview card — full width, uncropped */}
            <div className="min-w-0 md:hidden">
              <HeroMobilePreview />
            </div>

            {/* Tablet & Desktop (>=768px): Content-sized macOS BrowserWindow — top-aligned with heading, bottom border cropped by hero edge */}
            <div className="hidden md:block -mx-4 min-w-0 px-4 pt-3 -mt-3 max-h-[420px] overflow-hidden lg:mx-0 lg:mt-0 lg:-mb-[10px] lg:max-h-none lg:overflow-visible lg:px-0 lg:pt-0">
              <HeroPreview />
            </div>
          </div>
        </div>
      </section>

      {/* c) Problem band (Aubergine #2D0C21 + Homemade Apple cursive texture) — sits on top of hero bottom edge */}
      <section
        aria-labelledby="problem-band-heading"
        className="relative z-10 w-full overflow-hidden bg-[#2D0C21] text-[#FBF7F4]"
      >
        <CursiveTexture />

        <div className="relative z-10 mx-auto max-w-4xl px-4 py-16 text-center sm:px-8 sm:py-24">
          <h2
            id="problem-band-heading"
            className="font-display text-[clamp(30px,8vw,36px)] font-medium leading-[1.2] tracking-[-0.02em] text-[#FBF7F4] lg:text-[44px] [text-wrap:balance]"
          >
            <span className="block sm:inline">The job title stays.</span>{' '}
            <Swoosh color="lime" className="whitespace-nowrap">
              The proof doesn&apos;t.
            </Swoosh>
          </h2>
        </div>
      </section>

      {/* d) How it works (Paper #FBF7F4) — editorial three-column layout */}
      <section
        id="how-it-works"
        aria-labelledby="how-it-works-heading"
        className="bg-[#FBF7F4] py-[72px] md:py-[96px]"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <SectionHeading
            id="how-it-works-heading"
            line1="Start with one project."
            line2="Worklore draws out the rest."
          />

          <div className="grid grid-cols-1 divide-y divide-[#EADFE3] md:grid-cols-[repeat(3,minmax(0,1fr))] md:divide-x md:divide-y-0">
            {HOW_IT_WORKS_STEPS.map((step, idx) => (
              <div
                key={step.number}
                className={
                  idx === 0
                    ? 'pb-[32px] md:py-0 md:pl-0 md:pr-[40px]'
                    : idx === HOW_IT_WORKS_STEPS.length - 1
                      ? 'pt-[32px] md:py-0 md:pl-[40px] md:pr-0'
                      : 'py-[32px] md:py-0 md:px-[40px]'
                }
              >
                <p className="font-display text-[44px] font-normal leading-none text-[#D9C3D0] tabular-nums">
                  {step.number}
                </p>
                <h3 className="mt-[12px] font-display text-[22px] font-medium leading-[1.25] text-[#2A1A24]">
                  {step.title}
                </h3>
                <p className="mt-[14px] max-w-[32ch] font-sans text-[16px] font-normal leading-[1.6] text-[#6B5560]">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* e) Feature tabs (Sand #EFE6DA) */}
      <WhatWorkloreDoes />

      {/* f) Animated interview demo (Berry #8E3870) */}
      <InterviewDemoSection />

      {/* g) Pricing (Paper #FBF7F4) */}
      <PricingSection onStartNew={onStartNew} />

      {/* h) FAQ Accordion (Sand #EFE6DA) */}
      <FaqSection />

      {/* i) Closing CTA (Aubergine #2D0C21 + cursive texture) */}
      <section className="relative w-full overflow-hidden bg-[#2D0C21] text-[#FBF7F4]">
        <CursiveTexture />

        <div className="relative z-10 mx-auto max-w-3xl px-4 py-16 text-center sm:px-8 sm:py-24">
          <h2 className="mx-auto w-full max-w-[729px] font-display text-[clamp(34px,9vw,45px)] font-medium leading-[1.15] text-[#FBF7F4] [overflow-wrap:anywhere] [text-wrap:balance] sm:leading-[1.25]">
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
