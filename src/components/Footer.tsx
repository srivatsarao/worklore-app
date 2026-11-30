import type { MouseEvent } from 'react';

interface FooterProps {
  onOpenPrivacy: () => void;
  onGoToSection: (sectionId: string) => void;
  isSignedIn: boolean;
  hasDraft: boolean;
  onStartNew: () => void;
  onResumeDraft: () => void;
  onOpenSignIn: () => void;
  onGoExperiences: () => void;
  variant?: 'full' | 'compact';
}

const PRODUCT_LINKS = [
  { id: 'how-it-works', label: 'How it works' },
  { id: 'features', label: 'Features' },
  { id: 'interview', label: 'Forgotten details' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'faq', label: 'FAQ' },
];

const linkClass =
  'text-left text-[#D9C3D0] transition-colors hover:text-[#FBF7F4] focus-visible:text-[#FBF7F4] cursor-pointer';

const headingClass = 'text-sm font-medium text-[#FBF7F4]';

export function Footer({
  onOpenPrivacy,
  onGoToSection,
  isSignedIn,
  hasDraft,
  onStartNew,
  onResumeDraft,
  onOpenSignIn,
  onGoExperiences,
  variant = 'full',
}: FooterProps) {
  const handleSectionClick = (
    event: MouseEvent<HTMLAnchorElement>,
    sectionId: string,
  ) => {
    event.preventDefault();
    onGoToSection(sectionId);
  };

  if (variant === 'compact') {
    return (
      <footer className="w-full border-t border-[#EADFE3] bg-[#FBF7F4]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 text-xs text-[#6B5560] sm:px-8">
          <p>© 2026 Worklore</p>
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="underline decoration-[#D9C3D0] underline-offset-4 transition-colors hover:text-[#2A1A24] hover:decoration-[#8E3870] cursor-pointer"
          >
            Privacy
          </button>
        </div>
      </footer>
    );
  }

  return (
    <footer className="w-full bg-[#1E0816] text-[#D9C3D0]">
      <div className="mx-auto max-w-6xl px-4 pt-14 pb-8 sm:px-8 md:pt-16">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-12 md:gap-x-8">
          {/* Brand */}
          <div className="col-span-2 md:col-span-4">
            <p className="font-display text-2xl font-semibold tracking-tight text-[#FBF7F4]">
              Worklore
            </p>
            <p className="mt-4 max-w-xs text-[15px] leading-relaxed">
              Recover the results, decisions and story behind your past work,
              in your own words.
            </p>
          </div>

          {/* Product */}
          <nav aria-label="Product" className="md:col-span-3 md:col-start-5 lg:col-span-2 lg:col-start-6">
            <p className={headingClass}>Product</p>
            <ul className="mt-4 space-y-3 text-[15px]">
              {PRODUCT_LINKS.map((link) => (
                <li key={link.id}>
                  <a
                    href={`#${link.id}`}
                    onClick={(event) => handleSectionClick(event, link.id)}
                    className={linkClass}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Account */}
          <nav aria-label="Account" className="md:col-span-2">
            <p className={headingClass}>Account</p>
            <ul className="mt-4 space-y-3 text-[15px]">
              <li>
                <button
                  type="button"
                  onClick={hasDraft ? onResumeDraft : onStartNew}
                  className={linkClass}
                >
                  {hasDraft ? 'Continue your draft' : 'Rebuild a project'}
                </button>
              </li>
              <li>
                {isSignedIn ? (
                  <button
                    type="button"
                    onClick={onGoExperiences}
                    className={linkClass}
                  >
                    Your experiences
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenSignIn}
                    className={linkClass}
                  >
                    Sign in
                  </button>
                )}
              </li>
            </ul>
          </nav>

          {/* Privacy */}
          <div className="col-span-2 md:col-span-3">
            <p className={headingClass}>Your work stays yours</p>
            <p className="mt-4 text-[15px] leading-relaxed">
              Company and client names you hide are swapped out before your
              answers reach the AI. Saved projects are visible only to you.
            </p>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="mt-3 text-[15px] text-[#FBF7F4] underline decoration-[#8E3870] underline-offset-4 transition-colors hover:decoration-[#FBF7F4] cursor-pointer"
            >
              Privacy details
            </button>
          </div>
        </div>

        <div className="mt-12 border-t border-[#FBF7F4]/10 pt-6 text-sm text-[#D9C3D0]/80">
          <p>© 2026 Worklore · Free during beta</p>
        </div>
      </div>
    </footer>
  );
}
