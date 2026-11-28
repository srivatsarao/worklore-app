import { Send } from 'lucide-react';
import { ElementStatus } from '../types/worklore';
import { BrowserWindow } from './BrowserWindow';
import { StatusIndicator } from './StatusIndicator';

const STORY_STRENGTH_ROWS: { label: string; status: ElementStatus }[] = [
  { label: 'Goal', status: 'covered' },
  { label: 'Problem', status: 'covered' },
  { label: 'Your role', status: 'covered' },
  { label: 'Decisions', status: 'covered' },
  { label: 'What you did', status: 'missing' },
  { label: 'Result', status: 'estimate' },
];

export function HeroPreview() {
  return (
    <div
      aria-label="Static preview of the Worklore interview screen for Loan application status tracker, showing an answer with Result recovered and a Story strength of 5 of 6."
      className="pointer-events-none select-none w-full"
    >
      <BrowserWindow className="w-full">
        {/* App Project Subheader (72px height on desktop for deterministic crop alignment) */}
        <div className="flex items-center justify-between border-b border-[#EADFE3] px-5 py-3.5 lg:h-[72px] lg:py-0 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[#2A1A24] sm:text-[15px]">
              Loan application status tracker
            </p>
            <p className="truncate text-xs text-[#6B5560]">
              Software engineering intern
            </p>
          </div>
          <span className="rounded-full border border-[#EADFE3] bg-white px-3 py-1 text-xs font-medium text-[#6B5560] whitespace-nowrap shrink-0">
            Project details
          </span>
        </div>

        {/* Static Interview Workspace + Story Strength Panel */}
        <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-12 sm:p-6 lg:pt-7 lg:pb-6">
          {/* Left: Conversational Interview */}
          <div className="flex flex-col justify-between sm:col-span-7">
            <div className="space-y-5">
              {/* Interviewer question */}
              <div>
                <p className="mb-1.5 text-xs font-medium text-[#6B5560]">
                  Result
                </p>
                <p className="font-display text-[19px] leading-[1.35] text-[#2A1A24] sm:text-[21px]">
                  What changed after it went live? A rough number or a
                  before-and-after works.
                </p>
              </div>

              {/* User answer with "Result recovered" highlight */}
              <div className="flex flex-col items-end gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E3870]">
                  Result recovered
                </span>
                <div className="ml-4 rounded-[18px] border border-[#8E3870]/30 bg-[#F9E8F2] px-4 py-3.5 text-[15px] leading-relaxed text-[#2A1A24] shadow-[0_2px_10px_rgba(142,56,112,0.08)]">
                  Tickets dropped from about 150 to about 40 a week within 2
                  months.
                </div>
              </div>

              {/* Quick-reply chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="rounded-full border border-[#EADFE3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6B5560]">
                  Not sure
                </span>
                <span className="rounded-full border border-[#B7791F] bg-[#B7791F]/10 px-3.5 py-1.5 text-xs font-medium text-[#B7791F]">
                  Estimate
                </span>
                <span className="rounded-full border border-[#EADFE3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6B5560]">
                  Skip
                </span>
              </div>
            </div>

            {/* Bottom Answer Composer (sits below the 520px aubergine cut on desktop) */}
            <div className="mt-10 rounded-[24px] border border-[#EADFE3] bg-white px-4 py-3 shadow-[0_8px_24px_rgba(42,26,36,0.05)] lg:mt-24">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate text-sm text-[#A8999F]">
                  Add a follow-up detail or rough number...
                </span>
                <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#EADFE3] px-4 text-xs font-medium text-[#6B5560] shrink-0">
                  <span>Send</span>
                  <Send className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>

          {/* Right: Story Strength Panel — fixed vertical rhythm so cut sits cleanly between row 5 and row 6 */}
          <div className="rounded-[14px] border border-[#EADFE3] bg-[#EFE6DA]/45 px-4 py-5 xl:px-5 sm:col-span-5">
            <div className="flex h-[28px] items-baseline justify-between gap-2">
              <span className="font-display text-base font-medium text-[#2A1A24]">
                Story strength
              </span>
              <span className="font-display text-lg font-medium text-[#2A1A24] tabular-nums">
                5 of 6
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EADFE3]">
              <div className="accent-gradient h-full w-5/6 rounded-full" />
            </div>

            <ul className="mt-4 divide-y divide-[#EADFE3]/60 text-[13px]">
              {STORY_STRENGTH_ROWS.map((row) => (
                <li
                  key={row.label}
                  className="flex h-[60px] items-center justify-between gap-2"
                >
                  <span className="text-[#2A1A24]">{row.label}</span>
                  <StatusIndicator status={row.status} />
                </li>
              ))}
            </ul>

            <p className="mt-3.5 border-t border-[#EADFE3] pt-3 text-xs text-[#6B5560]">
              <span className="font-medium text-[#2A1A24]">Missing:</span> What
              you did
            </p>

            <div className="mt-5 rounded-full bg-[#5B2147] px-4 py-2.5 text-center text-xs font-medium text-[#FBF7F4]">
              I&apos;m done, show my bullets
            </div>
          </div>
        </div>
      </BrowserWindow>
    </div>
  );
}
