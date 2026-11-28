interface FooterProps {
  onOpenPrivacy: () => void;
}

export function Footer({ onOpenPrivacy }: FooterProps) {
  return (
    <footer className="mx-auto max-w-6xl px-4 sm:px-8">
      <div className="border-t border-[#EADFE3] py-8">
        <div className="flex flex-col items-start justify-between gap-3 text-sm text-[#6B5560] sm:flex-row sm:items-center">
          <span>Free during beta</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="underline decoration-[#EADFE3] underline-offset-4 transition-colors hover:text-[#2A1A24] hover:decoration-[#2A1A24] cursor-pointer"
            >
              Privacy
            </button>
            <span aria-hidden="true" className="text-[#A8999F]">
              ·
            </span>
            <span>© Worklore</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
