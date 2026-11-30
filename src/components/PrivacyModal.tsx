import { X } from 'lucide-react';

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyModal({ open, onClose }: PrivacyModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1A24]/35 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-lg rounded-[12px] border border-[#EADFE3] bg-white p-6 sm:p-7 shadow-[0_20px_50px_rgba(42,26,36,0.16)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close privacy details"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <h2
          id="privacy-dialog-title"
          className="font-display text-2xl font-medium text-[#2A1A24]"
        >
          Your privacy on Worklore
        </h2>

        <div className="mt-4 space-y-3.5 text-sm leading-relaxed text-[#6B5560]">
          <p>
            <strong className="font-medium text-[#2A1A24]">
              Only your answers and bullets are stored.
            </strong>{' '}
            When you sign in and save a project, Worklore stores only the
            project name, your role, your story answers, Story strength
            statuses, and the resume bullets you build.
          </p>
          <p>
            <strong className="font-medium text-[#2A1A24]">
              Client and company names stay hidden.
            </strong>{' '}
            Any names you add under “Names to hide” are replaced before your
            answers are displayed, exported, or sent for optional wording help.
          </p>
          <p>
            <strong className="font-medium text-[#2A1A24]">
              You can delete anything at any time.
            </strong>{' '}
            Every saved project is accessible only to your signed-in account,
            and you can permanently delete any experience from “Your
            experiences” with one confirmation. If you join the Pro waitlist,
            we store only your email address to notify you at launch.
          </p>
          <p>
            <strong className="font-medium text-[#2A1A24]">
              Speaking instead of typing is optional.
            </strong>{' '}
            If you use the microphone button, your browser turns speech into
            text (in Chrome, this is processed by Google). Worklore receives
            only the text, never the audio.
          </p>
          <p>
            We use PostHog (EU) for anonymous usage analytics. It never records
            what you type.
          </p>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[10px] bg-[#5B2147] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
