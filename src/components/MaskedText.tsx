import { HiddenNameRule } from '../types/worklore';
import { applyHiddenNames } from '../utils/workloreEngine';

interface MaskedTextProps {
  text: string;
  hiddenNames: HiddenNameRule[];
  className?: string;
}

export function MaskedText({ text, hiddenNames, className }: MaskedTextProps) {
  const segments = applyHiddenNames(text, hiddenNames);

  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.isHidden ? (
          <span
            key={idx}
            className="inline-flex items-baseline gap-1 rounded-[6px] bg-[#5B2147]/8 px-1.5 py-0.5 text-[#2A1A24] align-baseline"
          >
            <span>{seg.text}</span>
            <span className="inline-block rounded-full border border-[#EADFE3] bg-white/80 px-1.5 py-0 text-[10px] font-medium leading-4 text-[#6B5560] select-none">
              hidden
            </span>
          </span>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </span>
  );
}
