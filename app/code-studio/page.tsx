"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useSearchParams } from "next/navigation";
import AdditionalInstructionsField from "@/components/AdditionalInstructionsField";
import ExecutionPathField from "@/components/ExecutionPathField";
import Eyebrow from "@/components/ui/Eyebrow";
import StageBar from "@/components/ui/StageBar";
import FluidTabs from "@/components/FluidTabs";
import GenerationProgress from "@/components/GenerationProgress";
import TechMultiSelect from "@/components/TechMultiSelect";
import TechSelect from "@/components/TechSelect";
import VsCodeChrome from "@/components/VsCodeChrome";
import { IconInput } from "@/components/PracticalIcons";
import { useGenerationProgress, type GenerationPhase } from "@/hooks/useGenerationProgress";
import { readApiResponse } from "@/lib/api-client";
import { readCodeStudioDeepLink } from "@/lib/deep-link";
import {
  defaultStudioTerminalStyle,
  loadStudioTerminalStyle,
  saveStudioTerminalStyle,
  STUDIO_TERMINAL_STYLES,
  type StudioTerminalStyle
} from "@/lib/code-studio-terminal";
import GlassSelect from "@/components/GlassSelect";
import {
  joinStack,
  MAX_STACK_SIZE,
  MIN_STACK_SIZE,
  TECHNOLOGIES,
  type GenerationMode
} from "@/lib/technologies";

type StudioMode = "simulate" | "generate";

type GenerateResult = {
  code: string;
  output: string;
};

