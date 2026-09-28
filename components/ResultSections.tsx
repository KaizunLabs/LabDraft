"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  PracticalResult,
  PracticalSection,
  ResolvedPracticalEnvironment,
  TerminalOs
} from "@/lib/ai-types";
import GeneratedFigures, { type FigureItem } from "@/components/GeneratedFigures";
import ScreenshotSlot from "@/components/ScreenshotSlot";
import type { ScreenshotAsset } from "@/lib/screenshots";
import { figureSlotKey, screenshotSlotKey } from "@/lib/screenshots";
import { resolveStepScreenshotSpec } from "@/lib/screenshots/spec";
import { renderSpecToPng } from "@/lib/screenshots/render";
import { executionPromptLines, stepPromptLines } from "@/lib/terminalPrompt";
import { buildExecutionDescriptor } from "@/lib/execution-contract";
import { outputSectionLabel } from "@/lib/export-text";

type Props = {
  result: PracticalResult;
  /** Optional custom execution path. Rendered as the working directory
   *  inside each terminal prompt (never as a separate block), so the preview
   *  matches the PDF/DOCX exports exactly. */
  executionPath?: string;
  /** Needed to key screenshot attachments (lib/screenshots.ts's
   *  screenshotSlotKey) — only meaningful when `result.steps` is present. */
  practicalNumber?: number;
  /** Used only to label the run command in the IDE-output preview, so it
   *  matches what the PDF/DOCX exports show. */
  language?: string;
  environment?: ResolvedPracticalEnvironment;
  /** Which desktop the auto-rendered terminal figures imitate. Undefined keeps
   *  the historical macOS chrome, so callers that predate the option are
   *  unaffected. */
  terminalOs?: TerminalOs;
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

/** A FigureItem plus the section it is anchored to — the on-screen renderer
 *  needs the anchor to place it, while GeneratedFigures does not. */
type AnchoredFigure = FigureItem & { section: PracticalSection };

function Section({
  title,
  children,
  action
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  // `min-w-0` on the card: it is a grid item (see the wrapper below), and a
  // grid item's automatic minimum size is its min-content width, so without
  // this a wide child could stretch the card past its own column.
  //
  // `min-w-0` on the title and `shrink-0` on the action: the header is a flex
  // row, and a flex item defaults to min-width:auto — it refuses to shrink
  // below the widest unbreakable word it contains. A long section title
  // ("Code — Python (app.py)") or a long single word therefore pushed the row
  // wider than the card and shoved the Copy button straight through the
  // border. Measured: an unbroken 100-character title made the h2 854px wide
  // inside a 629px row, leaving 287px of content outside the card.
  return (
    <section className="card-ld card-ld-static lab-result-card hover:!translate-y-0 !p-5 min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2 className="tag-label min-w-0 break-words text-ld-accent">{title}</h2>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className="mt-3 min-w-0 text-base leading-relaxed text-ld-text">{children}</div>
    </section>
  );
}

export default function ResultSections({
  result,
  executionPath,
  practicalNumber = 1,
  language = "Python",
  environment = "linux",
  terminalOs,
  screenshots,
  onAttachScreenshot,
  onRemoveScreenshot,
  autoScreenshots = true,
  onToggleAutoScreenshots,
  onAutoFillScreenshot
}: Props) {
  /** Which block's Copy button is showing "Copied!" — a stack practical has
   *  several, so a plain boolean would flash them all at once. */
  const [copied, setCopied] = useState<string | null>(null);

  // Read the live screenshots map inside the async auto-render loop without
  // re-triggering the effect on every fill (which would re-enter the loop).
  const screenshotsRef = useRef(screenshots);
  screenshotsRef.current = screenshots;

  const steps = result.steps;
  const effectiveTerminalOs = terminalOs ?? "mac";
  const terminalEnvironment = environment === "ide" ? "terminal" : environment;
  const execution = buildExecutionDescriptor({
    practicalNumber,
    language,
    code: result.code,
    programInputs: result.execution?.inputLines,
    environment,
    terminalOs: effectiveTerminalOs
  });
  const hasScreenshotSlots =
    Boolean(steps?.some((s) => s.screenshotHint)) || (result.figures?.length ?? 0) > 0;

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
        const spec = resolveStepScreenshotSpec(step, terminalEnvironment, effectiveTerminalOs);
        if (!spec) continue;
        const asset = await renderSpecToPng(spec);
        if (!cancelled && asset) onAutoFillScreenshot(slotKey, asset);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, autoScreenshots, terminalEnvironment, effectiveTerminalOs, practicalNumber, onAutoFillScreenshot]);

  // Section-anchored figures (available in every environment, unlike step
  // screenshots). Indexed by the figure's position in result.figures so the
  // slot key stays stable regardless of which section it lands under.
  const figureItems: AnchoredFigure[] = (result.figures ?? []).map((figure, i) => ({
    slotKey: figureSlotKey(practicalNumber, i),
    caption: figure.caption,
    spec: figure.spec,
    section: figure.section
  }));

  function figuresFor(section: PracticalSection): FigureItem[] {
    return figureItems.filter((f) => f.section === section);
  }

  function renderFigures(section: PracticalSection) {
    return (
      <GeneratedFigures
        items={figuresFor(section)}
        screenshots={screenshots}
        autoScreenshots={autoScreenshots}
        onAttach={onAttachScreenshot}
        onRemove={onRemoveScreenshot}
        onAutoFill={onAutoFillScreenshot}
        terminalOs={terminalOs}
      />
    );
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1200);
    } catch {
      // Clipboard copy might fail in insecure contexts or certain browsers
    }
  }

  function copyButton(key: string, text: string) {
    return (
      <button
        type="button"
        onClick={() => copyText(key, text)}
        className="rounded-lg border border-ld-border px-2.5 py-1 text-xs font-medium text-ld-text2 transition-colors hover:border-ld-borderFocus hover:text-ld-text"
      >
        {copied === key ? "Copied!" : "Copy"}
      </button>
    );
  }

  // A stack practical carries one labelled block per technology; a
  // single-language one carries the flat `code` string exactly as before.
  const codeBlocks = result.codeBlocks?.length ? result.codeBlocks : null;

  const showStandaloneToggle =
    !steps?.length && figureItems.length > 0 && Boolean(onToggleAutoScreenshots);

  return (
    <div className="grid gap-4">
      {showStandaloneToggle ? (
        <label className="flex cursor-pointer items-center justify-end gap-2 text-xs text-ld-text2">
          <input
            type="checkbox"
            checked={autoScreenshots}
            onChange={(e) => onToggleAutoScreenshots?.(e.target.checked)}
            className="h-3.5 w-3.5 accent-[rgb(var(--ld-accent))]"
          />
          Auto-generate figures
        </label>
      ) : null}
      {result.aim ? (
        <Section title="Aim">
          <p className="whitespace-pre-wrap break-words">{result.aim}</p>
        </Section>
      ) : null}

      {result.theory ? (
        <Section title="Theory">
          <p className="whitespace-pre-wrap break-words">{result.theory}</p>
          {renderFigures("theory")}
        </Section>
      ) : null}

      {result.algorithm ? (
        <Section title="Algorithm">
          <div className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-ld-text2">
            {result.algorithm}
          </div>
          {renderFigures("algorithm")}
        </Section>
      ) : null}

      {result.assumptions?.length ? (
        <Section title="Assumptions">
          <ul className="list-disc space-y-1 pl-5">
            {result.assumptions.map((assumption, index) => <li key={index}>{assumption}</li>)}
          </ul>
        </Section>
      ) : null}

      {result.complexityAnalysis?.length ? (
        <Section title="Complexity Analysis">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-ld-border text-ld-text2">
                  <th className="px-2 py-2">Algorithm</th>
                  <th className="px-2 py-2">Time</th>
                  <th className="px-2 py-2">Auxiliary space</th>
                  <th className="px-2 py-2">Stored output</th>
                </tr>
              </thead>
              <tbody>
                {result.complexityAnalysis.map((row, index) => (
                  <tr key={index} className="border-b border-ld-border/60 align-top">
                    <td className="px-2 py-2 font-medium">{row.algorithm}</td>
                    <td className="px-2 py-2">{row.time}</td>
                    <td className="px-2 py-2">{row.auxiliarySpace}</td>
                    <td className="px-2 py-2">{row.outputSpace}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      {result.testCases?.length ? (
        <Section title="Test Cases (expected results)">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-ld-border text-ld-text2">
                  <th className="px-2 py-2">Scenario</th>
                  <th className="px-2 py-2">Input</th>
                  <th className="px-2 py-2">Expected result</th>
                  <th className="px-2 py-2">Count</th>
                </tr>
              </thead>
              <tbody>
                {result.testCases.map((testCase, index) => (
                  <tr key={index} className="border-b border-ld-border/60 align-top">
                    <td className="px-2 py-2 font-medium">{testCase.scenario}</td>
                    <td className="px-2 py-2">{testCase.input}</td>
                    <td className="px-2 py-2">{testCase.expected}</td>
                    <td className="px-2 py-2">{testCase.count ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-ld-text2">These cases describe expected behavior; only the displayed program output carries an execution status.</p>
        </Section>
      ) : null}

      {codeBlocks ? (
        <>
          {codeBlocks.map((block, i) => (
            <Section
              key={`${block.technology}-${i}`}
              title={
                block.label ? `Code — ${block.technology} (${block.label})` : `Code — ${block.technology}`
              }
              action={copyButton(`block-${i}`, block.code)}
            >
              <pre className="code-block-dark max-h-[420px] overflow-x-auto rounded-xl p-4 font-mono text-[13px] leading-relaxed">
                <code>
                  <SyntaxishCode code={block.code} />
                </code>
              </pre>
              {/* Figures anchored to "code" belong under the last block, not
                  repeated under every one. */}
              {i === codeBlocks.length - 1 ? renderFigures("code") : null}
            </Section>
          ))}
        </>
      ) : result.code ? (
        <Section title="Code" action={copyButton("code", result.code)}>
          <pre className="code-block-dark max-h-[420px] overflow-x-auto rounded-xl p-4 font-mono text-[13px] leading-relaxed">
            <code>
              <SyntaxishCode code={result.code} />
            </code>
          </pre>
          {renderFigures("code")}
        </Section>
      ) : null}

      {result.steps && result.steps.length > 0 ? (
        <Section
          title={outputSectionLabel(false)}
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
          {result.outputVerification?.note ? (
            <p className="mb-2 text-sm text-muted-foreground">{result.outputVerification.note}</p>
          ) : null}
          <div className="space-y-3">
            {result.steps.map((step, i) => {
              const slotKey = screenshotSlotKey(practicalNumber, i);
              const promptLines = stepPromptLines(
                step.command,
                terminalEnvironment,
                false,
                executionPath,
                effectiveTerminalOs
              );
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
          {renderFigures("output")}
        </Section>
      ) : result.expectedOutput !== undefined ? (
        <Section title={outputSectionLabel(result.outputVerification?.status === "verified")}>
          {result.outputVerification?.note ? (
            <p className="mb-2 text-sm text-muted-foreground">{result.outputVerification.note}</p>
          ) : null}
          <pre className="code-block-dark overflow-x-auto rounded-xl p-3 font-mono text-[12.5px] leading-relaxed">
            <code>
              {executionPromptLines(
                execution,
                environment,
                effectiveTerminalOs,
                false,
                executionPath
              ).map((line, index) => (
                <span key={index} className="block text-white">{line}</span>
              ))}
              {execution.inputLines.map((line, index) => (
                <span key={`input-${index}`} className="block text-[#d2a8ff]">{line}</span>
              ))}
              <span className="block whitespace-pre-wrap break-words text-[#3ddc60]">
                {result.expectedOutput.trim() || "(no console output)"}
              </span>
            </code>
          </pre>
          {renderFigures("output")}
        </Section>
      ) : null}

      {result.conclusion ? (
        <Section title="Conclusion">
          <p className="whitespace-pre-wrap break-words">{result.conclusion}</p>
          {renderFigures("conclusion")}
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
