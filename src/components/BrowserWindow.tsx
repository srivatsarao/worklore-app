import { ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';

interface BrowserWindowProps {
  children: ReactNode;
  ariaLabel?: string;
  className?: string;
  bodyClassName?: string;
  designWidth?: number;
}

export function BrowserWindow({
  children,
  ariaLabel,
  className = '',
  bodyClassName = '',
  designWidth = 760,
}: BrowserWindowProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [naturalHeight, setNaturalHeight] = useState<number | null>(null);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const measure = () => {
      const availableWidth = outer.getBoundingClientRect().width;
      if (availableWidth > 0) {
        const nextScale = Math.min(1, availableWidth / designWidth);
        setScale(nextScale);
      }
      const nextHeight = inner.offsetHeight;
      if (nextHeight > 0) {
        setNaturalHeight(nextHeight);
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure, { passive: true });
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [designWidth]);

  const scaledHeight =
    naturalHeight !== null ? Math.ceil(naturalHeight * scale) : undefined;

  return (
    <div
      ref={outerRef}
      aria-label={ariaLabel}
      className={`relative w-full overflow-hidden rounded-[12px] ${className}`}
      style={scaledHeight !== undefined ? { height: `${scaledHeight}px` } : undefined}
    >
      <div
        ref={innerRef}
        style={{
          width: `${designWidth}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
        className="overflow-hidden rounded-[12px] border border-[#E5DCE0] bg-[#FBF7F4] shadow-[0_30px_60px_-20px_rgba(45,12,33,0.25)]"
      >
        {/* Realistic macOS Browser Toolbar — fixed at 760px design width */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E5DCE0] bg-[#F3EEF0] px-3.5 py-2.5">
          <div className="flex items-center gap-3 shrink-0" aria-hidden="true">
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-[#FF5F57] ring-1 ring-inset ring-black/10" />
              <span className="h-3 w-3 rounded-full bg-[#FEBC2E] ring-1 ring-inset ring-black/10" />
              <span className="h-3 w-3 rounded-full bg-[#28C840] ring-1 ring-inset ring-black/10" />
            </div>

            <div className="flex items-center gap-0.5 text-[#8A7982]">
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              <ChevronRight className="h-4 w-4 opacity-50" strokeWidth={1.75} />
            </div>
          </div>

          {/* Centred Address Bar with Lock Icon */}
          <div className="mx-auto flex w-full max-w-[240px] items-center justify-center gap-1.5 rounded-[6px] border border-[#E5DCE0] bg-white/90 px-3 py-1 text-[11px] font-medium text-[#6B5560]">
            <Lock className="h-3 w-3 shrink-0 text-[#6B5560]" aria-hidden="true" />
            <span className="truncate">worklore.vercel.app</span>
          </div>

          <div className="w-20 shrink-0" aria-hidden="true" />
        </div>

        {/* Browser Content Viewport */}
        <div className={bodyClassName}>{children}</div>
      </div>
    </div>
  );
}
