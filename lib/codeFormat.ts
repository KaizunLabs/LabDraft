/**
 * Normalizes the `code` field returned by the LLM before it reaches any
 * consumer (on-screen <pre>, PDF, DOCX).
 *
 * Why this exists: the model is asked for "properly formatted code" but
 * nothing in the JSON contract can enforce line breaks — a whole Java class
 * emitted on one 2000-character line is a perfectly valid JSON string. Every
 * renderer downstream then faithfully draws what it was given: one enormous
 * line, hard-wrapped into what looks like a paragraph. Validating here means
 * a single boundary guarantees well-formed code for every consumer, instead
 * of each renderer trying to cope with malformed input.
 */

/** Languages whose statement/block structure is recoverable from punctuation
 *  alone. Everything else (Python's significant indentation, SQL, HTML) can't
 *  be safely re-indented from a collapsed single line, so it is left as-is. */
const BRACE_LANGUAGES = new Set(["C", "C++", "Java"]);

const INDENT = "    ";

/** Real source never nests this deep. Capping stops a pathological input
 *  (thousands of unclosed braces) from expanding indentation until the joined
 *  string exceeds V8's max length and throws. */
const MAX_INDENT_DEPTH = 12;

/** Strips markdown fences the model was told not to emit but sometimes does
 *  anyway. Only touches a fence that wraps the *entire* value, so a fence-like
 *  sequence inside real code is never disturbed. */
function stripCodeFence(code: string): string {
  const trimmed = code.trim();
  if (!trimmed.startsWith("```")) return code;
  const withoutOpen = trimmed.replace(/^```[a-zA-Z0-9+#-]*[ \t]*\r?\n?/, "");
  return withoutOpen.replace(/\r?\n?```$/, "");
}

/**
 * Re-indents C-family source that arrived as a single line.
 *
 * Walks the string once, tracking lexical state, so breaks are only inserted
 * at real statement/block boundaries — never inside a string, char literal,
 * comment, or a `for (;;)` header. This is a structural pass over the token
 * stream, not a pattern match against any particular program.
 */
function reflowBraceCode(code: string): string {
  const out: string[] = [];
  let line = "";
  let depth = 0;
  let parenDepth = 0;
  let inString = false;
  let inChar = false;
  let inLineComment = false;
  let inBlockComment = false;

  const pushLine = () => {
    const text = line.trim();
    if (text) out.push(INDENT.repeat(Math.min(Math.max(0, depth), MAX_INDENT_DEPTH)) + text);
    line = "";
  };

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];

    // --- inside a literal or comment: copy through verbatim ---
    if (inString) {
      line += ch;
      if (ch === "\\") { line += next ?? ""; i++; }
      else if (ch === '"') inString = false;
      continue;
    }
    if (inChar) {
      line += ch;
      if (ch === "\\") { line += next ?? ""; i++; }
      else if (ch === "'") inChar = false;
      continue;
    }
    if (inLineComment) {
      // Known limit: in code with no newlines at all, the point where a //
      // comment ended is information that no longer exists — it cannot be
      // recovered, only guessed. A brace is the one structural signal left,
      // so end it there. (Models that collapse output don't emit // comments
      // in practice; doing so would comment out the rest of their own
      // program, so this path is a safety net rather than a common case.)
      if (ch === "}" || ch === "{") { inLineComment = false; i--; pushLine(); continue; }
      line += ch;
      continue;
    }
    if (inBlockComment) {
      line += ch;
      if (ch === "*" && next === "/") { line += "/"; i++; inBlockComment = false; pushLine(); }
      continue;
    }

    // --- literal / comment openers ---
    if (ch === '"') { inString = true; line += ch; continue; }
    if (ch === "'") { inChar = true; line += ch; continue; }
    if (ch === "/" && next === "/") { inLineComment = true; line += "//"; i++; continue; }
    if (ch === "/" && next === "*") { inBlockComment = true; line += "/*"; i++; continue; }

    // --- structure ---
    if (ch === "(") { parenDepth++; line += ch; continue; }
    if (ch === ")") { parenDepth = Math.max(0, parenDepth - 1); line += ch; continue; }

    if (ch === "{" && parenDepth === 0) {
      // trimEnd first: whitespace collapsing above may already have left a
      // trailing space, and "foo()  {" should read "foo() {".
      line = line.trimEnd();
      line += line ? " {" : "{";
      pushLine();
      depth++;
      continue;
    }
    if (ch === "}" && parenDepth === 0) {
      pushLine();
      depth = Math.max(0, depth - 1);
      line = "}";
      // `} else {`, `} catch {`, `} while (...);` must stay joined to the brace.
      const rest = code.slice(i + 1).match(/^\s*(else\b|catch\b|finally\b|while\b)/);
      if (!rest) pushLine();
      continue;
    }
    if (ch === ";" && parenDepth === 0) {
      line += ";";
      pushLine();
      continue;
    }

    // Collapse the runs of spaces that stood in for line breaks.
    if (/\s/.test(ch)) {
      if (line && !line.endsWith(" ")) line += " ";
      continue;
    }
    line += ch;
  }
  pushLine();
  return out.join("\n");
}

/** True when the model emitted structured code with no line breaks at all. */
function isCollapsed(code: string): boolean {
  if (code.includes("\n")) return false;
  return code.length > 80 && /[;{}]/.test(code);
}

/**
 * Returns code safe to hand to any renderer.
 *
 * Guarantees:
 *  - Code that already contains line breaks is returned byte-identical
 *    (aside from CRLF→LF), so well-formed output is never "improved".
 *  - Collapsed C-family code is rebuilt with real line breaks and indentation.
 *  - Anything else is passed through untouched.
 */
export function normalizeCodeBlock(code: string, language: string): string {
  const unfenced = stripCodeFence(code).replace(/\r\n?/g, "\n");
  if (!isCollapsed(unfenced) || !BRACE_LANGUAGES.has(language)) return unfenced;
  const reflowed = reflowBraceCode(unfenced);
  // Never return something worse than we started with.
  return reflowed.includes("\n") ? reflowed : unfenced;
}
