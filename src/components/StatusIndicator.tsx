import { CheckCircle2, Circle, CircleDot } from 'lucide-react';
import { ElementStatus } from '../types/worklore';

interface StatusIndicatorProps {
  status: ElementStatus;
  compact?: boolean;
}

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  if (status === 'covered') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#658032] whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact && <span>Covered</span>}
      </span>
    );
  }

  if (status === 'estimate') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B7791F] whitespace-nowrap shrink-0">
        <CircleDot className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact && <span>Estimate</span>}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B5560] whitespace-nowrap shrink-0">
      <Circle className="h-3.5 w-3.5 shrink-0 text-[#A8999F]" aria-hidden="true" />
      {!compact && <span className="text-[#87757D]">Missing</span>}
    </span>
  );
}
