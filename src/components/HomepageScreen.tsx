import {
  ArrowRight,
  FileText,
  FolderOpen,
  MessageCircle,
} from 'lucide-react';
import { ScreenId } from '../types/worklore';
import { HeroPreview } from './HeroPreview';
import { WhatWorkloreDoes } from './WhatWorkloreDoes';

interface HomepageScreenProps {
  onStartNew: () => void;
  hasResumableDraft: boolean;
  resumableTitle: string;
  resumableScreen?: ScreenId;
  onResumeDraft: () => void;
}

export function HomepageScreen({
  onStartNew,
  hasResumableDraft,
  resumableTitle,
  onResumeDraft,
}: HomepageScreenProps) {
  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-8">
      {/* Hero Section */}
      <section className="py-12 sm:py-20 lg:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-12">
          {/* Left: Editorial Hero Copy */}
          <div className="flex flex-col justify-center lg:col-span-6">
            <h1 className="font-display text-[clamp(3.25rem,5.4vw,5.25rem)] font-semibold tracking-[-0.03em] text-[#2A1A24] leading-[1.03] [text-wrap:balance]">
              Remember what you actually achieved.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#6B5560] sm:text-lg">
              Rebuild one past project in 15 minutes and turn it into resume
              bullets that show real results. Worklore asks the right
              questions; you supply the facts.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={onStartNew}
                className="inline-flex items-center gap-2 rounded-full bg-[#5B2147] px-7 py-3.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#4A1A3A] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Rebuild a project</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {hasResumableDraft && (
                <button
                  type="button"
                  onClick={onResumeDraft}
                  className="text-sm font-medium text-[#5B2147] underline decoration-[#EADFE3] underline-offset-4 transition-colors duration-150 hover:text-[#4A1A3A] hover:decoration-[#5B2147] cursor-pointer"
                >
                  Continue: {resumableTitle || 'your project'}
                </button>
              )}
            </div>
          </div>

          {/* Right: Auto-looping Product Preview */}
          <HeroPreview />
        </div>
      </section>

      {/* How it works (3 steps in paper panels) */}
      <section className="border-t border-[#EADFE3] py-14 sm:py-18">
        <h2 className="font-display text-2xl font-medium text-[#2A1A24] sm:text-3xl">
          How it works
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-[16px] border border-[#EADFE3] bg-[#FBF8F3] p-6">
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#EADFE3] bg-white text-[#5B2147]">
                <FolderOpen
                  className="h-5 w-5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </span>
              <span className="font-display text-sm font-medium text-[#6B5560] tabular-nums">
                01
              </span>
            </div>
            <p className="mt-5 text-base leading-relaxed text-[#2A1A24]">
              Pick one past project.
            </p>
          </div>

          <div className="rounded-[16px] border border-[#EADFE3] bg-[#FBF8F3] p-6">
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#EADFE3] bg-white text-[#5B2147]">
                <MessageCircle
                  className="h-5 w-5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </span>
              <span className="font-display text-sm font-medium text-[#6B5560] tabular-nums">
                02
              </span>
            </div>
            <p className="mt-5 text-base leading-relaxed text-[#2A1A24]">
              Answer friendly questions while Story strength shows what's missing.
            </p>
          </div>

          <div className="rounded-[16px] border border-[#EADFE3] bg-[#FBF8F3] p-6">
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#EADFE3] bg-white text-[#5B2147]">
                <FileText
                  className="h-5 w-5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </span>
              <span className="font-display text-sm font-medium text-[#6B5560] tabular-nums">
                03
              </span>
            </div>
            <p className="mt-5 text-base leading-relaxed text-[#2A1A24]">
              Get 3 bullets in your own words.
            </p>
          </div>
        </div>

        {/* Trust row — clean unboxed typographic metadata */}
        <p className="mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[#6B5560]">
          <span>Client names hidden automatically</span>
          <span aria-hidden="true" className="text-[#A8999F]">
            ·
          </span>
          <span>Nothing invented</span>
          <span aria-hidden="true" className="text-[#A8999F]">
            ·
          </span>
          <span>Every bullet comes from your answers</span>
        </p>
      </section>

      {/* What Worklore does (Interactive 4-feature section) */}
      <WhatWorkloreDoes />

      {/* Quote block + Second CTA */}
      <section className="border-t border-[#EADFE3] py-14 sm:py-18">
        <div className="mx-auto max-w-3xl text-center">
          <blockquote className="rounded-[16px] border border-[#EADFE3] bg-[#FBF8F3] px-6 py-8 sm:px-10 sm:py-10">
            <p className="font-display text-xl font-medium leading-relaxed text-[#2A1A24] sm:text-2xl [text-wrap:balance]">
              “I applied with a resume that didn't really show the work I had
              done… for around 6 months.”
            </p>
            <footer className="mt-4 text-sm text-[#6B5560]">
              — person moving into PM
            </footer>
          </blockquote>

          <div className="mt-8">
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex items-center gap-2 rounded-full bg-[#5B2147] px-7 py-3.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#4A1A3A] whitespace-nowrap shrink-0 cursor-pointer"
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
