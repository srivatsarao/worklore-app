import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, User } from 'lucide-react';

interface HeaderProps {
  userEmail: string | null;
  activeScreen: string;
  onGoHome: () => void;
  onOpenSignIn: () => void;
  onGoExperiences: () => void;
  onSignOut: () => void;
}

export function Header({
  userEmail,
  activeScreen,
  onGoHome,
  onOpenSignIn,
  onGoExperiences,
  onSignOut,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-[#EADFE3] bg-[#FBF7F4]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
        <button
          type="button"
          onClick={onGoHome}
          className="font-display text-xl font-semibold tracking-tight text-[#2A1A24] transition-opacity duration-150 hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer rounded-[8px]"
        >
          Worklore
        </button>

        <div className="flex items-center gap-4 shrink-0">
          {!userEmail ? (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="rounded-[10px] border border-[#EADFE3] bg-white/80 px-3.5 py-1.5 text-sm font-medium text-[#2A1A24] transition-colors duration-150 hover:bg-[#FBF7F4] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onGoExperiences}
                className={`text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeScreen === 'experiences'
                    ? 'text-[#5B2147] underline decoration-[#5B2147] underline-offset-4'
                    : 'text-[#6B5560] hover:text-[#2A1A24]'
                }`}
              >
                Your experiences
              </button>

              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white/80 px-3 py-1.5 text-xs font-medium text-[#2A1A24] transition-colors hover:bg-[#FBF7F4] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <User className="h-3.5 w-3.5 text-[#6B5560]" aria-hidden="true" />
                  <span className="hidden max-w-[140px] truncate sm:inline">
                    {userEmail}
                  </span>
                  <ChevronDown
                    className="h-3.5 w-3.5 text-[#6B5560]"
                    aria-hidden="true"
                  />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 rounded-[12px] border border-[#EADFE3] bg-white p-1.5 shadow-[0_12px_32px_rgba(42,26,36,0.12)]"
                  >
                    <div className="border-b border-[#EADFE3] px-3 py-2">
                      <p className="text-[11px] text-[#6B5560]">Signed in as</p>
                      <p className="truncate text-xs font-medium text-[#2A1A24]">
                        {userEmail}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-xs font-medium text-[#2A1A24] transition-colors hover:bg-[#FBF7F4] cursor-pointer"
                    >
                      <LogOut
                        className="h-3.5 w-3.5 text-[#6B5560]"
                        aria-hidden="true"
                      />
                      <span>Sign out</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
