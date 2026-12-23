import { useRef, useState } from 'react';
import { Check, Copy, MessageSquareText, RotateCcw } from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { HiddenNameRule } from '../types/worklore';
import { validateInterviewAnswer } from '../utils/workloreEngine';

interface InterviewAnswerPart {
  label: string;
  text: string;
  source: string;
}

interface InterviewAnswerItem {
  question: string;
  answer: string;
  sources: string[];
  parts?: InterviewAnswerPart[];
}

interface InterviewAnswersProps {
  /** Builds the masked request body and the text every answer is checked against. */
  buildRequest: () => { body: string; corpus: string };
  mask: (text: string) => string;
  hiddenNames: HiddenNameRule[];
  disabled?: boolean;
}

// How a part's source reads after "from"
const SOURCE_PHRASES: Record<string, string> = {
  goal: 'your goal',
  problem: 'the problem',
  role: 'your role',
  decisions: 'your decisions',
  what_you_did: 'what you did',
  actions: 'what you did',
  result: 'the result',
  notes: 'your notes',
};

type Phase = 'idle' | 'loading' | 'done' | 'error';

export function InterviewAnswers({
  buildRequest,
  mask,
  hiddenNames,
  disabled = false,
}: InterviewAnswersProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [items, setItems] = useState<InterviewAnswerItem[]>([]);
  const [rejected, setRejected] = useState(0);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const inFlightRef = useRef(false);

  const fetchOnce = async (body: string): Promise<InterviewAnswerItem[]> => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch('/api/interview-answers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as { answers?: InterviewAnswerItem[] };
      return Array.isArray(data.answers) ? data.answers : [];
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  const generate = async () => {
    if (inFlightRef.current || disabled) return;
    inFlightRef.current = true;
    // Count the first tap (and retries after an error), not "write them again"
    if (phase !== 'done') trackEvent('interview_answers_tapped');
    setPhase('loading');
    setCopiedIndex(null);

    const { body, corpus } = buildRequest();
    let kept: InterviewAnswerItem[] = [];
    let droppedCount = 0;

    try {
      for (let attempt = 0; attempt < 2 && kept.length === 0; attempt += 1) {
        const raw = await fetchOnce(body);
        droppedCount = 0;
        kept = raw.filter((item) => {
          const check = validateInterviewAnswer(item.answer, corpus, hiddenNames);
          if (!check.valid) droppedCount += 1;
          return check.valid;
        });
      }

      if (kept.length === 0) {
        trackEvent('interview_answers_failed', { reason: 'all_rejected' });
        setPhase('error');
        return;
      }

      setItems(
        kept.map((item) => ({
          question: mask(item.question),
          answer: mask(item.answer),
          sources: item.sources,
          parts: Array.isArray(item.parts)
            ? item.parts.map((part) => ({ ...part, text: mask(part.text) }))
            : undefined,
        })),
      );
      setRejected(droppedCount);
      setPhase('done');
      trackEvent('interview_answers_generated', {
        count: kept.length,
        rejected: droppedCount,
      });
    } catch (err) {
      const reason =
        err instanceof DOMException && err.name === 'AbortError'
          ? 'timeout'
          : err instanceof Error && err.message === 'HTTP 504'
            ? 'timeout'
            : err instanceof Error && err.message === 'HTTP 429'
              ? 'rate_limit'
              : 'error';
      trackEvent('interview_answers_failed', { reason });
      setPhase('error');
    } finally {
      inFlightRef.current = false;
    }
  };

  const copyAnswer = async (index: number) => {
    const item = items[index];
    if (!item) return;
    try {
      await navigator.clipboard.writeText(`${item.question}\n\n${item.answer}`);
      setCopiedIndex(index);
      trackEvent('interview_answer_copied', { index: index + 1 });
      window.setTimeout(() => setCopiedIndex(null), 2000);
    } catch {
      // Clipboard can be blocked; the text stays selectable
    }
  };

  return (
    <section
      id="interview-answers"
      aria-labelledby="interview-answers-title"
      className="scroll-mt-20 rounded-[16px] bg-[#5B2147] p-5 text-white shadow-[0_16px_40px_rgba(45,12,33,0.18)] sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-[32rem]">
          <h3
            id="interview-answers-title"
            className="font-display text-2xl font-medium text-white"
          >
            Get ready for the interview
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-[#F1E4EB]">
            The same story, as answers you can say out loud. Built only from what
            you told Worklore.
          </p>
        </div>

        {phase !== 'done' && (
          <button
            type="button"
            onClick={generate}
            disabled={disabled || phase === 'loading'}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#C5F666] px-5 py-3 text-sm font-semibold text-[#2D0C21] transition-colors hover:bg-[#B5E84F] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            <span>
              {phase === 'loading'
                ? 'Writing your answers…'
                : phase === 'error'
                  ? 'Try again'
                  : 'Turn this into 3 interview answers'}
            </span>
          </button>
        )}
      </div>

      {phase === 'error' && (
        <p role="alert" className="mt-4 text-sm text-[#F1E4EB]">
          Couldn’t write answers that stick to your own details this time. Try
          again, or add more to your answers first.
        </p>
      )}

      {phase === 'done' && (
        <div className="mt-5 space-y-4" aria-live="polite">
          {items.map((item, index) => (
            <article
              key={`${index}-${item.question}`}
              className="rounded-[12px] bg-[#FBF7F4] p-4 text-[#2A1A24] sm:p-5"
            >
              <p className="text-xs font-medium text-[#6B5560]">
                Question {index + 1}
              </p>
              <h4 className="mt-1 font-display text-lg leading-snug text-[#2A1A24]">
                {item.question}
              </h4>
              {item.parts && item.parts.length > 0 ? (
                <dl className="mt-3 space-y-3">
                  {item.parts.map((part) => (
                    <div key={part.label}>
                      <dt className="flex flex-wrap items-baseline gap-x-2 text-xs">
                        <span className="font-medium text-[#5B2147]">{part.label}</span>
                        {SOURCE_PHRASES[part.source] && (
                          <span className="text-[#6B5560]">
                            from {SOURCE_PHRASES[part.source]}
                          </span>
                        )}
                      </dt>
                      <dd className="mt-0.5 text-[15px] leading-relaxed text-[#2A1A24]">
                        {part.text}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-[#2A1A24]">
                  {item.answer}
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => copyAnswer(index)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-3 py-1.5 text-xs font-medium text-[#2A1A24] transition-colors hover:bg-[#FBF7F4] cursor-pointer"
                >
                  {copiedIndex === index ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#5B2147]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#6B5560]" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-relaxed text-[#F1E4EB]">
              {rejected > 0
                ? `${rejected === 1 ? '1 answer was' : `${rejected} answers were`} left out because ${rejected === 1 ? 'it' : 'they'} used a detail you didn’t give. `
                : ''}
              Practise saying these in your own words.
            </p>
            <button
              type="button"
              onClick={generate}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#F1E4EB] transition-colors hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Write them again</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
