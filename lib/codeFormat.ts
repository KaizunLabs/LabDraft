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

/**
 * Languages where a leading `#` really is a line comment.
 *
 * An ALLOW-list, not a deny-list, and that distinction is load-bearing. The
 * previous rule was "strip `#` unless the language is C/C++/Java", which quietly
 * corrupted every other language that uses `#` for something real: a CSS hex
 * colour (`color: #ff0000`) or id selector (`#hero`) was truncated at the `#`,
 * as was an HTML fragment link (`href="#about"`). That went unnoticed while
 * multi-technology practicals were merged into one blob under a joined language
 * name — the blob matched no known language and got the permissive default.
 *
 * Matching is substring-based on the lowercased name so custom/"Other"
 * languages ("Python 3", "Bash scripting") still resolve correctly.
 */
const HASH_COMMENT_LANGUAGES = [
  "python",
  "bash",
  "shell",
  "terminal",
  "linux command",
  "powershell",
  "ruby",
  "perl",
  "yaml",
  "makefile",
  "dockerfile",
  "r"
];

/** True when `#` should be treated as starting a comment for this language.
 *  Unrecognized languages are deliberately excluded: leaving a stray comment in
 *  is a cosmetic miss, while truncating a line at a `#` that meant something
 *  else destroys the code. */
function usesHashComments(language: string): boolean {
  const lang = language.trim().toLowerCase();
  if (!lang) return false;
  // Exact "r" only — substring matching would hit almost every language name.
  if (lang === "r") return true;
  return HASH_COMMENT_LANGUAGES.some((name) => name !== "r" && lang.includes(name));
}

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

/** Shebang/preprocessor lines survive comment-stripping — syntactically
 *  required, not explanatory (the one case the "no comments" rule itself
 *  carves out). Checked against the trimmed start of a line. */
const PRESERVED_HASH_PREFIXES = [
  "#!",
  "#include",
  "#define",
  "#pragma",
  "#ifdef",
  "#ifndef",
  "#endif",
  "#else",
  "#elif",
  "#if",
  "#undef"
];

/** Truncates `line` at the first occurrence of `token` that isn't inside a
 *  `'...'`/`"..."` string literal — so `print("Room #101")` or a URL string
 *  containing `//` survives, only a real trailing comment is cut. Single-line
 *  quote tracking only (a token inside a triple-quoted multi-line string is a
 *  known, accepted gap — this is a best-effort backstop, not a full parser;
 *  the primary defense is the "no comments" instruction in the generation
 *  prompt itself). */
function stripLineCommentToken(line: string, token: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if ((inSingle || inDouble) && ch === "\\") {
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && line.startsWith(token, i)) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line;
}

/** Strips `/* *\/` and `<!-- -->` comments in a single character-level pass
 *  that tracks `'...'`/`"..."`/`"""..."""`/`'''...'''` string state — unlike
 *  a plain regex, this never treats comment-shaped text sitting inside a
 *  string literal (a URL, or literal HTML shown in an output string) as a
 *  real comment. Runs across the whole value (not line-by-line) since a
 *  block comment can span multiple lines. */
