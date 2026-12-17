import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export type TourStep = 1 | 2 | 3;

interface TourStepCopy {
  title: string;
  body: string;
}

const TOUR_STEPS: Record<TourStep, TourStepCopy> = {
  1: {
    title: 'Worklore asks, you answer',
    body: "One question at a time. Stuck? 'Not sure' moves on, 'Rough idea' lets you share a best guess, 'Skip' saves it for later.",
  },
  2: {
    title: 'Answer in your own words',
    body: "Type whatever you remember, even fragments. If something's missing, Worklore asks a follow-up.",
  },
  3: {
    title: 'Watch your story fill in',
    body: 'Each answer fills one part. Cover 2 to unlock your bullets; the more you cover, the stronger they get.',
  },
};

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

interface InterviewTourProps {
  open: boolean;
  step: TourStep;
  /** Steps in this run. After the first answer only the story panel step is shown. */
  steps?: TourStep[];
  getTargetElement: (step: TourStep) => HTMLElement | null;
  onNext: () => void;
  onSkip: () => void;
}

export function InterviewTour({
  open,
  step,
  steps = [1, 2, 3],
  getTargetElement,
  onNext,
  onSkip,
}: InterviewTourProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [cardPos, setCardPos] = useState<{
    top: number;
    left: number;
    width: number;
  }>({ top: 96, left: 16, width: 336 });

  const updateGeometry = useCallback(() => {
    if (!open) return;
    const target = getTargetElement(step);
    if (!target) {
      setTargetRect(null);
      return;
    }

    const r = target.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setTargetRect(null);
      return;
    }

    const box: RectBox = {
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
      right: r.right,
      bottom: r.bottom,
    };
    setTargetRect(box);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isDesktop = vw >= 1024;
    const cardWidth = isDesktop ? 336 : Math.min(340, vw - 24);
    const measuredHeight = cardRef.current?.offsetHeight ?? 200;
    const margin = 12;
    const gap = 14;

    let top = 80;
    let left = Math.round((vw - cardWidth) / 2);

    if (!isDesktop) {
      const spaceBelow = vh - box.bottom - margin;
      const spaceAbove = box.top - margin;

      if (step === 2) {
        if (spaceAbove >= measuredHeight + gap || spaceAbove >= spaceBelow) {
          top = Math.max(margin, box.top - measuredHeight - gap);
        } else {
          top = Math.min(vh - measuredHeight - margin, box.bottom + gap);
        }
      } else if (
        spaceBelow >= measuredHeight + gap ||
        spaceBelow >= spaceAbove
      ) {
        top = Math.min(vh - measuredHeight - margin, box.bottom + gap);
      } else {
        top = Math.max(margin, box.top - measuredHeight - gap);
      }
    } else if (step === 3) {
      // Prefer directly under the story panel, so the card never covers the
      // conversation; fall back to the panel's left side when there's no room.
      if (box.bottom + gap + measuredHeight <= vh - 16) {
        left = Math.max(16, Math.min(box.left, vw - cardWidth - 16));
        top = box.bottom + gap;
      } else {
        left = Math.max(16, box.left - cardWidth - 18);
        top = Math.max(72, Math.min(box.top, vh - measuredHeight - 16));
      }
    } else if (step === 2) {
      left = Math.max(16, Math.min(box.left, vw - cardWidth - 16));
      top = Math.max(72, box.top - measuredHeight - gap);
    } else {
      left = Math.max(16, Math.min(box.left, vw - cardWidth - 16));
      if (box.bottom + gap + measuredHeight <= vh - 16) {
        top = box.bottom + gap;
      } else {
        top = Math.max(72, box.top - measuredHeight - gap);
      }
    }

    setCardPos({
      top: Math.round(top),
      left: Math.round(left),
      width: Math.round(cardWidth),
    });
  }, [getTargetElement, open, step]);

  // Scroll target into comfortable view on step change (respecting prefers-reduced-motion)
  useEffect(() => {
    if (!open) return;
    const target = getTargetElement(step);
    if (!target) return;

    const r = target.getBoundingClientRect();
    const outOfView = r.top < 72 || r.bottom > window.innerHeight - 100;
    if (outOfView) {
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      target.scrollIntoView({
        block: 'center',
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }
  }, [getTargetElement, open, step]);

  // Measure target + card geometry immediately and on scroll/resize
  useLayoutEffect(() => {
    if (!open) return;

    let rafId = 0;
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        updateGeometry();
      });
    };

    updateGeometry();
    // Re-run once after card renders with updated height
    rafId = window.requestAnimationFrame(() => updateGeometry());

    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.addEventListener('scroll', scheduleMeasure, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure);
    };
  }, [open, step, updateGeometry]);

  // Move focus to the dialog card on each step without jumping scroll
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      cardRef.current?.focus({ preventScroll: true });
    }, 20);
    return () => window.clearTimeout(timer);
  }, [open, step]);

  // Esc skips the tour from anywhere
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onSkip();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSkip, open]);

  if (!open) return null;

  const copy = TOUR_STEPS[step];
  const pad = 6;

  return (
    <>
      {/* Non-blocking highlight outline around the target element (no page dimming) */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-40 rounded-[16px] border-2 border-[#5B2147] shadow-[0_0_0_4px_rgba(91,33,71,0.12)] transition-all duration-150 motion-reduce:transition-none"
          style={{
            top: Math.max(4, targetRect.top - pad),
            left: Math.max(4, targetRect.left - pad),
            width: Math.min(
              window.innerWidth - Math.max(4, targetRect.left - pad) - 4,
              targetRect.width + pad * 2,
            ),
            height: targetRect.height + pad * 2,
          }}
        />
      )}

      {/* Lightweight Tour Popover Card */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="interview-tour-title"
        aria-describedby="interview-tour-body"
        tabIndex={-1}
        style={{
          top: cardPos.top,
          left: cardPos.left,
          width: cardPos.width,
        }}
        className="fixed z-50 rounded-[16px] border-[1.5px] border-[#5B2147] bg-white p-5 shadow-[0_18px_40px_rgba(42,26,36,0.16)] focus:outline-none motion-reduce:transition-none"
      >
        <div className="flex items-center justify-between gap-3">
          {steps.length > 1 && (
            <span className="text-xs font-medium text-[#6B5560] tabular-nums">
              {steps.indexOf(step) + 1} of {steps.length}
            </span>
          )}
        </div>

        <h3
          id="interview-tour-title"
          className="mt-1.5 font-display text-lg font-medium leading-snug text-[#2A1A24]"
        >
          {copy.title}
        </h3>

        <p
          id="interview-tour-body"
          className="mt-1.5 text-sm leading-relaxed text-[#3D2C36]"
        >
          {copy.body}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onSkip}
            className="text-sm font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] focus-visible:outline-2 focus-visible:outline-[#5B2147] focus-visible:outline-offset-2 rounded-[6px] px-1 py-1 cursor-pointer"
          >
            {steps.length > 1 ? 'Skip tour' : 'Dismiss'}
          </button>

          <button
            type="button"
            onClick={onNext}
            className="inline-flex h-9 items-center justify-center rounded-full bg-[#5B2147] px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#4A1A3A] focus-visible:outline-2 focus-visible:outline-[#5B2147] focus-visible:outline-offset-2 motion-reduce:transition-none cursor-pointer"
          >
            {steps.indexOf(step) === steps.length - 1 ? 'Got it' : 'Next'}
          </button>
        </div>
      </div>
    </>
  );
}
