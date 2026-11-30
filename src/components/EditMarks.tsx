import { ReactNode, useEffect, useRef, useState } from 'react';

function useDrawOnView(): {
  ref: React.RefObject<HTMLSpanElement | null>;
  revealed: boolean;
} {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [revealed, setRevealed] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setRevealed(true);
      return;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.2 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return { ref, revealed };
}

interface CaretProps {
  word: string;
  tone?: 'light' | 'dark';
  wordClassName?: string;
  className?: string;
}

export function Caret({
  word,
  tone = 'light',
  wordClassName = 'text-[0.52em]',
  className = '',
}: CaretProps) {
  const { ref, revealed } = useDrawOnView();
  const color = tone === 'dark' ? '#C5F666' : '#8E3870';
  const wordTextClass = tone === 'dark' ? 'text-[#C5F666]' : 'text-[#8E3870]';

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`relative mx-[0.16em] inline-flex items-baseline justify-center align-baseline select-none ${
        revealed ? 'edit-mark-revealed' : ''
      } ${className}`}
    >
      <span
        className={`pointer-events-none absolute bottom-[106%] left-1/2 -translate-x-1/2 -rotate-3 font-handwriting font-semibold leading-none whitespace-nowrap ${wordTextClass} ${wordClassName}`}
      >
        {word}
      </span>
      <svg
        viewBox="0 0 18 16"
        fill="none"
        className="h-[0.28em] w-[0.34em] min-h-[11px] min-w-[13px] translate-y-[0.06em]"
      >
        <path
          d="M2.5 13.5 C5 8.5, 7 4.5, 9 2 C11.2 4.8, 13.5 9, 15.5 13.2"
          pathLength={1}
          stroke={color}
          strokeWidth={1.85}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="edit-mark-stroke"
        />
      </svg>
    </span>
  );
}

interface StrikeProps {
  text: string;
  replacement?: string;
  tone?: 'light' | 'dark';
  align?: 'center' | 'left';
  replacementClassName?: string;
  className?: string;
}

export function Strike({
  text,
  replacement,
  tone = 'light',
  align = 'left',
  replacementClassName = 'text-[20px]',
  className = '',
}: StrikeProps) {
  const { ref, revealed } = useDrawOnView();
  const strokeColor = tone === 'dark' ? '#A2CC54' : '#8E3870';
  const noteTextClass = tone === 'dark' ? 'text-[#C5F666]' : 'text-[#8E3870]';

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`relative inline-block px-0.5 ${
        revealed ? 'edit-mark-revealed' : ''
      } ${className}`}
    >
      <span className="opacity-70">{text}</span>
      <svg
        viewBox="0 0 120 20"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-4 w-full -translate-y-1/2 overflow-visible"
      >
        <path
          d="M-2 11 Q 34 7, 62 10 T 122 8"
          pathLength={1}
          stroke={strokeColor}
          strokeWidth={1.85}
          strokeLinecap="round"
          className="edit-mark-stroke"
        />
      </svg>

      {replacement && (
        <span
          className={`pointer-events-none absolute bottom-[105%] -rotate-2 font-handwriting font-semibold leading-none whitespace-nowrap ${
            align === 'center' ? 'left-1/2 -translate-x-1/2' : 'left-0'
          } ${noteTextClass} ${replacementClassName}`}
        >
          {replacement}
        </span>
      )}
    </span>
  );
}

interface SwooshProps {
  children: ReactNode;
  color?: 'berry' | 'lime' | 'leaf';
  className?: string;
}

export function Swoosh({
  children,
  color = 'berry',
  className = '',
}: SwooshProps) {
  const { ref, revealed } = useDrawOnView();
  const strokeColor =
    color === 'lime' ? '#C5F666' : color === 'leaf' ? '#A2CC54' : '#8E3870';

  return (
    <span
      ref={ref}
      className={`relative inline-block pb-[0.26em] ${
        revealed ? 'edit-mark-revealed' : ''
      } ${className}`}
    >
      <span className="relative z-10">{children}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 180 18"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -bottom-[0.02em] left-0 h-[0.22em] min-h-[8px] w-full overflow-visible"
      >
        <path
          d="M2 10 C42 15, 92 4, 134 9 C155 11, 169 8, 178 6"
          pathLength={1}
          stroke={strokeColor}
          // ~0.08em thick at any text size, matching the hero handwriting weight
          strokeWidth={6.5}
          strokeLinecap="round"
          className="edit-mark-stroke"
        />
      </svg>
    </span>
  );
}

interface ArrowProps {
  direction?: 'right' | 'down' | 'left' | 'up';
  tone?: 'light' | 'dark';
  className?: string;
}

export function Arrow({
  direction = 'right',
  tone = 'light',
  className = '',
}: ArrowProps) {
  const { ref, revealed } = useDrawOnView();
  const strokeColor = tone === 'dark' ? '#A2CC54' : '#8E3870';

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`inline-flex items-center justify-center ${
        revealed ? 'edit-mark-revealed' : ''
      } ${className}`}
    >
      {direction === 'up' ? (
        <svg viewBox="0 0 26 30" fill="none" className="h-7 w-6">
          <path
            d="M14 27 C12 19, 13 11, 14 4 M8.5 10 L14 3.5 L19.5 10"
            pathLength={1}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="edit-mark-stroke"
          />
        </svg>
      ) : direction === 'down' ? (
        <svg viewBox="0 0 28 40" fill="none" className="h-9 w-7">
          <path
            d="M13 3 C11 14, 17 24, 14 35 M8 28 L14 36 L20 28"
            pathLength={1}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="edit-mark-stroke"
          />
        </svg>
      ) : direction === 'left' ? (
        <svg viewBox="0 0 48 28" fill="none" className="h-6 w-11">
          <path
            d="M44 16 C31 8, 18 11, 5 15 M12 9 L4 15 L13 20"
            pathLength={1}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="edit-mark-stroke"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 48 28" fill="none" className="h-6 w-11">
          <path
            d="M3 16 C16 8, 29 11, 43 15 M35 9 L44 15 L35 20"
            pathLength={1}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="edit-mark-stroke"
          />
        </svg>
      )}
    </span>
  );
}

interface HighlightProps {
  children: ReactNode;
  className?: string;
}

export function Highlight({ children, className = '' }: HighlightProps) {
  return (
    <span
      className={`inline rounded-[3px] bg-[linear-gradient(104deg,rgba(197,246,102,0)_0%,rgba(197,246,102,0.72)_3%,rgba(197,246,102,0.7)_97%,rgba(197,246,102,0)_100%)] px-1.5 py-0.5 text-[#2A1A24] [box-decoration-break:clone] ${className}`}
    >
      {children}
    </span>
  );
}

const CURSIVE_PHRASES = [
  'what was the goal?',
  'who decided?',
  'what changed?',
  'before and after',
  'why it mattered',
];

export function CursiveTexture() {
  const rows = [0, 1, 2, 3, 4];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -inset-12 flex select-none flex-col justify-between gap-5 overflow-hidden -rotate-3 md:gap-7"
    >
      {rows.map((rowIdx) => (
        <div
          key={rowIdx}
          className="flex gap-6 whitespace-nowrap font-cursive text-lg text-[#FBF7F4]/[0.06] md:gap-10 md:text-2xl"
        >
          {[0, 1, 2].map((rep) => (
            <span key={rep} className="flex gap-10">
              {CURSIVE_PHRASES.map((phrase, idx) => (
                <span key={`${rep}-${idx}`}>{phrase}</span>
              ))}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
