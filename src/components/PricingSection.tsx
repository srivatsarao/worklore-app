import { FormEvent, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { joinProWaitlist } from '../utils/experienceStorage';

interface PricingSectionProps {
  onStartNew: () => void;
}

export function PricingSection({ onStartNew }: PricingSectionProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleWaitlistSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setError(null);
    setSubmitting(true);
    try {
      const { alreadyJoined } = await joinProWaitlist(email, 'pricing_pro');
      if (!alreadyJoined) {
        trackEvent('waitlist_joined');
      }
      setSuccessMessage(
        alreadyJoined
          ? "You're already on the list."
          : "You're on the Pro waitlist. We'll email you when early access opens.",
      );
      setEmail('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not join the waitlist right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="bg-[#FBF7F4] py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="max-w-2xl">
          <h2
            id="pricing-heading"
            className="font-display text-2xl font-medium text-[#2A1A24] sm:text-3xl"
          >
            Simple pricing
          </h2>
          <p className="mt-2.5 text-base leading-relaxed text-[#6B5560]">
            Start rebuilding your projects for free. Join the Pro waitlist if
            you want early access when paid features launch.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Free Card on Paper */}
          <div className="flex flex-col justify-between rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4] p-6 sm:p-8">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-2xl font-medium text-[#2A1A24]">
                  Free
                </h3>
                <span className="text-xs font-medium text-[#6B5560]">
                  Up to 2 projects
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#6B5560]">
                Free forever. Up to 2 projects.
              </p>

              <ul className="mt-6 space-y-3 border-t border-[#EADFE3] pt-6 text-sm text-[#2A1A24]">
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8E3870]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Story strength</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8E3870]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>3 bullets per project</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8E3870]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Save and copy</span>
                </li>
              </ul>
            </div>

            <div className="mt-8">
              <button
                type="button"
                onClick={onStartNew}
                className="inline-flex items-center gap-2 rounded-full bg-[#5B2147] px-6 py-3 text-sm font-medium text-[#FBF7F4] transition-colors duration-150 hover:bg-[#4A1A3A] whitespace-nowrap cursor-pointer"
              >
                <span>Rebuild a project</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Pro Card in Plum #5B2147 with paper text and paper button */}
          <div className="flex flex-col justify-between rounded-[16px] border border-[#4A1A3A] bg-[#5B2147] p-6 text-[#FBF7F4] sm:p-8">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-2xl font-medium text-[#FBF7F4]">
                  Pro
                </h3>
                <span className="text-xs font-medium text-[#C5F666]">
                  Early 2027
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#D9C3D0]">
                Paid plan, launching early 2027.
              </p>

              <ul className="mt-6 space-y-3 border-t border-[#D9C3D0]/20 pt-6 text-sm text-[#FBF7F4]">
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#C5F666]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Unlimited projects</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#C5F666]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Add new work as it happens</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#C5F666]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Case study and interview-answer outlines</span>
                </li>
              </ul>
            </div>

            <div className="mt-8">
              {successMessage ? (
                <div
                  role="status"
                  className="rounded-[12px] border border-[#D9C3D0]/30 bg-[#2D0C21]/45 px-4 py-3 text-sm text-[#FBF7F4]"
                >
                  {successMessage}
                </div>
              ) : (
                <form
                  onSubmit={(e) => void handleWaitlistSubmit(e)}
                  className="space-y-2.5"
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <label htmlFor="pricing-waitlist-email" className="sr-only">
                      Email address for Pro waitlist
                    </label>
                    <input
                      id="pricing-waitlist-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="min-w-0 flex-1 rounded-full border border-[#D9C3D0]/40 bg-[#FBF7F4] px-4 py-2.5 text-sm text-[#2A1A24] placeholder:text-[#6B5560] focus:border-[#C5F666]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-full bg-[#FBF7F4] px-5 py-2.5 text-sm font-medium text-[#2D0C21] transition-colors duration-150 hover:bg-[#EFE6DA] disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {submitting ? 'Joining…' : 'Join the waitlist'}
                    </button>
                  </div>
                  {error && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-[#EDB2D4]"
                    >
                      {error}
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Pricing reassurance & cohort licences */}
        <div className="mt-8 space-y-2 text-sm leading-relaxed text-[#6B5560]">
          <p>
            Your free projects stay free. Pro is optional and paid, and early
            waitlist members get a launch discount.
          </p>
          <p>
            Running a bootcamp or career programme?{' '}
            <a
              href="mailto:hello@worklore.app?subject=Cohort%20licences%20for%20Worklore"
              className="font-medium text-[#5B2147] underline decoration-[#EADFE3] underline-offset-4 transition-colors hover:text-[#8E3870] hover:decoration-[#8E3870]"
            >
              Talk to us about cohort licences.
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