function CodeStudioInner() {
  // Global search deep-links a technology (/code-studio?language=Python), so
  // a "Python — Code Studio" result opens with Python already selected and
  // nothing left to pick. Unknown values are dropped by the parser
  // (lib/deep-link.ts), leaving the normal Python default.
  const link = readCodeStudioDeepLink(useSearchParams());

  const [mode, setMode] = useState<StudioMode>(link.mode ?? "simulate");
  const [generationMode, setGenerationMode] = useState<GenerationMode>("single");
  const [language, setLanguage] = useState<string>(link.language ?? "Python");
  const [stack, setStack] = useState<string[]>([]);
  const [selectedTerminalStyle, setSelectedTerminalStyle] = useState<StudioTerminalStyle | null>(null);

  // The single string every downstream consumer (API request, VS Code
  // chrome label, sandbox lookup) actually uses — Technology Stack mode is
  // resolved to a joined string right here, so nothing past this point
  // needs to know which generation mode produced it.
  const effectiveLanguage = generationMode === "single" ? language : joinStack(stack);
  const terminalStyle = selectedTerminalStyle ?? defaultStudioTerminalStyle(effectiveLanguage);
  const hasValidTechSelection = generationMode === "single" || stack.length >= MIN_STACK_SIZE;

  useEffect(() => {
    setSelectedTerminalStyle(loadStudioTerminalStyle());
  }, []);

  function chooseTerminalStyle(style: StudioTerminalStyle) {
    setSelectedTerminalStyle(style);
    saveStudioTerminalStyle(style);
  }

  // Off by default; purely a display element (never sent to the AI or
  // stored in the result) — same pattern as the Lab Manual generator's
  // execution path field.
  const [showExecutionPath, setShowExecutionPath] = useState(false);
  const [executionPath, setExecutionPath] = useState("");
  const activeExecutionPath =
    showExecutionPath && executionPath.trim() ? executionPath.trim() : undefined;

  // Optional free-text notes for the AI, shared across both Simulate and
  // Generate — bounded server-side to tone/detail/style, never able to
  // override the response format (see the API route's prompt wrapping).
  const [additionalInstructions, setAdditionalInstructions] = useState("");

  const [simulateInput, setSimulateInput] = useState("");
  const [simulateProgramInputs, setSimulateProgramInputs] = useState("");
  const [simulateOutput, setSimulateOutput] = useState("");
  const [simulateOutputReady, setSimulateOutputReady] = useState(false);
  const [simulateEngine, setSimulateEngine] = useState<"sandbox" | "ai" | null>(null);

  const [generatePrompt, setGeneratePrompt] = useState("");
  const [generateResult, setGenerateResult] = useState<GenerateResult | null>(null);
  const [generateOutputReady, setGenerateOutputReady] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingImage, setExportingImage] = useState(false);
  const imageExportInFlight = useRef(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);

  const canRunSimulation = useMemo(
    () => simulateInput.trim().length > 0 && hasValidTechSelection,
    [simulateInput, hasValidTechSelection]
  );
  const canGenerateCode = useMemo(
    () => generatePrompt.trim().length > 0 && hasValidTechSelection,
    [generatePrompt, hasValidTechSelection]
  );

  // Same staged progress surface the two practical generators use, with the
  // Code Studio stage list — a run is short, but a silent spinner told the
  // user nothing about what was happening.
  const studioReady = mode === "simulate" ? simulateOutputReady : generateOutputReady;
  const studioPhase: GenerationPhase = isLoading
    ? "loading"
    : error
      ? "error"
      : studioReady
        ? "success"
        : "idle";
  const { stages: studioStages, showStages: showStudioStages } = useGenerationProgress(
    studioPhase,
    mode === "simulate" ? "code-studio-simulate" : "code-studio-generate"
  );

  const simulateTerminalRef = useRef<HTMLDivElement | null>(null);
  const generateOutputRef = useRef<HTMLDivElement | null>(null);

  // Synchronous re-entrancy guard: `isLoading` (state) can't close the window
  // between a click and React's next commit, so a fast double-click/tap can
  // fire the handler twice before the button's `disabled` prop actually takes
  // effect, sending two requests to /api/code-studio for one click. A ref
  // mutates immediately, closing that window regardless of render timing —
  // same pattern used by useSinglePracticalForm/useBulkPracticalGeneration/
  // DownloadPdfButton. One ref covers both actions below since only one of
  // them can ever be in flight at a time (they share `isLoading`).
  const inFlightRef = useRef(false);

  async function runSimulation() {
    if (inFlightRef.current || !canRunSimulation) return;
    inFlightRef.current = true;
    setIsLoading(true);
    setError(null);
    setSimulateOutput("");
    setSimulateOutputReady(false);
    setSimulateEngine(null);

    try {
      const res = await fetch("/api/code-studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "simulate",
          language: effectiveLanguage,
          code: simulateInput,
          programInputs: simulateProgramInputs,
          ...(additionalInstructions.trim() ? { additionalInstructions: additionalInstructions.trim() } : {})
        })
      });
      const result = await readApiResponse<{ output?: string; engine?: "sandbox" | "ai" }>(
        res,
        "Failed to simulate output."
      );
      if (!result.ok) throw new Error(result.error);
      setSimulateOutput(result.data.output ?? "");
      setSimulateEngine(result.data.engine ?? "ai");
      setSimulateOutputReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to simulate output.");
      setSimulateOutputReady(false);
      setSimulateEngine(null);
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  }

  async function generateCode() {
    if (inFlightRef.current || !canGenerateCode) return;
    inFlightRef.current = true;
    setIsLoading(true);
    setError(null);
    setGenerateResult(null);
    setGenerateOutputReady(false);

    try {
      const res = await fetch("/api/code-studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "generate",
          language: effectiveLanguage,
          prompt: generatePrompt,
          ...(additionalInstructions.trim() ? { additionalInstructions: additionalInstructions.trim() } : {})
        })
      });
      const result = await readApiResponse<Partial<GenerateResult>>(res, "Failed to generate code.");
      if (!result.ok) throw new Error(result.error);
      setGenerateResult({
        code: result.data.code ?? "",
        output: result.data.output ?? ""
      });
      setGenerateOutputReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate code.");
      setGenerateOutputReady(false);
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  }

  async function copyText(value: string, type: "code" | "output") {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    if (type === "code") {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1200);
      return;
    }
    setCopiedOutput(true);
    setTimeout(() => setCopiedOutput(false), 1200);
  }

  async function downloadOutputAsImage(ref: RefObject<HTMLDivElement | null>) {
    const el = ref.current;
    if (!el || imageExportInFlight.current) return;
    imageExportInFlight.current = true;
    setExportingImage(true);
    setError(null);
    try {
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(el, {
        backgroundColor: getComputedStyle(el).backgroundColor,
        scale: 2
      });
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = "labdraft-output.png";
      link.click();
    } catch {
      setError("Could not download the output image. Please try again.");
    } finally {
      imageExportInFlight.current = false;
      setExportingImage(false);
    }
  }


  return (
    <main className="relative min-h-screen text-ld-text" data-accent="cyan">
      

      <div className="page-fade-in relative z-[1] mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 sm:pb-28 sm:pt-12 md:pb-32">
        <header className="mb-8">
          <Eyebrow>Code Studio</Eyebrow>
          <h1 className="mt-3 font-display text-ldTitle font-bold text-ld-text">Code Studio</h1>
          <p className="mt-3 max-w-2xl text-ldLead text-ld-text2">
            Simulate terminal output or generate code in Python, C++, Java, and more — with an
            IDE-style workspace.
          </p>
        </header>

        {/* Same stage treatment as the generator. Code Studio has no lab-type
            or single/bulk choice, so it opens at Details and advances to
            Generate then Export as a run completes — driven by the same
            PracticalStep union rather than a parallel notion of progress. */}
        <StageBar
          current={isLoading ? "generate" : studioReady ? "export" : "details"}
          className="mb-8"
        />

        <div className="studio-workspace rounded-ldLg border border-ld-border bg-ld-surface p-5 sm:p-8">
          <div className="block">
            <span className="mb-2 block font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">Generation Mode</span>
            <FluidTabs
              value={generationMode}
              onChange={setGenerationMode}
              options={[
                { value: "single", label: "Single Technology" },
                { value: "stack", label: "Technology Stack" }
              ]}
              ariaLabel="Generation mode"
            />
          </div>

          <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <FluidTabs
              value={mode}
              onChange={(next) => {
                setMode(next);
                setError(null);
              }}
              options={[
                { value: "simulate", label: "Simulate Output" },
                { value: "generate", label: "Generate Code" }
              ]}
              ariaLabel="Studio mode"
            />
            <div className="block w-full sm:w-auto">
              <span className="mb-2 block font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">
                {generationMode === "stack" ? "Technology Stack" : "Language"}
              </span>
              {generationMode === "single" ? (
                <TechSelect
                  id="code-studio-language"
                  ariaLabel="Language"
                  value={language}
                  onChange={setLanguage}
                  options={TECHNOLOGIES}
                  className="w-full sm:min-w-[220px]"
                />
              ) : (
                <TechMultiSelect
                  id="code-studio-stack"
                  ariaLabel="Technology stack"
                  value={stack}
                  onChange={setStack}
                  options={TECHNOLOGIES}
                  min={MIN_STACK_SIZE}
                  max={MAX_STACK_SIZE}
                  className="w-full sm:min-w-[280px]"
                />
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2 border-t border-ld-border pt-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
            <div>
              <label htmlFor="code-studio-terminal-style" className="block font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-text2">
                Terminal appearance
              </label>
              <p className="mt-1 text-xs leading-relaxed text-ld-text2">
                Display only. Code execution depends on the selected technology and available runtime.
              </p>
            </div>
            <GlassSelect
              id="code-studio-terminal-style"
              ariaLabel="Terminal appearance"
              value={terminalStyle}
              onChange={chooseTerminalStyle}
              options={STUDIO_TERMINAL_STYLES.map(({ value, label }) => ({ value, label }))}
              className="w-full shrink-0 sm:w-[230px]"
            />
          </div>

          <div className="mt-5">
            <ExecutionPathField
              idPrefix="code-studio-exec-path"
              enabled={showExecutionPath}
              onToggle={setShowExecutionPath}
              value={executionPath}
              onChange={setExecutionPath}
            />
          </div>

          <div className="mt-5">
            <AdditionalInstructionsField
              idPrefix="code-studio-instructions"
              value={additionalInstructions}
              onChange={setAdditionalInstructions}
              placeholder='e.g., "Assume Python 3.11", "Add inline comments", "Keep it beginner-friendly"...'
            />
          </div>

          {mode === "simulate" ? (
            <section className="mt-8 space-y-6">
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="card-ld card-ld-static hover:!translate-y-0 overflow-hidden !p-0">
                  <VsCodeChrome variant="editor" language={effectiveLanguage} />
                  <textarea
                    aria-label="Code or commands to simulate"
                    value={simulateInput}
                    onChange={(e) => setSimulateInput(e.target.value)}
                    placeholder="Paste your code/commands here..."
                    spellCheck={false}
                    className="ide-editor-textarea min-h-[300px]"
                  />
                </div>

                <div className="studio-terminal card-ld card-ld-static hover:!translate-y-0 overflow-hidden !p-0" data-terminal-style={terminalStyle}>
                  <VsCodeChrome variant="terminal" terminalStyle={terminalStyle} isSimulated={simulateEngine === "ai"} />
                  <div ref={simulateTerminalRef} className="ide-terminal-body" role="log" aria-label="Simulation output" aria-live="polite">
                    {activeExecutionPath ? (
                      <div className="mb-2 whitespace-pre-wrap break-words text-ld-ideMuted">
                        {activeExecutionPath}&gt;
                      </div>
                    ) : null}
                    {simulateOutput}
                  </div>
                  {simulateOutputReady && simulateEngine ? (
                    <div className="ide-panel-note px-3 py-1.5 text-[11px]">
                      {simulateEngine === "sandbox"
                        ? "✓ Real execution in a secure sandbox"
                        : "⚠ AI-predicted output — may differ from real execution"}
                      {!simulateOutput ? " · No text was produced" : ""}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="card-ld card-ld-static hover:!translate-y-0">
                <label className="block">
                  <span className="tag-label mb-3 flex items-center gap-2 !normal-case">
                    <IconInput className="text-ld-accent" />
                    Program Inputs (optional)
                  </span>
                  <textarea
                    value={simulateProgramInputs}
                    onChange={(e) => setSimulateProgramInputs(e.target.value)}
                    placeholder={`If your code uses input(), enter values here,\none per line.\nExample:\n1\n98.6`}
                    spellCheck={false}
                    rows={5}
                    className="ide-editor-textarea min-h-[120px] rounded-xl"
                  />
                  <p className="mt-2 text-xs leading-relaxed text-ld-text2">
                    Values passed in order program requests them.
                  </p>
                </label>
                <button
                  type="button"
                  disabled={!canRunSimulation || isLoading}
                  onClick={runSimulation}
                  className="btn-ld-coral mt-5 w-full rounded-full px-6 py-3.5 sm:w-auto"
                >
                  {isLoading ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="spinner-thin spinner-on-dark" />
                      Running...
                    </span>
                  ) : (
                    "Run"
                  )}
                </button>

                {showStudioStages ? (
                  <GenerationProgress
                    stages={studioStages}
                    phase={studioPhase === "success" ? "success" : "loading"}
                    className="mt-5"
                  />
                ) : null}
              </div>

              {simulateOutputReady && !isLoading ? (
                <button
                  type="button"
                  onClick={() => downloadOutputAsImage(simulateTerminalRef)}
                  disabled={exportingImage}
                  className="btn-ld-ghost inline-flex w-full items-center justify-center gap-2 sm:w-auto"
                >
                  {exportingImage ? "Preparing image..." : "Download Output as Image"}
                </button>
              ) : null}
            </section>
          ) : (
            <section className="mt-8 grid gap-6 lg:grid-cols-2">
              <div className="card-ld card-ld-static hover:!translate-y-0">
                <label className="block">
                  <span className="mb-2 block font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">Prompt</span>
                  <textarea
                    value={generatePrompt}
                    onChange={(e) => setGeneratePrompt(e.target.value)}
                    placeholder='e.g. "write a program to reverse a string"'
                    className="input-ld min-h-[160px] resize-y"
                  />
                </label>
                <button
                  type="button"
                  disabled={!canGenerateCode || isLoading}
                  onClick={generateCode}
                  className="btn-ld-coral mt-5 w-full rounded-full px-6 py-3.5 sm:w-auto"
                >
                  {isLoading ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="spinner-thin spinner-on-dark" />
                      Generating...
                    </span>
                  ) : (
                    "Generate"
                  )}
                </button>

                {showStudioStages ? (
                  <GenerationProgress
                    stages={studioStages}
                    phase={studioPhase === "success" ? "success" : "loading"}
                    className="mt-5"
                  />
                ) : null}
              </div>

              <div className="space-y-5">
                <div className="card-ld card-ld-static hover:!translate-y-0 overflow-hidden !p-0">
                  <div className="vscode-chrome relative z-[2] flex items-center justify-between px-3 py-2">
                    <span className="vscode-chrome-label text-[11px] font-medium">Generated Code</span>
                    <button
                      type="button"
                      onClick={() => copyText(generateResult?.code ?? "", "code")}
                      className="rounded-lg border border-ld-ideBorder px-2.5 py-1 text-xs font-medium text-ld-ideDim transition-colors hover:border-ld-ideBorderHover hover:text-ld-ideText"
                    >
                      {copiedCode ? "Copied!" : "Copy"}
                    </button>
                  </div>
                  <pre className="code-block-dark max-h-[220px] overflow-x-auto whitespace-pre-wrap p-4 font-mono text-ld13 leading-relaxed">
                    <code>{generateResult?.code || "// Generated code will appear here..."}</code>
                  </pre>
                </div>

                <div className="studio-terminal card-ld card-ld-static hover:!translate-y-0 overflow-hidden !p-0" data-terminal-style={terminalStyle}>
                  <VsCodeChrome variant="terminal" terminalStyle={terminalStyle} isSimulated={generateOutputReady} />
                  <div ref={generateOutputRef} className="ide-terminal-body min-h-[160px]" role="log" aria-label="Expected output" aria-live="polite">
                    {activeExecutionPath ? (
                      <div className="mb-2 whitespace-pre-wrap break-words text-ld-ideMuted">
                        {activeExecutionPath}&gt;
                      </div>
                    ) : null}
                    {generateResult?.output}
                  </div>
                  {generateOutputReady ? (
                    <div className="ide-panel-note px-3 py-1.5 text-[11px]">
                      ⚠ AI-predicted expected output — may differ from real execution
                      {!generateResult?.output ? " · No text was predicted" : ""}
                    </div>
                  ) : null}
                </div>

                {generateOutputReady && !isLoading ? (
                  <button
                    type="button"
                    onClick={() => downloadOutputAsImage(generateOutputRef)}
                    disabled={exportingImage}
                    className="btn-ld-ghost inline-flex w-full items-center justify-center gap-2 sm:w-auto"
                  >
                    {exportingImage ? "Preparing image..." : "Download Output as Image"}
                  </button>
                ) : null}
              </div>
            </section>
          )}

          {error ? (
            <div className="panel-ld mt-6 p-4 text-sm text-ld-text">
              {error}
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}

export default function CodeStudioPage() {
  // useSearchParams requires a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <CodeStudioInner />
    </Suspense>
  );
}
