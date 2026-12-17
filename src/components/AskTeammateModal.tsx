import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, X } from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { ElementKey } from '../types/worklore';

interface AskTeammateModalProps {
  elementKey: ElementKey;
  elementLabel: string;
  /** Project title with hidden names already applied. */
  projectTitle: string;
  /** The user's rough answer for this part, names hidden, if any. */
  roughAnswer: string;
  onClose: () => void;
  onAddReply: (reply: string, who: string) => void;
}

const ASK_BY_ELEMENT: Record<ElementKey, string> = {
  goal: 'Do you remember what it was meant to achieve, or who asked for it?',
  problem: 'Do you remember what wasn’t working before we started, and how we knew?',
  role: 'How would you describe what I owned on it? I want to get it right, not overstate it.',
  decisions:
    'Do you remember why we went the way we did, and what the other options were?',
  actions: 'Do you remember the main things I worked on?',
  result:
    'Do you remember what changed after it went live? Even a rough number or a before-and-after helps.',
};

export function buildTeammateMessage(
  key: ElementKey,
  projectTitle: string,
  roughAnswer: string,
): string {
  const project = projectTitle.trim() ? `the ${projectTitle.trim()} project` : 'a project we worked on';
  const rough = roughAnswer.trim();
  const roughLine = rough
    ? ` I’ve got “${rough.length > 120 ? `${rough.slice(0, 117).trimEnd()}…` : rough}” but I’m not sure that’s right.`
    : '';
  return `Hi! Random one: I’m updating my resume and trying to remember ${project}. ${ASK_BY_ELEMENT[key]}${roughLine} No worries if you don’t remember!`;
}

export function AskTeammateModal({
  elementKey,
  elementLabel,
  projectTitle,
  roughAnswer,
  onClose,
  onAddReply,
}: AskTeammateModalProps) {
  const [message, setMessage] = useState(() =>
    buildTeammateMessage(elementKey, projectTitle, roughAnswer),
  );
  const [copied, setCopied] = useState(false);
  const [reply, setReply] = useState('');
  const [who, setWho] = useState('');
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    trackEvent('ask_teammate_opened', { element: elementKey });
    dialogRef.current?.focus();
  }, [elementKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copyMessage = async (): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      return true;
    } catch {
      return false;
    }
  };

  const handleCopy = async () => {
    if (await copyMessage()) {
      trackEvent('ask_teammate_sent', { element: elementKey, channel: 'copy' });
    }
  };

  const handleWhatsApp = () => {
    trackEvent('ask_teammate_sent', { element: elementKey, channel: 'whatsapp' });
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
  };

  const handleLinkedIn = async () => {
    await copyMessage();
    trackEvent('ask_teammate_sent', { element: elementKey, channel: 'linkedin' });
    window.open('https://www.linkedin.com/messaging/', '_blank', 'noopener');
  };

  const canAdd = reply.trim().length > 0;

  // Portal to <body> so page sections with their own stacking (e.g. the
  // footer) can never sit on top of the dialog.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A1A24]/35 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ask-teammate-title"
        tabIndex={-1}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[16px] border border-[#EADFE3] bg-white p-5 shadow-[0_20px_50px_rgba(42,26,36,0.16)] focus:outline-none sm:rounded-[12px] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#6B5560]">{elementLabel}</p>
            <h2
              id="ask-teammate-title"
              className="mt-0.5 font-display text-xl font-medium text-[#2A1A24]"
            >
              Ask someone who was there
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6B5560] hover:bg-[#FBF7F4] hover:text-[#2A1A24] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-[#6B5560]">
          A teammate, manager or client often remembers the detail you’ve lost.
          Send them one short question.
        </p>

        <label htmlFor="ask-teammate-message" className="mt-4 block text-xs font-medium text-[#2A1A24]">
          Your message (edit it however you like)
        </label>
        <textarea
          id="ask-teammate-message"
          rows={6}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4]/60 px-3 py-2 text-sm leading-relaxed text-[#2A1A24] focus:border-[#5B2147] focus:bg-white"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#5B2147] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#4A1A3A] cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : 'Copy message'}</span>
          </button>
          <button
            type="button"
            onClick={handleWhatsApp}
            className="rounded-[10px] border border-[#EADFE3] bg-white px-3.5 py-2 text-xs font-medium text-[#2A1A24] hover:bg-[#FBF7F4] cursor-pointer"
          >
            Open in WhatsApp
          </button>
          <button
            type="button"
            onClick={handleLinkedIn}
            className="rounded-[10px] border border-[#EADFE3] bg-white px-3.5 py-2 text-xs font-medium text-[#2A1A24] hover:bg-[#FBF7F4] cursor-pointer"
          >
            Copy and open LinkedIn
          </button>
        </div>

        <div className="mt-5 border-t border-[#EADFE3] pt-4">
          <p className="text-sm font-medium text-[#2A1A24]">When they reply</p>
          <p className="mt-0.5 text-xs leading-relaxed text-[#6B5560]">
            Paste what they said. It goes into your story, credited to them, and
            your bullets can use it.
          </p>
          <label htmlFor="ask-teammate-reply" className="sr-only">
            What they said
          </label>
          <textarea
            id="ask-teammate-reply"
            rows={3}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="e.g. It was around 150 tickets a week before, and about 40 after."
            className="mt-2 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3 py-2 text-sm leading-relaxed text-[#2A1A24] placeholder:text-[#7A6A72] focus:border-[#5B2147]"
          />
          <label htmlFor="ask-teammate-who" className="mt-2 block text-xs font-medium text-[#2A1A24]">
            Who said it? <span className="font-normal text-[#6B5560]">Their role, not their name</span>
          </label>
          <input
            id="ask-teammate-who"
            type="text"
            value={who}
            onChange={(e) => setWho(e.target.value)}
            placeholder="e.g. support lead"
            className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3 py-2 text-sm text-[#2A1A24] placeholder:text-[#7A6A72] focus:border-[#5B2147]"
          />
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              disabled={!canAdd}
              onClick={() => {
                trackEvent('ask_teammate_answer_added', { element: elementKey });
                onAddReply(reply.trim(), who.trim());
              }}
              className="rounded-[10px] bg-[#5B2147] px-4 py-2 text-xs font-medium text-white hover:bg-[#4A1A3A] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              Add to my story
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
