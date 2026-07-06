"use client";

import { useState, type ReactNode } from "react";
import { GeminiPracticalResult } from "@/lib/gemini";

type Props = {
  result: GeminiPracticalResult;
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
    <section className="card-ld card-ld-static hover:!translate-y-0 !p-5 shadow-[inset_3px_0_0_0_#c5c9d0]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="tag-label text-ld-accent">{title}</h2>
        {action}
      </div>
      <div className="mt-3 text-base leading-relaxed text-ld-text">{children}</div>
    </section>
  );
}

export default function ResultSections({ result }: Props) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    if (!result.code) return;
    await navigator.clipboard.writeText(result.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  return (
    <div className="grid gap-4">
      <Section title="Aim">
        <p className="whitespace-pre-wrap">{result.aim}</p>
      </Section>

      <Section title="Theory">
        <p className="whitespace-pre-wrap">{result.theory}</p>
      </Section>

      <Section title="Algorithm">
        <div className="whitespace-pre-wrap font-mono text-[13px] leading-relaxed text-ld-text2">
          {result.algorithm}
        </div>
      </Section>

      <Section
        title="Code"
        action={
          <button
            type="button"
            onClick={copyCode}
            className="rounded-lg border border-ld-border px-2.5 py-1 text-xs font-medium text-ld-text2 transition-colors hover:border-[#3d4452] hover:text-ld-text"
          >
            {copied ? "Copied!" : "Copy"}
          </button>
        }
      >
        <pre className="max-h-[420px] overflow-x-auto rounded-xl border border-ld-border bg-[#0a0a0c] p-4 font-mono text-[13px] leading-relaxed">
          <code>
            <SyntaxishCode code={result.code} />
          </code>
        </pre>
      </Section>

      <Section title="Expected Output">
        <p className="whitespace-pre-wrap font-mono text-[13px] leading-relaxed text-ld-text2">
          {result.expectedOutput}
        </p>
      </Section>

      <Section title="Conclusion">
        <p className="whitespace-pre-wrap">{result.conclusion}</p>
      </Section>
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
            <span key={i} className="text-ld-warm/85">
              {part}
            </span>
          );
        }
        if (/^\d/.test(part)) {
          return (
            <span key={i} className="text-ld-accent">
              {part}
            </span>
          );
        }
        return (
          <span key={i} className="text-[#b4bcc8]">
            {part}
          </span>
        );
      })}
    </>
  );
}
