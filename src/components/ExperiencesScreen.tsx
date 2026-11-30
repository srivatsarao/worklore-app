import { FormEvent, useState } from 'react';
import { ArrowRight, Check, Copy, Plus, Trash2 } from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { SavedExperienceRecord } from '../types/worklore';
import { joinProWaitlist } from '../utils/experienceStorage';
import { composeBulletParts } from '../utils/workloreEngine';

interface ExperiencesScreenProps {
  experiences: SavedExperienceRecord[];
  userEmail: string | null;
  loading: boolean;
  error: string | null;
  onAddExperience: () => void;
  onContinueExperience: (record: SavedExperienceRecord) => void;
  onDeleteExperience: (id: string) => Promise<void>;
}

export function ExperiencesScreen({
  experiences,
  userEmail,
  loading,
  error,
  onAddExperience,
  onContinueExperience,
  onDeleteExperience,
}: ExperiencesScreenProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [showThirdProjectNote, setShowThirdProjectNote] = useState(false);
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitlistEmail, setWaitlistEmail] = useState(userEmail ?? '');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistSuccessMessage, setWaitlistSuccessMessage] = useState<
    string | null
  >(null);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);

  const freeUsedCount = Math.min(experiences.length, 2);
  const hasReachedFreeLimit = experiences.length >= 2;
  const hasThreeOrMore = experiences.length >= 3;

  const handleCopyBullets = async (record: SavedExperienceRecord) => {
    const activeBullets = (record.bullets ?? []).filter((b) => b.isActive);
    const lines = activeBullets
      .map((b) => composeBulletParts(b, record.hidden_names ?? []))
      .filter((c) => c.hasContent)
      .map((c) => `• ${c.copyText}`);

    if (lines.length === 0) return;

    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedId(record.id);
    trackEvent('bullets_copied');
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === record.id ? null : prev));
    }, 2500);
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteExperience(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddClick = () => {
    if (hasReachedFreeLimit && !showThirdProjectNote && !hasThreeOrMore) {
      setShowThirdProjectNote(true);
      return;
    }
    onAddExperience();
  };

  const handleOpenWaitlist = () => {
    if (!waitlistEmail && userEmail) {
      setWaitlistEmail(userEmail);
    }
    setWaitlistOpen(true);
    setWaitlistError(null);
  };

  const handleWaitlistSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (waitlistSubmitting) return;
    setWaitlistError(null);
    setWaitlistSubmitting(true);
    try {
      const { alreadyJoined } = await joinProWaitlist(
        waitlistEmail,
        'experiences_limit',
      );
      if (!alreadyJoined) {
        trackEvent('waitlist_joined');
      }
      setWaitlistSuccessMessage(
        alreadyJoined
          ? "You're already on the list."
          : "You're on the Pro waitlist. We'll email you when Pro launches.",
      );
    } catch (err) {
      setWaitlistError(
        err instanceof Error
          ? err.message
          : 'Could not join the waitlist right now.',
      );
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  const showGentleLimitBanner = hasThreeOrMore || showThirdProjectNote;

  // Light dashboard: computed only from what each saved project already holds
  const bulletsReady = experiences.reduce(
    (total, record) =>
      total +
      (record.bullets ?? []).filter(
        (b) =>
          b.isActive &&
          composeBulletParts(b, record.hidden_names ?? []).hasContent,
      ).length,
    0,
  );
  const detailsCaptured = experiences.reduce(
    (total, record) => total + Math.max(0, Math.min(6, record.story_strength ?? 0)),
    0,
  );
  const roughDetails = experiences.reduce(
    (total, record) =>
      total +
      Object.values(record.statuses ?? {}).filter(
        (s) => s === 'rough' || s === 'estimate',
      ).length,
    0,
  );
  const nextProject = [...experiences]
    .filter((record) => (record.story_strength ?? 0) < 6)
    .sort((a, b) => (a.story_strength ?? 0) - (b.story_strength ?? 0))[0];
  const nextMissing = nextProject
    ? (Array.isArray(nextProject.missing_elements)
        ? nextProject.missing_elements
        : []
      ).slice(0, 2)
    : [];

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8 sm:py-12">
      {error && (
        <div
          role="alert"
          className="mb-6 rounded-[12px] border border-[#EADFE3] bg-[#FBF7F4] px-4 py-3 text-sm text-[#B91C1C]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4] p-8 text-center text-sm text-[#6B5560]">
          Loading your saved experiences…
        </div>
      ) : experiences.length === 0 ? (
        /* Empty state when signed in with nothing saved */
        <section className="mx-auto max-w-xl rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4] px-6 py-12 text-center sm:px-10">
          <p className="text-xs font-medium text-[#6B5560] tabular-nums">
            0 of 2 free projects used
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-[#2A1A24] [text-wrap:balance]">
            Rebuild your first project
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#6B5560]">
            Pick one past project and we&apos;ll help you remember what you
            achieved.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={onAddExperience}
              className="inline-flex items-center gap-2 rounded-full bg-[#5B2147] px-7 py-3 text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap cursor-pointer"
            >
              <span>Start</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="flex flex-col justify-between gap-4 border-b border-[#EADFE3] pb-6 sm:flex-row sm:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-3xl font-semibold text-[#2A1A24]">
                  Your experiences
                </h1>
                <span className="rounded-full border border-[#EADFE3] bg-[#FBF7F4] px-3 py-1 text-xs font-medium text-[#6B5560] tabular-nums">
                  {freeUsedCount} of 2 free projects used
                </span>
              </div>
              <p className="mt-1.5 text-sm text-[#6B5560]">
                Saved projects in your own words, with client names hidden.
              </p>
              <p className="mt-1 text-[15px] text-[#6B5560]">
                Add your current project before you forget.
              </p>
            </div>

            <button
              type="button"
              onClick={handleAddClick}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#5B2147] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add another experience</span>
            </button>
          </div>

          {/* Light dashboard summary */}
          <section
            aria-label="Your progress"
            className="mt-6 grid grid-cols-1 gap-3"
          >
            <dl className="grid grid-cols-3 gap-3">
              <div className="rounded-[14px] border border-[#EADFE3] bg-white px-4 py-3.5">
                <dt className="text-xs text-[#6B5560]">Projects saved</dt>
                <dd className="mt-1 font-display text-2xl font-medium text-[#2A1A24] tabular-nums">
                  {experiences.length}
                </dd>
              </div>
              <div className="rounded-[14px] border border-[#EADFE3] bg-white px-4 py-3.5">
                <dt className="text-xs text-[#6B5560]">Bullets ready</dt>
                <dd className="mt-1 font-display text-2xl font-medium text-[#2A1A24] tabular-nums">
                  {bulletsReady}
                </dd>
              </div>
              <div className="rounded-[14px] border border-[#EADFE3] bg-white px-4 py-3.5">
                <dt className="text-xs text-[#6B5560]">Story details</dt>
                <dd className="mt-1 font-display text-2xl font-medium text-[#2A1A24] tabular-nums">
                  {detailsCaptured}
                  <span className="text-sm font-normal text-[#6B5560]">
                    {' '}
                    / {experiences.length * 6}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="flex flex-col justify-between gap-3 rounded-[14px] border border-[#EADFE3] bg-[#F5EDF1]/60 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-6">
              <div>
                <p className="text-xs font-medium text-[#5B2147]">Next step</p>
                {nextProject ? (
                  <p className="mt-1 text-sm leading-relaxed text-[#2A1A24]">
                    <span className="font-medium">{nextProject.project_name}</span>{' '}
                    {nextMissing.length > 0
                      ? `still needs ${nextMissing.join(' and ')}.`
                      : 'has a few gaps left.'}{' '}
                    Fill them in to make its bullets stronger.
                  </p>
                ) : (
                  <p className="mt-1 text-sm leading-relaxed text-[#2A1A24]">
                    Every saved project is complete. Add your current one while
                    the details are fresh.
                  </p>
                )}
                {roughDetails > 0 && (
                  <p className="mt-1 text-xs text-[#8A5A12]">
                    {roughDetails} {roughDetails === 1 ? 'detail is' : 'details are'}{' '}
                    marked rough. Firm {roughDetails === 1 ? 'it' : 'them'} up
                    when you find the real numbers.
                  </p>
                )}
              </div>
              <div className="shrink-0">
                {nextProject ? (
                  <button
                    type="button"
                    onClick={() => onContinueExperience(nextProject)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5B2147] underline decoration-[#D9C3D0] underline-offset-4 transition-colors hover:decoration-[#5B2147] cursor-pointer"
                  >
                    <span>Continue this project</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleAddClick}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5B2147] underline decoration-[#D9C3D0] underline-offset-4 transition-colors hover:decoration-[#5B2147] cursor-pointer"
                  >
                    <span>Add a project</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Gentle Pro waitlist note on a third project (never blocks beta continuation) */}
          {showGentleLimitBanner && (
            <div className="mt-6 rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4] p-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-medium text-[#2A1A24]">
                    You&apos;ve used your free projects. Join the Pro waitlist
                    to add more.
                  </p>
                  <p className="mt-1 text-xs text-[#6B5560]">
                    You can still add another project free during beta.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {!waitlistSuccessMessage && (
                    <button
                      type="button"
                      onClick={handleOpenWaitlist}
                      className="rounded-full border border-[#5B2147] bg-white px-4 py-2 text-xs font-medium text-[#5B2147] transition-colors hover:bg-[#5B2147] hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      Join the Pro waitlist
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onAddExperience}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#5B2147] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap cursor-pointer"
                  >
                    <span>Continue during beta</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {waitlistOpen && !waitlistSuccessMessage && (
                <form
                  onSubmit={(e) => void handleWaitlistSubmit(e)}
                  className="mt-4 flex flex-col gap-2.5 border-t border-[#EADFE3] pt-4 sm:flex-row sm:items-center"
                >
                  <label htmlFor="experiences-waitlist-email" className="sr-only">
                    Email for Pro waitlist
                  </label>
                  <input
                    id="experiences-waitlist-email"
                    type="email"
                    required
                    value={waitlistEmail}
                    onChange={(e) => setWaitlistEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-w-0 flex-1 rounded-full border border-[#EADFE3] bg-white px-4 py-2 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147]"
                  />
                  <button
                    type="submit"
                    disabled={waitlistSubmitting}
                    className="rounded-full bg-[#5B2147] px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] disabled:opacity-55 whitespace-nowrap cursor-pointer"
                  >
                    {waitlistSubmitting ? 'Joining…' : 'Join waitlist'}
                  </button>
                  {waitlistError && (
                    <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                      {waitlistError}
                    </p>
                  )}
                </form>
              )}

              {waitlistSuccessMessage && (
                <p
                  role="status"
                  className="mt-3 border-t border-[#EADFE3] pt-3 text-xs font-medium text-[#5B2147]"
                >
                  {waitlistSuccessMessage}
                </p>
              )}
            </div>
          )}

          <div className="ph-no-capture mt-6 grid grid-cols-1 gap-4">
            {experiences.map((record) => {
              const strength = Math.max(0, Math.min(6, record.story_strength ?? 0));
              const progressPct = Math.round((strength / 6) * 100);
              const missingList = Array.isArray(record.missing_elements)
                ? record.missing_elements
                : [];
              const hasCopyableBullets = (record.bullets ?? []).some((b) => {
                if (!b.isActive) return false;
                return composeBulletParts(b, record.hidden_names ?? []).hasContent;
              });
              const isConfirmingDelete = confirmDeleteId === record.id;
              const isDeleting = deletingId === record.id;

              return (
                <article
                  key={record.id}
                  className="rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4] p-5 sm:p-6"
                >
                  <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h2 className="font-display text-xl font-medium text-[#2A1A24]">
                          {record.project_name}
                        </h2>
                        <span className="text-xs text-[#6B5560]">
                          {record.role}
                        </span>
                      </div>

                      {/* Story strength */}
                      <div className="mt-3 max-w-xs">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="text-[#6B5560]">Story strength</span>
                          <span className="font-medium text-[#2A1A24] tabular-nums">
                            {strength} of 6
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EADFE3]">
                          <div
                            className="accent-gradient h-full rounded-full"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>

                      {/* What's missing */}
                      <p className="mt-3 text-xs leading-relaxed text-[#6B5560]">
                        {missingList.length > 0 ? (
                          <>
                            <span className="font-medium text-[#2A1A24]">
                              Missing:
                            </span>{' '}
                            {missingList.join(', ')}
                          </>
                        ) : (
                          <span className="font-medium text-[#5B2147]">
                            All 6 story elements covered
                          </span>
                        )}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onContinueExperience(record)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#5B2147] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap cursor-pointer"
                      >
                        <span>Continue</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={!hasCopyableBullets}
                        onClick={() => void handleCopyBullets(record)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#EADFE3] bg-white px-3.5 py-2 text-xs font-medium text-[#2A1A24] transition-colors hover:bg-[#F7F2EA] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                      >
                        {copiedId === record.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#5B2147]" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#6B5560]" aria-hidden="true" />
                            <span>Copy all bullets</span>
                          </>
                        )}
                      </button>

                      {!isConfirmingDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(record.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#EADFE3] bg-white px-3.5 py-2 text-xs font-medium text-[#6B5560] transition-colors hover:bg-[#F7F2EA] hover:text-[#2A1A24] whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Delete Confirmation Step */}
                  {isConfirmingDelete && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EADFE3] pt-3.5">
                      <p className="text-xs font-medium text-[#2A1A24]">
                        Delete “{record.project_name}” permanently?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-full border border-[#EADFE3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6B5560] hover:text-[#2A1A24] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleConfirmDelete(record.id)}
                          className="rounded-full bg-[#5B2147] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#4A1A3A] disabled:opacity-50 cursor-pointer"
                        >
                          {isDeleting ? 'Deleting…' : 'Confirm delete'}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
