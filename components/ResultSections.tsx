"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PracticalResult } from "@/lib/ai-types";
import ScreenshotSlot from "@/components/ScreenshotSlot";
import type { ScreenshotAsset } from "@/lib/screenshots";
import { screenshotSlotKey } from "@/lib/screenshots";
import { resolveStepScreenshotSpec } from "@/lib/screenshots/spec";
import { renderSpecToPng } from "@/lib/screenshots/render";
import { stepPromptLines } from "@/lib/terminalPrompt";

type Props = {
  result: PracticalResult;
  /** Optional cosmetic execution path, shown immediately above Expected
   *  Output. Undefined (the toggle-off state) renders nothing here. */
  executionPath?: string;
  /** Needed to key screenshot attachments (lib/screenshots.ts's
   *  screenshotSlotKey) — only meaningful when `result.steps` is present. */
  practicalNumber?: number;
  environment?: "linux" | "kali";
  screenshots?: Record<string, ScreenshotAsset>;
  onAttachScreenshot?: (slotKey: string, asset: ScreenshotAsset) => void;
  onRemoveScreenshot?: (slotKey: string) => void;
  /** When true (default), steps with a screenshotHint are auto-filled with a
   *  rendered tool-skin capture (Option D). Toggled off leaves the dashed
   *  placeholder unless the user attaches their own. */
  autoScreenshots?: boolean;
  onToggleAutoScreenshots?: (enabled: boolean) => void;
  /** Stores an auto-rendered capture without overriding a user upload. */
  onAutoFillScreenshot?: (slotKey: string, asset: ScreenshotAsset) => void;
};

function Section({
  title,
  children,
  action
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="card-ld card-ld-static hover:!translate-y-0 !p-5 shadow-[inset_3px_0_0_0_rgb(var(--ld-accent))]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="tag-label text-ld-accent">{title}</h2>
        {action}
      </div>
      <div className="mt-3 text-base leading-relaxed text-ld-text">{children}</div>
    </section>
  );
}

