interface FooterProps {
  onOpenPrivacy: () => void;
}

export function Footer({ onOpenPrivacy }: FooterProps) {
  return (
    <footer className="w-full bg-[#1E0816] text-[#D9C3D0]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <div className="flex flex-col items-start justify-between gap-3 text-sm sm:flex-row sm:items-center">
          <span>Free during beta</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="text-[#D9C3D0] underline decoration-[#8E3870]/60 underline-offset-4 transition-colors hover:text-[#FBF7F4] hover:decoration-[#FBF7F4] cursor-pointer"
            >
              Privacy
            </button>
            <span aria-hidden="true" className="text-[#D9C3D0]/50">
              ·
            </span>
            <span>© Worklore</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
