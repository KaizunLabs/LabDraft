import type { PracticalResult, ScreenshotSpec, TerminalStep } from "@/lib/ai-types";
import { normalizeProblemStatement } from "@/lib/export-text";

export type PracticalQualityIssue = {
  code: "split-metasploit-session" | "http-status-as-proof" | "fabricated-success-claim" | "tool-command-mismatch";
  message: string;
};

const SECURITY_SUCCESS_CLAIM =
  /\b(?:successfully\s+(?:exploited|executed|compromised)|command\s+executed\s+successfully|shell\s+(?:obtained|opened)|target\s+(?:compromised|owned)|meterpreter\s+session\s+\d+\s+opened)\b/i;
const METASPLOIT_STATE_COMMAND = /^(?:use|setg?|unsetg?|show|search|run|exploit|sessions|background)\b/i;

function comparableTokens(value: string): Set<string> {
  const stop = new Set(["the", "and", "for", "with", "using", "from", "into", "that", "this", "practical"]);
  return new Set(
    (value.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? []).filter((token) => !stop.has(token))
  );
}

function hasSharedMeaning(left: string, right: string): boolean {
  const a = comparableTokens(left);
  const b = comparableTokens(right);
  if (a.size === 0 || b.size === 0) return true;
  for (const token of a) if (b.has(token)) return true;
  return false;
}

function titleFromProblem(problemStatement: string): string {
  const words = normalizeProblemStatement(problemStatement)
    .replace(/^(?:to|write\s+a\s+program\s+to)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 10);
  const title = words.join(" ").replace(/[.:;,]+$/, "");
  return title ? title.charAt(0).toUpperCase() + title.slice(1) : "Practical";
}

/** Replaces only a clearly unrelated model title; the problem statement is
 * server-owned, so it is the deterministic source of truth for headings. */
export function reconcilePracticalTitle(result: PracticalResult): void {
  const problem = result.problemStatement?.trim();
  const title = result.title?.trim();
  if (!problem) return;
  if (!title || !hasSharedMeaning(title, problem)) {
    result.title = titleFromProblem(problem);
  }
}

function screenshotToolMatchesCommand(spec: ScreenshotSpec | null | undefined, command: string): boolean {
  if (!spec) return true;
  const expected: Partial<Record<ScreenshotSpec["tool"], RegExp>> = {
    nmap: /\bnmap\b/i,
    jadx: /\bjadx\b/i,
    wireshark: /\b(?:wireshark|tshark)\b/i,
    metasploit: /\b(?:msfconsole|metasploit)\b/i,
    burp: /\b(?:burp|curl|httpie|wget)\b/i
  };
  return expected[spec.tool]?.test(command) ?? true;
}

function assessStep(step: TerminalStep, hasMetasploitContext: boolean): PracticalQualityIssue[] {
  const issues: PracticalQualityIssue[] = [];
  const command = step.command.trim();
  const observation = step.observation.trim();

  if (hasMetasploitContext && METASPLOIT_STATE_COMMAND.test(command)) {
    issues.push({
      code: "split-metasploit-session",
      message: `Metasploit state command ${JSON.stringify(command)} is shown as a separate shell process. Use one self-contained msfconsole invocation (or a resource script) for use/set/run state.`
    });
  }
  if (/\bHTTP\/\d(?:\.\d)?\s+200\b|\bstatus\s*[:=]?\s*200\b/i.test(observation) && SECURITY_SUCCESS_CLAIM.test(observation)) {
    issues.push({
      code: "http-status-as-proof",
      message: "An HTTP 200 response is presented as proof of command execution or exploitation. Show independent returned evidence or state only that the request was accepted."
    });
  }
  if (SECURITY_SUCCESS_CLAIM.test(observation)) {
    issues.push({
      code: "fabricated-success-claim",
      message: "The generated transcript makes an absolute exploitation or shell-success claim. Replace it with conditional expected indicators and clearly simulated example output."
    });
  }
  if (!screenshotToolMatchesCommand(step.screenshot, command)) {
    issues.push({
      code: "tool-command-mismatch",
      message: `The ${step.screenshot?.tool ?? "selected"} screenshot does not match command ${JSON.stringify(command)}.`
    });
  }
  return issues;
}

/** Deterministic semantic checks for tool-dependent terminal practicals.
 * These are intentionally narrow: they reject demonstrably impossible or
 * misleading evidence without pretending to prove arbitrary model content. */
export function validateToolDependentPractical(result: PracticalResult): PracticalQualityIssue[] {
  reconcilePracticalTitle(result);
  const steps = result.steps ?? [];
  if (steps.length === 0) return [];

  result.outputVerification = {
    status: "unverified",
    engine: "model",
    note: "Generated example transcript — not observed from a live target or runtime. Verify commands and results in an authorized lab before submission."
  };

  const hasMetasploitContext = steps.some(
    (step) => /\b(?:msfconsole|metasploit)\b/i.test(step.command) || step.screenshot?.tool === "metasploit"
  );
  const issues = steps.flatMap((step) => assessStep(step, hasMetasploitContext));
  if (result.conclusion && SECURITY_SUCCESS_CLAIM.test(result.conclusion)) {
    issues.push({
      code: "fabricated-success-claim",
      message: "The conclusion makes an absolute exploitation or shell-success claim even though the terminal transcript is simulated and unverified. Use wording such as 'illustrates the workflow' and describe what must be verified."
    });
  }
  return issues;
}

export function qualityRepairInstructions(issues: readonly PracticalQualityIssue[]): string {
  return issues.map((issue, index) => `${index + 1}. ${issue.message}`).join("\n");
}
