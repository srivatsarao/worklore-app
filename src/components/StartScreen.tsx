import { useState, FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react';
import { HiddenNameRule } from '../types/worklore';
import { makeId } from '../utils/workloreEngine';

interface StartScreenProps {
  initialTitle: string;
  initialRole: string;
  initialNotes: string;
  initialHiddenNames: HiddenNameRule[];
  onBack: () => void;
  onStartInterview: (data: {
    projectTitle: string;
    roleAtTime: string;
    pastedNotes: string;
    hiddenNames: HiddenNameRule[];
  }) => void;
}

export function StartScreen({
  initialTitle,
  initialRole,
  initialNotes,
  initialHiddenNames,
  onBack,
  onStartInterview,
}: StartScreenProps) {
  const [projectTitle, setProjectTitle] = useState(initialTitle);
  const [roleAtTime, setRoleAtTime] = useState(initialRole);
  const [pastedNotes, setPastedNotes] = useState(initialNotes);
  const [hiddenNames, setHiddenNames] = useState<HiddenNameRule[]>(
    initialHiddenNames.length > 0
      ? initialHiddenNames
      : [{ id: makeId('name'), original: '', replacement: '' }],
  );
  const [errors, setErrors] = useState<{
    projectTitle?: string;
    roleAtTime?: string;
  }>({});

  const handleAddNameRow = () => {
    setHiddenNames((prev) => [
      ...prev,
      { id: makeId('name'), original: '', replacement: '' },
    ]);
  };

  const handleRemoveNameRow = (id: string) => {
    setHiddenNames((prev) => {
      if (prev.length <= 1) {
        return [{ id: makeId('name'), original: '', replacement: '' }];
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleUpdateNameRow = (
    id: string,
    field: 'original' | 'replacement',
    value: string,
  ) => {
    setHiddenNames((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: { projectTitle?: string; roleAtTime?: string } = {};

    if (!projectTitle.trim()) {
      nextErrors.projectTitle = 'Please add a short name for this project.';
    }
    if (!roleAtTime.trim()) {
      nextErrors.roleAtTime = 'Please share your role at the time.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const cleanedHiddenNames = hiddenNames.filter(
      (row) => row.original.trim().length > 0 || row.replacement.trim().length > 0,
    );

    onStartInterview({
      projectTitle: projectTitle.trim(),
      roleAtTime: roleAtTime.trim(),
      pastedNotes: pastedNotes.slice(0, 1000).trim(),
      hiddenNames:
        cleanedHiddenNames.length > 0
          ? cleanedHiddenNames
          : [{ id: makeId('name'), original: '', replacement: '' }],
    });
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#6B5560] transition-colors duration-150 hover:text-[#2A1A24] cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back</span>
      </button>

      <div className="rounded-[12px] border border-[#EADFE3] bg-white p-6 sm:p-8">
        <h1 className="font-display text-2xl font-semibold text-[#2A1A24] sm:text-3xl">
          Set up your project
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#6B5560]">
          Just enough context to keep the questions relevant and your company
          names private.
        </p>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="ph-no-capture mt-7 space-y-6"
        >
          {/* Project Title */}
          <div>
            <label
              htmlFor="project-title"
              className="block text-sm font-medium text-[#2A1A24]"
            >
              What should we call this project?
            </label>
            <input
              id="project-title"
              type="text"
              required
              maxLength={100}
              value={projectTitle}
              onChange={(e) => {
                setProjectTitle(e.target.value);
                if (errors.projectTitle) {
                  setErrors((prev) => ({ ...prev, projectTitle: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.projectTitle)}
              aria-describedby={
                errors.projectTitle ? 'project-title-error' : undefined
              }
              placeholder="e.g. Self-serve billing migration"
              className="mt-2 w-full rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4]/50 px-3.5 py-2.5 text-sm text-[#2A1A24] placeholder:text-[#A8999F] transition-colors focus:border-[#5B2147] focus:bg-white"
            />
            {errors.projectTitle && (
              <p
                id="project-title-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-[#B91C1C]"
              >
                {errors.projectTitle}
              </p>
            )}
          </div>

          {/* Role at the time */}
          <div>
            <label
              htmlFor="role-at-time"
              className="block text-sm font-medium text-[#2A1A24]"
            >
              Your role at the time
            </label>
            <input
              id="role-at-time"
              type="text"
              required
              maxLength={80}
              value={roleAtTime}
              onChange={(e) => {
                setRoleAtTime(e.target.value);
                if (errors.roleAtTime) {
                  setErrors((prev) => ({ ...prev, roleAtTime: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.roleAtTime)}
              aria-describedby={
                errors.roleAtTime ? 'role-at-time-error' : undefined
              }
              placeholder="e.g. Senior Backend Engineer or Delivery Lead"
              className="mt-2 w-full rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4]/50 px-3.5 py-2.5 text-sm text-[#2A1A24] placeholder:text-[#A8999F] transition-colors focus:border-[#5B2147] focus:bg-white"
            />
            {errors.roleAtTime && (
              <p
                id="role-at-time-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-[#B91C1C]"
              >
                {errors.roleAtTime}
              </p>
            )}
          </div>

          {/* Paste anything you still have */}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="pasted-notes"
                className="block text-sm font-medium text-[#2A1A24]"
              >
                Paste anything you still have{' '}
                <span className="font-normal text-[#6B5560]">(optional)</span>
              </label>
              <span className="text-xs text-[#6B5560] tabular-nums">
                {pastedNotes.length} / 1,000
              </span>
            </div>
            <textarea
              id="pasted-notes"
              rows={4}
              maxLength={1000}
              value={pastedNotes}
              onChange={(e) => setPastedNotes(e.target.value.slice(0, 1000))}
              aria-describedby="pasted-notes-helper"
              placeholder="Paste an old bullet, rough timeline notes, or a scrap from a review..."
              className="mt-2 w-full rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4]/50 px-3.5 py-2.5 text-sm leading-relaxed text-[#2A1A24] placeholder:text-[#A8999F] transition-colors focus:border-[#5B2147] focus:bg-white"
            />
            <p
              id="pasted-notes-helper"
              className="mt-1.5 text-xs leading-relaxed text-[#6B5560]"
            >
              An old resume line, a few notes, anything. Please don't paste
              confidential documents.
            </p>
          </div>

          {/* Names to hide */}
          <div className="border-t border-[#EADFE3] pt-6">
            <div className="flex flex-col gap-1">
              <h2 className="text-sm font-medium text-[#2A1A24]">
                Names to hide{' '}
                <span className="font-normal text-[#6B5560]">(optional)</span>
              </h2>
              <p className="text-xs text-[#6B5560]">
                We'll replace these everywhere in your answers and bullets.
              </p>
            </div>

            <div className="mt-4 space-y-3">
              {hiddenNames.map((row, index) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                >
                  <div>
                    <label
                      htmlFor={`hide-original-${row.id}`}
                      className="block text-xs text-[#6B5560]"
                    >
                      Company or client name
                    </label>
                    <input
                      id={`hide-original-${row.id}`}
                      type="text"
                      value={row.original}
                      onChange={(e) =>
                        handleUpdateNameRow(row.id, 'original', e.target.value)
                      }
                      placeholder={index === 0 ? 'e.g. Pfizer' : 'Client name'}
                      className="mt-1 w-full rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4]/50 px-3 py-2 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`hide-replacement-${row.id}`}
                      className="block text-xs text-[#6B5560]"
                    >
                      Show it as
                    </label>
                    <input
                      id={`hide-replacement-${row.id}`}
                      type="text"
                      value={row.replacement}
                      onChange={(e) =>
                        handleUpdateNameRow(
                          row.id,
                          'replacement',
                          e.target.value,
                        )
                      }
                      placeholder={
                        index === 0 ? 'e.g. a pharma company' : 'e.g. a B2B client'
                      }
                      className="mt-1 w-full rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4]/50 px-3 py-2 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147] focus:bg-white"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveNameRow(row.id)}
                    aria-label={`Remove name row ${index + 1}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#EADFE3] text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleAddNameRow}
              className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] border border-[#EADFE3] bg-white px-3.5 py-2 text-xs font-medium text-[#2A1A24] transition-colors hover:bg-[#FBF7F4] whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add another name</span>
            </button>

            <p className="mt-2.5 text-xs leading-relaxed text-[#6B5560]">
              Don&apos;t paste confidential documents. Names you list are hidden
              automatically.
            </p>
          </div>

          <div className="border-t border-[#EADFE3] pt-6">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#5B2147] px-6 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#4A1A3A] sm:w-auto whitespace-nowrap cursor-pointer"
            >
              <span>Start the interview</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