function stripBlockAndHtmlComments(code: string): string {
  let out = "";
  let inSingle = false;
  let inDouble = false;
  let inTripleDouble = false;
  let inTripleSingle = false;
  let inBlock = false;
  let inHtml = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const two = code.slice(i, i + 2);
    const three = code.slice(i, i + 3);
    const four = code.slice(i, i + 4);

    if (inBlock) {
      if (two === "*/") {
        inBlock = false;
        i++;
      }
      continue;
    }
    if (inHtml) {
      if (three === "-->") {
        inHtml = false;
        i += 2;
      }
      continue;
    }
    if (inTripleDouble) {
      out += ch;
      if (three === '"""') {
        out += '""';
        i += 2;
        inTripleDouble = false;
      }
      continue;
    }
    if (inTripleSingle) {
      out += ch;
      if (three === "'''") {
        out += "''";
        i += 2;
        inTripleSingle = false;
      }
      continue;
    }
    if (inSingle) {
      out += ch;
      if (ch === "\\") {
        out += code[i + 1] ?? "";
        i++;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }
    if (inDouble) {
      out += ch;
      if (ch === "\\") {
        out += code[i + 1] ?? "";
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }

    if (three === '"""') {
      inTripleDouble = true;
      out += three;
      i += 2;
      continue;
    }
    if (three === "'''") {
      inTripleSingle = true;
      out += three;
      i += 2;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      out += ch;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      out += ch;
      continue;
    }
    if (two === "/*") {
      inBlock = true;
      i++;
      continue;
    }
    if (four === "<!--") {
      inHtml = true;
      i += 3;
      continue;
    }

    out += ch;
  }
  return out;
}

/**
 * Backstop for the "generated code must not contain comments" rule (see the
 * prompts in app/api/generate/route.ts and app/api/code-studio/route.ts) —
 * the model is told not to emit comments, but nothing in a JSON string
 * contract can enforce that, so every response is swept here regardless of
 * which provider produced it. A best-effort pass tuned for the short
 * educational programs this app generates, not a full per-language parser:
 * block comments (`/* *\/`) and HTML comments (`<!-- -->`) are stripped
 * everywhere; `//` line comments everywhere except Python (which never uses
 * them); `#` line comments ONLY for the languages that actually use `#` that
 * way (see HASH_COMMENT_LANGUAGES) — everywhere else `#` means a hex colour,
 * an id selector, a fragment link or a preprocessor directive, and stripping
 * at it destroyed the line; shebangs and preprocessor lines are preserved as a
 * safety net regardless; Python docstrings sitting in the canonical
 * module/def/class-header position are removed as the "docstrings used as
 * comments" the rule calls out; SQL's `--` is only stripped for SQL, since
 * it's also a valid decrement/subtraction operator elsewhere.
 */
export function stripComments(code: string, language: string): string {
  const isCFamily = BRACE_LANGUAGES.has(language);
  const lang = language.toLowerCase();
  const isPython = lang.includes("python");
  const isSql = lang.includes("sql");

  let out = stripBlockAndHtmlComments(code);

  if (isPython) {
    // Module-level docstring, then any def/class-header docstring.
    out = out.replace(/^[ \t]*("""[\s\S]*?"""|'''[\s\S]*?''')[ \t]*\n?/, "");
    out = out.replace(
      /^([ \t]*(?:def|class)\b[^\n]*:[ \t]*\n)[ \t]*("""[\s\S]*?"""|'''[\s\S]*?''')[ \t]*\n?/gm,
      "$1"
    );
  }

  if (!isPython) {
    out = out
      .split("\n")
      .map((line) => stripLineCommentToken(line, "//"))
      .join("\n");
  }

  if (usesHashComments(language)) {
    out = out
      .split("\n")
      .map((line) => {
        const trimmed = line.trimStart();
        if (PRESERVED_HASH_PREFIXES.some((p) => trimmed.startsWith(p))) return line;
        return stripLineCommentToken(line, "#");
      })
      .join("\n");
  }

  if (isSql) {
    out = out
      .split("\n")
      .map((line) => stripLineCommentToken(line, "--"))
      .join("\n");
  }

  // Trailing whitespace a removed comment left behind, and any resulting run
  // of 2+ blank lines collapsed to one.
  return out
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Returns code safe to hand to any renderer.
 *
 * Guarantees:
 *  - Code that already contains line breaks is returned byte-identical
 *    (aside from CRLF→LF), so well-formed output is never "improved".
 *  - Collapsed C-family code is rebuilt with real line breaks and indentation.
 *  - Anything else is passed through untouched.
 *  - Comments are stripped (see stripComments) regardless of the above —
 *    this is the single boundary every consumer (screen, PDF, DOCX) reads
 *    through, so stripping here applies no matter which AI provider
 *    produced the response.
 */
export function normalizeCodeBlock(code: string, language: string): string {
  const unfenced = stripCodeFence(code).replace(/\r\n?/g, "\n");
  let result = unfenced;
  if (isCollapsed(unfenced) && BRACE_LANGUAGES.has(language)) {
    const reflowed = reflowBraceCode(unfenced);
    // Never return something worse than we started with.
    if (reflowed.includes("\n")) result = reflowed;
  }
  return stripComments(result, language);
}
