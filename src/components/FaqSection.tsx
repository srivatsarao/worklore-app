import { KeyboardEvent, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { SectionHeading } from './SectionHeading';

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "Is it safe to talk about work that's under NDA?",
    answer:
      "Worklore never asks for files or documents, only what you remember, in your own words. Names you list are replaced with their industry everywhere in your story, your bullets and anything sent to the AI. The list itself stays private to your account so new answers can be hidden too. Still, use your judgement: share outcomes and rough numbers, not confidential figures. If you're unsure, check your agreement.",
  },
  {
    question: 'Does the AI write my resume for me?',
    answer:
      "No. The AI asks questions and follow-ups; you supply the facts. Your bullets are built only from your answers, it never adds a number you didn't give, estimates are labelled, and you can edit every word.",
  },
  {
    question: "What if I don't remember the numbers?",
    answer:
      'That\'s normal, and it\'s why Worklore exists. Use "Estimate" for a rough figure or "Not sure" to move on. Follow-ups often bring back more than you expect, and anything still missing stays missing. Nothing is filled in for you.',
  },
  {
    question: 'Who can see my projects, and is my data used to train AI?',
    answer:
      "Only you. Saved projects are private to your account, and you can delete any project at any time. Your answers are processed by Google's Gemini through its paid API, which doesn't use them to train models. Our analytics never include what you type.",
  },
  {
    question: 'Do I need an account to try it?',
    answer:
      'No. Rebuild a project straight away. You only need an account when you want to save it, and your answers carry over when you sign in.',
  },
];

export function FaqSection() {
  const baseId = useId();
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleToggle = (index: number) => {
    setOpenIndex((prev) => (prev === index ? null : index));
  };

  const handleKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (index + 1) % FAQ_ITEMS.length;
      buttonRefs.current[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = (index - 1 + FAQ_ITEMS.length) % FAQ_ITEMS.length;
      buttonRefs.current[prev]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      buttonRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      buttonRefs.current[FAQ_ITEMS.length - 1]?.focus();
    }
  };

  return (
    <section
      id="faq"
      aria-labelledby={`${baseId}-heading`}
      className="bg-[#EFE6DA] py-[72px] md:py-[96px]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <SectionHeading
          id={`${baseId}-heading`}
          line1="Questions you might have."
          line2="Straight answers."
        />

        <div className="max-w-4xl divide-y divide-[#DDD1C5] border-y border-[#DDD1C5]">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const buttonId = `${baseId}-button-${idx}`;
            const panelId = `${baseId}-panel-${idx}`;

            return (
              <div key={item.question}>
                <h3>
                  <button
                    ref={(el) => {
                      buttonRefs.current[idx] = el;
                    }}
                    type="button"
                    id={buttonId}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => handleToggle(idx)}
                    onKeyDown={(e) => handleKeyDown(e, idx)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left transition-colors hover:text-[#5B2147] cursor-pointer"
                  >
                    <span className="font-display text-[20px] font-medium leading-snug text-[#2A1A24]">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[#6B5560] transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#5B2147]' : ''
                      }`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                </h3>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!isOpen}
                  className={isOpen ? 'pb-6 pr-8' : ''}
                >
                  <p className="text-[15px] leading-relaxed text-[#6B5560]">
                    {item.answer}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
