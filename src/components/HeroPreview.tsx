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
  { label: 'Result', status: 'rough' },
];

export function HeroMobilePreview() {
  return (
    <div
      aria-label="Preview of the Worklore interview screen showing a Result question, a recovered result answer, and Story strength at 5 of 6."
      className="pointer-events-none select-none w-full rounded-[16px] border border-[#E2D6DC] bg-white p-5 shadow-[0_16px_32px_-12px_rgba(45,12,33,0.2)]"
    >
      {/* 1. Interviewer question */}
      <div>
        <p className="text-xs font-medium text-[#6B5560]">Result</p>
        <p className="mt-1 font-display text-[19px] leading-[1.35] text-[#2A1A24]">
          What changed after it went live? A rough number or a before-and-after
          works.
        </p>
      </div>

      {/* 2. User answer with "Result recovered" label */}
      <div className="mt-4 flex flex-col items-end gap-1.5">
        <span className="text-xs font-medium text-[#8E3870]">
          Result recovered
        </span>
        <div className="ml-3 rounded-[16px] border border-[#8E3870]/30 bg-[#F9E8F2] px-4 py-3 text-[15px] leading-relaxed text-[#2A1A24] shadow-[0_2px_10px_rgba(142,56,112,0.08)]">
          Tickets dropped from about 150 to about 40 a week within 2 months.
        </div>
      </div>

      {/* 3. Compact Story strength row */}
      <div className="mt-5 border-t border-[#EADFE3] pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-[15px] font-medium text-[#2A1A24]">
            Story strength
          </span>
          <span className="font-display text-[15px] font-medium text-[#2A1A24] tabular-nums">
            5 of 6
          </span>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EADFE3]">
          <div className="accent-gradient h-full w-5/6 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function HeroPreview() {
  return (
    <div
      aria-label="Static preview of the Worklore interview screen for Loan application status tracker, showing an answer with Result recovered and a Story strength of 5 of 6."
      className="pointer-events-none select-none w-full"
    >
      <BrowserWindow className="w-full" designWidth={610}>
        {/* App Project Subheader — fixed 610px design layout */}
        <div className="flex h-[72px] items-center justify-between border-b border-[#EADFE3] px-5">
          <div className="min-w-0">
            <p className="truncate text-[15px] font-medium text-[#2A1A24]">
              Loan application status tracker
            </p>
            <p className="truncate text-xs text-[#6B5560]">
              Software engineering intern
            </p>
          </div>
          <span className="rounded-full border border-[#EADFE3] bg-white px-3.5 py-1 text-xs font-medium text-[#6B5560] whitespace-nowrap shrink-0">
            Project details
          </span>
        </div>

        {/* Fixed Two-Column Workspace at 610px Design Width — ends 32px (scaled) below composer & Story strength card */}
        <div className="grid grid-cols-[minmax(0,1fr)_240px] gap-5 px-5 pt-7 pb-[35px]">
          {/* Left: Conversational Interview */}
          <div className="flex min-w-0 flex-col justify-between">
            <div className="space-y-5">
              {/* Interviewer question */}
              <div>
                <p className="mb-1.5 text-xs font-medium text-[#6B5560]">
                  Result
                </p>
                <p className="font-display text-[20px] leading-[1.35] text-[#2A1A24]">
                  What changed after it went live? A rough number or a
                  before-and-after works.
                </p>
              </div>

              {/* User answer with "Result recovered" highlight */}
              <div className="flex flex-col items-end gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E3870] whitespace-nowrap">
                  Result recovered
                </span>
                <div className="ml-3 rounded-[18px] border border-[#8E3870]/30 bg-[#F9E8F2] px-4 py-3.5 text-[14px] leading-relaxed text-[#2A1A24] shadow-[0_2px_10px_rgba(142,56,112,0.08)]">
                  Tickets dropped from about 150 to about 40 a week within 2
                  months.
                </div>
              </div>

              {/* Quick-reply chips — neutral style matching real interview screen */}
              <div className="flex items-center gap-2 pt-1">
                <span className="rounded-full border border-[#9C8A93] bg-white px-3 py-1.5 text-xs font-medium text-[#3D2C36] whitespace-nowrap">
                  Not sure
                </span>
                <span className="rounded-full border border-[#9C8A93] bg-white px-3 py-1.5 text-xs font-medium text-[#3D2C36] whitespace-nowrap">
                  Rough number
                </span>
                <span className="rounded-full border border-[#9C8A93] bg-white px-3 py-1.5 text-xs font-medium text-[#3D2C36] whitespace-nowrap">
                  Skip
                </span>
              </div>
            </div>

            {/* Bottom Answer Composer */}
            <div className="mt-16 rounded-[24px] border border-[#EADFE3] bg-white px-3.5 py-2.5 shadow-[0_8px_24px_rgba(42,26,36,0.05)]">
              <div className="flex items-center justify-between gap-2.5">
                <span className="truncate text-[13px] text-[#7A6A72]">
                  Add a follow-up detail or rough number...
                </span>
                <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#EFE6EA] px-3.5 text-xs font-medium text-[#7A6A72] shrink-0 whitespace-nowrap">
                  <span>Send</span>
                  <Send className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>

          {/* Right: Story Strength Panel — fixed width, zero wrapping */}
          <div className="w-[240px] shrink-0 rounded-[14px] border border-[#EADFE3] bg-[#FBF7F4] px-4 py-5">
            <div className="flex h-[28px] items-baseline justify-between gap-2 whitespace-nowrap">
              <span className="font-display text-base font-medium text-[#2A1A24] whitespace-nowrap">
                Story strength
              </span>
              <span className="font-display text-lg font-medium text-[#2A1A24] tabular-nums whitespace-nowrap">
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
                  className="flex h-[56px] items-center justify-between gap-2 whitespace-nowrap"
                >
                  <span className="text-[#2A1A24] whitespace-nowrap">
                    {row.label}
                  </span>
                  <StatusIndicator status={row.status} />
                </li>
              ))}
            </ul>

            <div className="mt-5 rounded-full bg-[#5B2147] px-3 py-2.5 text-center text-xs font-medium text-[#FBF7F4] whitespace-nowrap">
              I&apos;m done, show my bullets
            </div>
          </div>
        </div>
      </BrowserWindow>
    </div>
  );
}
