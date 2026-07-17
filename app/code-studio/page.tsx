"use client";

import html2canvas from "html2canvas";
import { useMemo, useRef, useState, type RefObject } from "react";
import GlassSelect from "@/components/GlassSelect";
import MainNavbar from "@/components/MainNavbar";
import PageBackground from "@/components/PageBackground";
import VsCodeChrome from "@/components/VsCodeChrome";
import { IconInput } from "@/components/PracticalIcons";
import { readApiResponse } from "@/lib/api-client";

type StudioMode = "simulate" | "generate";
type StudioLanguage = "Python" | "C" | "C++" | "Java" | "Terminal/Bash" | "Linux Commands";

type GenerateResult = {
  code: string;
  output: string;
};

const languages: StudioLanguage[] = [
  "Python",
  "C",
  "C++",
  "Java",
  "Terminal/Bash",
  "Linux Commands"
];

const languageSelectOptions = languages.map((item) => ({ value: item, label: item }));

export default function CodeStudioPage() {
  const [mode, setMode] = useState<StudioMode>("simulate");
  const [language, setLanguage] = useState<StudioLanguage>("Python");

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
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);

  const canRunSimulation = useMemo(() => simulateInput.trim().length > 0, [simulateInput]);
  const canGenerateCode = useMemo(() => generatePrompt.trim().length > 0, [generatePrompt]);

  const simulateTerminalRef = useRef<HTMLDivElement | null>(null);
  const generateOutputRef = useRef<HTMLDivElement | null>(null);

  async function runSimulation() {
    if (!canRunSimulation) return;
    setIsLoading(true);
    setError(null);
    setSimulateOutput("");
    setSimulateOutputReady(false);

    try {
      const res = await fetch("/api/code-studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "simulate",
          language,
          code: simulateInput,
          programInputs: simulateProgramInputs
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
      setIsLoading(false);
    }
  }

  async function generateCode() {
    if (!canGenerateCode) return;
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
          language,
          prompt: generatePrompt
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
    if (!el) return;
    const canvas = await html2canvas(el, {
      backgroundColor: "#14171b",
      scale: 2
    });
    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = "labdraft-output.png";
    link.click();
  }

  const pillTab = (active: boolean) => `pill-tab${active ? " pill-tab-active" : ""}`;

  return (
    <main className="relative min-h-screen text-ld-text">
      <PageBackground variant="code-studio" />
      <MainNavbar />

      <div className="page-fade-in relative z-[1] mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-8">
          <p className="section-kicker">— CODE STUDIO</p>
          <h1 className="mt-2 text-[clamp(2rem,4vw,3rem)] font-bold tracking-[-0.02em] text-ld-text">
            Code Studio
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-[1.7] text-ld-text2">
            Simulate terminal output or generate code in Python, C++, Java, and more — with an IDE-style
            workspace.
          </p>
        </header>

        <div className="card-ld card-ld-static hover:!translate-y-0 !p-5 sm:!p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="pill-tab-switcher">
              <button
                type="button"
                onClick={() => {
                  setMode("simulate");
                  setError(null);
                }}
                className={pillTab(mode === "simulate")}
              >
                Simulate Output
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("generate");
                  setError(null);
                }}
                className={pillTab(mode === "generate")}
              >
                Generate Code
              </button>
            </div>
            <div className="block w-full sm:w-auto">
              <span className="tag-label mb-2 block">Language</span>
              <GlassSelect
                id="code-studio-language"
                ariaLabel="Language"
                value={language}
                onChange={(v) => setLanguage(v as StudioLanguage)}
                options={languageSelectOptions}
                className="w-full sm:min-w-[220px]"
              />
            </div>
          </div>

          {mode === "simulate" ? (
            <section className="mt-8 space-y-6">
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="card-ld card-ld-static hover:!translate-y-0 overflow-hidden !p-0">
                  <VsCodeChrome variant="editor" language={language} />
                  <textarea
                    value={simulateInput}
                    onChange={(e) => setSimulateInput(e.target.value)}
                    placeholder="Paste your code/commands here..."
                    spellCheck={false}
                    className="ide-editor-textarea min-h-[300px]"
                  />
                </div>

                <div className="card-ld card-ld-static hover:!translate-y-0 overflow-hidden !p-0">
                  <VsCodeChrome variant="terminal" />
                  <div ref={simulateTerminalRef} className="ide-terminal-body">
                    {simulateOutput || "$ Output will appear here..."}
                  </div>
                  {simulateOutputReady && simulateEngine ? (
                    <div className="ide-panel-note px-3 py-1.5 text-[11px]">
                      {simulateEngine === "sandbox"
                        ? "✓ Real execution in a secure sandbox"
                        : "⚠ AI-predicted output — may differ from real execution"}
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
              </div>

              {simulateOutputReady && !isLoading ? (
                <button
                  type="button"
                  onClick={() => downloadOutputAsImage(simulateTerminalRef)}
                  className="btn-ld-ghost inline-flex w-full items-center justify-center gap-2 sm:w-auto"
                >
                  Download Output as Image
                </button>
              ) : null}
            </section>
          ) : (
            <section className="mt-8 grid gap-6 lg:grid-cols-2">
              <div className="card-ld card-ld-static hover:!translate-y-0">
                <label className="block">
                  <span className="tag-label mb-2 block">Prompt</span>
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
              </div>

              <div className="space-y-5">
                <div className="card-ld card-ld-static hover:!translate-y-0 overflow-hidden !p-0">
                  <div className="vscode-chrome relative z-[2] flex items-center justify-between px-3 py-2">
                    <span className="vscode-chrome-label text-[11px] font-medium">Generated Code</span>
                    <button
                      type="button"
                      onClick={() => copyText(generateResult?.code ?? "", "code")}
                      className="rounded-lg border border-[#3a424b] px-2.5 py-1 text-xs font-medium text-[#aeb6bf] transition-colors hover:border-[#59636e] hover:text-white"
                    >
                      {copiedCode ? "Copied!" : "Copy"}
                    </button>
                  </div>
                  <pre className="code-block-dark max-h-[220px] overflow-x-auto whitespace-pre-wrap p-4 font-mono text-[13px] leading-relaxed">
                    <code>{generateResult?.code || "// Generated code will appear here..."}</code>
                  </pre>
                </div>

                <div className="card-ld card-ld-static hover:!translate-y-0 overflow-hidden !p-0">
                  <VsCodeChrome variant="terminal" />
                  <div ref={generateOutputRef} className="ide-terminal-body min-h-[160px]">
                    {generateResult?.output || "$ Expected output will appear here..."}
                  </div>
                  {generateOutputReady ? (
                    <div className="ide-panel-note px-3 py-1.5 text-[11px]">
                      ⚠ AI-predicted expected output — may differ from real execution
                    </div>
                  ) : null}
                </div>

                {generateOutputReady && !isLoading ? (
                  <button
                    type="button"
                    onClick={() => downloadOutputAsImage(generateOutputRef)}
                    className="btn-ld-ghost inline-flex w-full items-center justify-center gap-2 sm:w-auto"
                  >
                    Download Output as Image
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
