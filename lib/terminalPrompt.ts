/**
 * Shared "run command" prompt-line formatting for terminal-environment
 * practicals (see lib/ai-types.ts's TerminalStep). One implementation, used
 * by every renderer, so the Kali/Linux prompt looks identical across the
 * on-screen preview, DOCX, and PDF exports.
 *
 * `asciiSafe` exists because jsPDF's built-in Courier font only supports the
 * WinAnsi/Latin-1 glyph range — the real Kali prompt's box-drawing
 * characters (┌──/└─) and the "㉿" glyph fall outside it and silently break
 * the rest of that text run when drawn. DOCX (Word renders full Unicode)
 * and the on-screen preview (browser CSS, same) use the real prompt;
 * lib/labManualPdf.ts is the only caller that passes `asciiSafe: true`.
 */
export function stepPromptLines(
  command: string,
  environment: "linux" | "kali",
  asciiSafe = false
): string[] {
  if (environment === "kali") {
    return asciiSafe
      ? ["--(kali@kali)-[~]", `$ ${command}`]
      : ["┌──(kali㉿kali)-[~]", `└─$ ${command}`];
  }
  return [`user@host:~$ ${command}`];
}

/** True for any prompt/command line produced by stepPromptLines above (either
 *  variant) — the shared "should this line render as prompt-white instead of
 *  output-green" test used by both the DOCX and PDF terminal renderers. */
export function isPromptLine(line: string): boolean {
  return (
    /^\s*┌──/.test(line) ||
    /^\s*└─\$/.test(line) ||
    /^\s*--\(kali@kali\)/.test(line) ||
    /^\s*\$\s/.test(line) ||
    /^[^\s]+@[^\s]+:.*\$\s/.test(line)
  );
}
