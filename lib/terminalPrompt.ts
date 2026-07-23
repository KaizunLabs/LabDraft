/**
 * Shared "run command" prompt-line formatting for generated terminal output.
 * One implementation, used by every renderer, so the prompt looks identical
 * across the on-screen preview, the rendered screenshot skins, DOCX, and PDF.
 *
 * The user's custom execution path (see ExecutionPathField) is threaded
 * through here as `cwd` and rendered *inside* the prompt —
 * `PS C:\Projects\Python> python calculator.py` — rather than printed as a
 * separate line above the output. A path shown next to a prompt that still
 * reads `C:\Users\Student\Desktop` contradicts itself; embedding it is the
 * only way the setting actually describes where the program ran.
 *
 * `asciiSafe` exists because jsPDF's built-in Courier font only supports the
 * WinAnsi/Latin-1 glyph range — the real Kali prompt's box-drawing
 * characters (┌──/└─) and the "㉿" glyph fall outside it and silently break
 * the rest of that text run when drawn. DOCX (Word renders full Unicode)
 * and the on-screen preview (browser CSS, same) use the real prompt;
 * lib/labManualPdf.ts is the only caller that passes `asciiSafe: true`.
 */

/** Where a Windows/IDE practical runs when the user hasn't set a path. */
export const DEFAULT_WINDOWS_CWD = "C:\\Users\\Student\\Desktop";
/** Where a Linux/Kali practical runs when the user hasn't set a path. */
export const DEFAULT_POSIX_CWD = "~";

/** Trims and strips a trailing slash/backslash, so `C:\Projects\Python\` and
 *  `C:\Projects\Python` produce the same prompt. A path that is nothing but
 *  separators (`/`, `\`) keeps its single separator rather than collapsing
 *  to an empty prompt. */
export function normalizeCwd(path: string | undefined | null): string | null {
  const trimmed = path?.trim();
  if (!trimmed) return null;
  return trimmed.replace(/[\\/]+$/, "") || trimmed.slice(0, 1);
}

/** The Windows PowerShell prompt prefix, e.g. `PS C:\Projects\Python>`. */
export function windowsPrompt(cwd?: string | null): string {
  return `PS ${normalizeCwd(cwd) ?? DEFAULT_WINDOWS_CWD}>`;
}

export function stepPromptLines(
  command: string,
  environment: "linux" | "kali",
  asciiSafe = false,
  cwd?: string | null
): string[] {
  const dir = normalizeCwd(cwd) ?? DEFAULT_POSIX_CWD;
  if (environment === "kali") {
    return asciiSafe
      ? [`--(kali@kali)-[${dir}]`, `$ ${command}`]
      : [`┌──(kali㉿kali)-[${dir}]`, `└─$ ${command}`];
  }
  return [`user@host:${dir}$ ${command}`];
}

/** True for any prompt/command line produced by stepPromptLines or
 *  windowsPrompt above — the shared "should this line render as prompt-white
 *  instead of output-green" test used by the DOCX and PDF terminal renderers
 *  and the on-screen preview. */
export function isPromptLine(line: string): boolean {
  return (
    /^\s*┌──/.test(line) ||
    /^\s*└─\$/.test(line) ||
    /^\s*--\(kali@kali\)/.test(line) ||
    /^\s*\$\s/.test(line) ||
    /^\s*PS\s.*>/.test(line) ||
    /^[^\s]+@[^\s]+:.*\$\s/.test(line)
  );
}

/** The command a student would type to run practical `n` in `language`.
 *  Lives here beside the prompt formatting so the on-screen preview, the PDF
 *  and the DOCX all show the same command for the same practical. */
export function runCommandForPractical(n: number, language: string): string {
  const base = `practical${n}`;
  switch (language) {
    case "Python":
      return `python ${base}.py`;
    case "C":
      return `gcc ${base}.c -o ${base}.exe; .\\${base}.exe`;
    case "C++":
      return `g++ ${base}.cpp -o ${base}.exe; .\\${base}.exe`;
    case "Java":
      return `javac ${base}.java; java ${base}`;
    case "HTML/CSS":
      return `start ${base}.html`;
    case "SQL":
      return `sqlite3 lab.db < ${base}.sql`;
    default:
      return `python ${base}.py`;
  }
}
