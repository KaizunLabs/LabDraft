import type {
  ExecutionDescriptor,
  PracticalResult,
  ResolvedPracticalEnvironment,
  TerminalOs
} from "@/lib/ai-types";

type BuildExecutionOptions = {
  practicalNumber: number;
  language: string;
  code?: string;
  programInputs?: string[];
  environment?: ResolvedPracticalEnvironment;
  terminalOs?: TerminalOs;
};

function safeBaseName(practicalNumber: number): string {
  const number = Number.isFinite(practicalNumber) && practicalNumber > 0
    ? Math.floor(practicalNumber)
    : 1;
  return `practical${number}`;
}

export function extractJavaPublicClassName(code: string | undefined): string | null {
  if (!code) return null;
  const publicClass = code.match(
    /\bpublic\s+(?:(?:abstract|final|sealed|strictfp)\s+)*class\s+([A-Za-z_$][\w$]*)/
  );
  if (publicClass) return publicClass[1];

  const anyClass = code.match(/\bclass\s+([A-Za-z_$][\w$]*)/);
  return anyClass?.[1] ?? null;
}

function usesWindowsCommands(
  environment: ResolvedPracticalEnvironment | undefined,
  terminalOs: TerminalOs | undefined
): boolean {
  return (
    environment === "powershell" ||
    environment === "cmd" ||
    (environment !== "bash" && environment !== "linux" && environment !== "kali" && terminalOs === "windows")
  );
}

function commandSeparator(
  environment: ResolvedPracticalEnvironment | undefined,
  terminalOs: TerminalOs | undefined
): string {
  if (environment === "cmd") return " && ";
  return environment === "powershell" || terminalOs === "windows" ? "; " : " && ";
}

export function buildExecutionDescriptor({
  practicalNumber,
  language,
  code,
  programInputs = [],
  environment = "ide",
  terminalOs
}: BuildExecutionOptions): ExecutionDescriptor {
  const base = safeBaseName(practicalNumber);
  const windows = usesWindowsCommands(environment, terminalOs);
  const separator = commandSeparator(environment, terminalOs);

  switch (language.trim().toLowerCase()) {
    case "python":
      return { filename: `${base}.py`, command: `python ${base}.py`, inputLines: programInputs };
    case "c": {
      const output = windows ? `${base}.exe` : base;
      const run = windows ? `.\\${output}` : `./${output}`;
      return {
        filename: `${base}.c`,
        command: `gcc ${base}.c -o ${output}${separator}${run}`,
        inputLines: programInputs
      };
    }
    case "c++": {
      const output = windows ? `${base}.exe` : base;
      const run = windows ? `.\\${output}` : `./${output}`;
      return {
        filename: `${base}.cpp`,
        command: `g++ ${base}.cpp -o ${output}${separator}${run}`,
        inputLines: programInputs
      };
    }
    case "java": {
      const entryPoint = extractJavaPublicClassName(code) ?? "Main";
      return {
        filename: `${entryPoint}.java`,
        command: `javac ${entryPoint}.java${separator}java ${entryPoint}`,
        inputLines: programInputs,
        entryPoint
      };
    }
    case "html/css":
      return {
        filename: `${base}.html`,
        command: windows ? `start ${base}.html` : `open ${base}.html`,
        inputLines: programInputs
      };
    case "sql":
      return {
        filename: `${base}.sql`,
        command: `sqlite3 lab.db < ${base}.sql`,
        inputLines: programInputs
      };
    default:
      return {
        filename: `${base}.txt`,
        command: `run ${base}`,
        inputLines: programInputs
      };
  }
}

function primaryCode(result: PracticalResult): string | undefined {
  if (result.code?.trim()) return result.code;
  if (result.codeBlocks?.length) return result.codeBlocks.map((block) => block.code).join("\n\n");
  return undefined;
}

function comparableText(value: string | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Makes model-proposed figures agree with the accepted code/output and drops
 * redundant console captures already represented by the native Output block.
 */
export function reconcileExecutionFigures(
  result: PracticalResult,
  language: string,
  execution: ExecutionDescriptor
): PracticalResult["figures"] {
  const code = primaryCode(result);
  const output = result.expectedOutput ?? "";
  const seen = new Set<string>();

  return result.figures
    ?.filter((figure) => {
      const key = `${figure.section}:${figure.spec.tool}`;
      if (seen.has(key)) return false;
      seen.add(key);

      if (figure.section === "output" && figure.spec.tool === "console") {
        const sameOutput = comparableText(figure.spec.stdout) === comparableText(output);
        if (sameOutput || output.trim()) return false;
      }
      return true;
    })
    .map((figure) => {
      if (figure.spec.tool === "vscode" && code) {
        return {
          ...figure,
          spec: {
            ...figure.spec,
            filename: execution.filename,
            language,
            code,
            terminalOutput: output
          }
        };
      }
      return figure;
    });
}
