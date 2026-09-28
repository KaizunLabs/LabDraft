"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useBranding } from "@/components/BrandingContext";
import { processLogoFile } from "@/lib/branding";

/**
 * "Branding" settings panel. Applies to the whole document/session rather than
 * a single practical, so it lives here instead of on the generate forms.
 */
export default function BrandingModal() {
  const { branding, update, sessionOnly, isOpen, close } = useBranding();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  if (!isOpen) return null;

  async function onPickLogo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Let the same file be re-picked after a failure.
    e.target.value = "";
    if (!file) return;

    setError(null);
    setBusy(true);
    try {
      const logo = await processLogoFile(file);
      update({
        logoDataUrl: logo.dataUrl,
        logoW: logo.width,
        logoH: logo.height,
        logoFormat: logo.format
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not use that image.");
    } finally {
      setBusy(false);
    }
  }

  function removeLogo() {
    setError(null);
    update({ logoDataUrl: null, logoW: 0, logoH: 0 });
  }

  return (
    <div className="modal-backdrop-ld animate-labdraft-modal-backdrop" onClick={close}>
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="branding-title"
        className="modal-panel-ld animate-labdraft-modal-panel max-w-lg outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="tag-label">— MANUAL SETTINGS</p>
            <h2 id="branding-title" className="mt-2 text-2xl font-bold tracking-[-0.02em] text-ld-text">
              Branding
            </h2>
            <p className="mt-1 text-sm text-ld-text2">
              Add your institution&apos;s logo and your roll / enrolment no. — both are stamped on
              every page of your PDF and Word exports.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close branding settings"
            className="shrink-0 rounded-lg border border-ld-border px-2.5 py-1.5 text-sm text-ld-text2 transition-colors hover:border-ld-borderFocus hover:text-ld-text"
          >
            Close
          </button>
        </div>

        <div className="mt-6">
          <div className="mb-1 text-sm font-medium text-ld-text2">Institution / college logo</div>
          <p className="mb-3 text-xs text-ld-text2">
            PNG or JPEG, up to 2 MB. Printed in the header of every page.
          </p>

          {branding.logoDataUrl ? (
            <div className="panel-ld flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.logoDataUrl}
                alt="Your uploaded logo"
                className="max-h-16 w-auto max-w-[160px] object-contain"
              />
              <div className="flex flex-1 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                  className="btn-ld-ghost !px-4 !py-2 !text-sm"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={removeLogo}
                  disabled={busy}
                  className="btn-ld-ghost !px-4 !py-2 !text-sm"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="w-full rounded-xl border border-dashed border-ld-borderFocus bg-ld-elevated px-4 py-8 text-sm text-ld-text2 transition-colors hover:border-ld-accent hover:text-ld-text"
            >
              {busy ? "Processing image..." : "Click to upload a logo"}
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg"
            onChange={onPickLogo}
            className="sr-only"
          />

          {error ? (
            <p className="mt-3 text-sm text-ld-warm" role="alert">
              {error}
            </p>
          ) : null}

          <label className="mt-6 block">
            <div className="mb-1 text-sm font-medium text-ld-text2">Roll no. / Enrolment no.</div>
            <p className="mb-2 text-xs text-ld-text2">
              Printed bottom-left of every page, next to the page number. Leave blank to omit.
            </p>
            <input
              value={branding.rollNo}
              onChange={(e) => update({ rollNo: e.target.value })}
              className="input-ld"
              type="text"
              maxLength={40}
              placeholder="e.g., 21BCE1234"
            />
          </label>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <div className="mb-1 text-sm font-medium text-ld-text2">Student name</div>
              <input
                value={branding.studentName ?? ""}
                onChange={(e) => update({ studentName: e.target.value })}
                className="input-ld"
                type="text"
                maxLength={80}
                placeholder="Leave blank to fill by hand"
              />
            </label>
            <label className="block">
              <div className="mb-1 text-sm font-medium text-ld-text2">Department</div>
              <input
                value={branding.department ?? ""}
                onChange={(e) => update({ department: e.target.value })}
                className="input-ld"
                type="text"
                maxLength={80}
                placeholder="e.g., Computer Engineering"
              />
            </label>
            <label className="block">
              <div className="mb-1 text-sm font-medium text-ld-text2">Academic year</div>
              <input
                value={branding.academicYear ?? ""}
                onChange={(e) => update({ academicYear: e.target.value })}
                className="input-ld"
                type="text"
                maxLength={20}
                placeholder="e.g., 2026 - 2027"
              />
            </label>
            <label className="block">
              <div className="mb-1 text-sm font-medium text-ld-text2">Submission date</div>
              <input
                value={branding.submissionDate ?? ""}
                onChange={(e) => update({ submissionDate: e.target.value })}
                className="input-ld"
                type="text"
                maxLength={30}
                placeholder="e.g., 27 September 2026"
              />
            </label>
          </div>

          <label className="mt-6 block">
            <div className="mb-1 text-sm font-medium text-ld-text2">Institution / university name</div>
            <p className="mb-2 text-xs text-ld-text2">
              Shown on the certificate page. Leave blank for a fill-in line.
            </p>
            <input
              value={branding.institution}
              onChange={(e) => update({ institution: e.target.value })}
              className="input-ld"
              type="text"
              maxLength={80}
              placeholder="e.g., Kaizun University"
            />
          </label>

          <div className="mt-6">
            <div className="mb-1 text-sm font-medium text-ld-text2">Front matter (PDF)</div>
            <p className="mb-3 text-xs text-ld-text2">
              Extra pages added before your practicals in PDF exports.
            </p>
            <div className="flex flex-wrap gap-2">
              <label
                htmlFor="branding-include-certificate"
                className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                  branding.includeCertificate
                    ? "border-ld-accent bg-ld-accent/10 text-ld-text"
                    : "border-ld-border bg-ld-surface text-ld-text2 hover:border-ld-borderFocus"
                }`}
              >
                <input
                  id="branding-include-certificate"
                  type="checkbox"
                  checked={branding.includeCertificate}
                  onChange={(e) => update({ includeCertificate: e.target.checked })}
                  className="h-4 w-4 accent-ld-accent"
                />
                Certificate page
              </label>
              <label
                htmlFor="branding-include-index"
                className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                  branding.includeIndex
                    ? "border-ld-accent bg-ld-accent/10 text-ld-text"
                    : "border-ld-border bg-ld-surface text-ld-text2 hover:border-ld-borderFocus"
                }`}
              >
                <input
                  id="branding-include-index"
                  type="checkbox"
                  checked={branding.includeIndex}
                  onChange={(e) => update({ includeIndex: e.target.checked })}
                  className="h-4 w-4 accent-ld-accent"
                />
                Index page
              </label>
            </div>
          </div>

          {branding.includeCertificate &&
          (!(branding.studentName ?? "").trim() ||
            !(branding.department ?? "").trim() ||
            !(branding.academicYear ?? "").trim() ||
            !(branding.submissionDate ?? "").trim()) ? (
            <div className="info-tip-coral mt-4 text-sm leading-relaxed text-ld-text2" role="status">
              <span className="font-semibold text-ld-text">Certificate check:</span> blank fields will
              be exported as fill-in lines. Complete them above for a digitally finished certificate.
            </div>
          ) : null}

          {sessionOnly ? (
            <div className="info-tip-coral mt-4 text-sm leading-relaxed text-ld-text2">
              <span className="font-semibold text-ld-text">Heads up:</span> your browser wouldn&apos;t
              save this for next time (storage is full). It still applies to exports in this session.
            </div>
          ) : null}

          <div className="mt-8 flex justify-end">
            <button type="button" onClick={close} className="btn-ld-ghost !px-5 !py-2.5 !text-sm">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
