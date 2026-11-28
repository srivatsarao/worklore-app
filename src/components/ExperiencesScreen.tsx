import { useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  Check,
  Copy,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { SavedExperienceRecord } from '../types/worklore';
import { composeBulletParts } from '../utils/workloreEngine';

interface ExperiencesScreenProps {
  experiences: SavedExperienceRecord[];
  loading: boolean;
  error: string | null;
  justSavedTitle: string | null;
  onDismissJustSaved: () => void;
  onAddExperience: () => void;
  onContinueExperience: (record: SavedExperienceRecord) => void;
  onDeleteExperience: (id: string) => Promise<void>;
}

export function ExperiencesScreen({
  experiences,
  loading,
  error,
  justSavedTitle,
  onDismissJustSaved,
  onAddExperience,
  onContinueExperience,
  onDeleteExperience,
}: ExperiencesScreenProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleCopyBullets = async (record: SavedExperienceRecord) => {
    const activeBullets = (record.bullets ?? []).filter((b) => b.isActive);
    const lines = activeBullets
      .map((b) => composeBulletParts(b, record.hidden_names ?? []))
      .filter((c) => c.hasContent)
      .map((c) => `• ${c.plainText}`);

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

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8 sm:py-12">
      {/* Session end prompt right after saving */}
      {justSavedTitle && (
        <div
          role="status"
          className="mb-8 flex flex-col justify-between gap-4 rounded-[12px] border border-[#2F7D5B]/30 bg-white p-5 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <BookmarkCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-[#2F7D5B]"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-medium text-[#2A1A24]">
                Saved “{justSavedTitle}” to your account.
              </p>
              <p className="mt-0.5 text-sm text-[#6B5560]">
                Add your current project before you forget
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onAddExperience}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#5B2147] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add another experience</span>
            </button>
            <button
              type="button"
              onClick={onDismissJustSaved}
              aria-label="Dismiss saved notice"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6B5560] hover:bg-[#FBF7F4] hover:text-[#2A1A24] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-[12px] border border-[#EADFE3] bg-white px-4 py-3 text-sm text-[#B91C1C]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[12px] border border-[#EADFE3] bg-white p-8 text-center text-sm text-[#6B5560]">
          Loading your saved experiences…
        </div>
      ) : experiences.length === 0 ? (
        /* Empty state when signed in with nothing saved */
        <section className="mx-auto max-w-xl rounded-[12px] border border-[#EADFE3] bg-white px-6 py-12 text-center sm:px-10">
          <h1 className="font-display text-3xl font-semibold text-[#2A1A24] [text-wrap:balance]">
            Rebuild your first project
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#6B5560]">
            Pick one past project and we'll help you remember what you
            achieved. About 15 minutes.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={onAddExperience}
              className="inline-flex items-center gap-2 rounded-[10px] bg-[#5B2147] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap cursor-pointer"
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
              <h1 className="font-display text-3xl font-semibold text-[#2A1A24]">
                Your experiences
              </h1>
              <p className="mt-1.5 text-sm text-[#6B5560]">
                Saved projects in your own words, with client names hidden.
              </p>
            </div>

            <button
              type="button"
              onClick={onAddExperience}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#5B2147] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add another experience</span>
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4">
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
                  className="rounded-[12px] border border-[#EADFE3] bg-white p-5 sm:p-6"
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
                          <span className="font-medium text-[#2F7D5B]">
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
                        className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#5B2147] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4A1A3A] whitespace-nowrap cursor-pointer"
                      >
                        <span>Continue</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={!hasCopyableBullets}
                        onClick={() => void handleCopyBullets(record)}
                        className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-3.5 py-2 text-xs font-medium text-[#2A1A24] transition-colors hover:bg-[#FBF7F4] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                      >
                        {copiedId === record.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#2F7D5B]" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#6B5560]" aria-hidden="true" />
                            <span>Copy bullets</span>
                          </>
                        )}
                      </button>

                      {!isConfirmingDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(record.id)}
                          className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-3 py-2 text-xs font-medium text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] whitespace-nowrap cursor-pointer"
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
                          className="rounded-[10px] border border-[#EADFE3] bg-white px-3 py-1.5 text-xs font-medium text-[#6B5560] hover:text-[#2A1A24] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleConfirmDelete(record.id)}
                          className="rounded-[10px] bg-[#5B2147] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#4A1A3A] disabled:opacity-50 cursor-pointer"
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