export default function ResultSections({
  result,
  executionPath,
  practicalNumber = 1,
  environment = "linux",
  screenshots,
  onAttachScreenshot,
  onRemoveScreenshot,
  autoScreenshots = true,
  onToggleAutoScreenshots,
  onAutoFillScreenshot
}: Props) {
  const [copied, setCopied] = useState(false);

  // Read the live screenshots map inside the async auto-render loop without
  // re-triggering the effect on every fill (which would re-enter the loop).
  const screenshotsRef = useRef(screenshots);
  screenshotsRef.current = screenshots;

  const steps = result.steps;
  const hasScreenshotSlots = Boolean(steps?.some((s) => s.screenshotHint));

  // Option D auto-generation: for each step with a screenshotHint that isn't
  // already filled (by a user upload or a prior render), render its tool-skin
  // to a PNG off-screen (html2canvas) and store it. Sequential to keep the
  // main thread responsive; a failed/timed-out render simply leaves the
  // placeholder. Deliberately excludes `screenshots` from deps — it's read via
  // the ref above so a fill doesn't restart the loop.
  useEffect(() => {
    if (!autoScreenshots || !onAutoFillScreenshot || !steps) return;
    let cancelled = false;
    (async () => {
      for (let i = 0; i < steps.length; i++) {
        if (cancelled) return;
        const step = steps[i];
        if (!step.screenshotHint) continue;
        const slotKey = screenshotSlotKey(practicalNumber, i);
        if (screenshotsRef.current?.[slotKey]) continue;
        const spec = resolveStepScreenshotSpec(step, environment);
        if (!spec) continue;
        const asset = await renderSpecToPng(spec);
        if (!cancelled && asset) onAutoFillScreenshot(slotKey, asset);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, autoScreenshots, environment, practicalNumber, onAutoFillScreenshot]);

  async function copyCode() {
    if (!result.code) return;
    try {
      await navigator.clipboard.writeText(result.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // Clipboard copy might fail in insecure contexts or certain browsers
    }
  }

  return (
    <div className="grid gap-4">
      {result.aim ? (
        <Section title="Aim">
          <p className="whitespace-pre-wrap break-words">{result.aim}</p>
        </Section>
      ) : null}

      {result.theory ? (
        <Section title="Theory">
          <p className="whitespace-pre-wrap break-words">{result.theory}</p>
        </Section>
      ) : null}

      {result.algorithm ? (
        <Section title="Algorithm">
          <div className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-ld-text2">
            {result.algorithm}
          </div>
        </Section>
      ) : null}

      {result.code ? (
        <Section
          title="Code"
          action={
            <button
              type="button"
              onClick={copyCode}
              className="rounded-lg border border-ld-border px-2.5 py-1 text-xs font-medium text-ld-text2 transition-colors hover:border-ld-borderFocus hover:text-ld-text"
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          }
        >
          <pre className="code-block-dark max-h-[420px] overflow-x-auto rounded-xl p-4 font-mono text-[13px] leading-relaxed">
            <code>
              <SyntaxishCode code={result.code} />
            </code>
          </pre>
        </Section>
      ) : null}

      {result.steps && result.steps.length > 0 ? (
        <Section
          title="Output"
          action={
            hasScreenshotSlots && onToggleAutoScreenshots ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-ld-text2">
                <input
                  type="checkbox"
                  checked={autoScreenshots}
                  onChange={(e) => onToggleAutoScreenshots(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[rgb(var(--ld-accent))]"
                />
                Auto-generate screenshots
              </label>
            ) : undefined
          }
        >
          {executionPath ? (
            <p className="mb-2 whitespace-pre-wrap break-words rounded-lg border border-ld-border bg-ld-elevated px-3 py-2 font-mono text-[12px] text-ld-text2">
              {executionPath}
            </p>
          ) : null}
          <div className="space-y-3">
            {result.steps.map((step, i) => {
              const slotKey = screenshotSlotKey(practicalNumber, i);
              const promptLines = stepPromptLines(step.command, environment);
              return (
                <div key={i}>
                  <pre className="code-block-dark overflow-x-auto rounded-xl p-3 font-mono text-[12.5px] leading-relaxed">
                    <code>
                      {promptLines.map((line, j) => (
                        <span key={j} className="block text-white">
                          {line}
                        </span>
                      ))}
                      <span className="block whitespace-pre-wrap break-words text-[#3ddc60]">
                        {step.observation}
                      </span>
                    </code>
                  </pre>
                  {step.screenshotHint ? (
                    <ScreenshotSlot
                      hint={step.screenshotHint}
                      asset={screenshots?.[slotKey]}
                      onAttach={(asset) => onAttachScreenshot?.(slotKey, asset)}
                      onRemove={() => onRemoveScreenshot?.(slotKey)}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </Section>
      ) : result.expectedOutput ? (
        <Section title="Expected Output">
          {executionPath ? (
            <p className="mb-2 whitespace-pre-wrap break-words rounded-lg border border-ld-border bg-ld-elevated px-3 py-2 font-mono text-[12px] text-ld-text2">
              {executionPath}
            </p>
          ) : null}
          <p className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-ld-text2">
            {result.expectedOutput}
          </p>
        </Section>
      ) : null}

      {result.conclusion ? (
        <Section title="Conclusion">
          <p className="whitespace-pre-wrap break-words">{result.conclusion}</p>
        </Section>
      ) : null}
    </div>
  );
}

function SyntaxishCode({ code }: { code: string }) {
  const parts = code.split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+\.?\d*\b)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (/^["'`]/.test(part)) {
          return (
            <span key={i} className="text-[#e8977d]">
              {part}
            </span>
          );
        }
        if (/^\d/.test(part)) {
          return (
            <span key={i} className="text-[#dcb67a]">
              {part}
            </span>
          );
        }
        return (
          <span key={i} className="text-[#c9d1d9]">
            {part}
          </span>
        );
      })}
    </>
  );
}
