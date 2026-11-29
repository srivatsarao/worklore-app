import { CheckCircle2, Circle, CircleDot } from 'lucide-react';
import { ElementStatus } from '../types/worklore';

interface StatusIndicatorProps {
  status: ElementStatus | 'estimate';
  compact?: boolean;
}

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  if (status === 'covered') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F6627] whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact && <span>Covered</span>}
      </span>
    );
  }

  if (status === 'rough' || status === 'estimate') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A5A12] whitespace-nowrap shrink-0">
        <CircleDot
          className="h-3.5 w-3.5 shrink-0 text-[#B7791F]"
          aria-hidden="true"
        />
        {!compact && <span>Rough</span>}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7A6A72] whitespace-nowrap shrink-0">
      <Circle className="h-3.5 w-3.5 shrink-0 text-[#7A6A72]" aria-hidden="true" />
      {!compact && <span>Missing</span>}
    </span>
  );
}
