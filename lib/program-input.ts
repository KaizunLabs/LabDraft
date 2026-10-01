import {
  PROGRAM_INPUT_MODES,
  type ProgramInputMode
} from "@/lib/ai-types";

export function isProgramInputMode(value: unknown): value is ProgramInputMode {
  return typeof value === "string" &&
    (PROGRAM_INPUT_MODES as readonly string[]).includes(value);
}

const FIXED_VALUE_INTENT =
  /\b(?:hard[- ]?coded|predefined|fixed|constant|built[- ]?in)\s+(?:sample\s+)?(?:value|values|data|input|inputs)\b|\bwithout\s+(?:any\s+)?(?:user\s+)?input\b/i;

const INTERACTIVE_INTENT =
  /\b(?:user\s+input|interactive|menu[- ]driven|calculator|converter|booking|reservation|registration|inventory|banking|atm|quiz|game|login|management\s+system)\b|\b(?:accept|ask|prompt|read|take)\w*\b.{0,28}\b(?:user|input|choice|operand|number|value)\b/i;

export function resolveProgramInputBehavior(
  mode: ProgramInputMode,
  aim: string
): Exclude<ProgramInputMode, "auto"> {
  if (mode !== "auto") return mode;
  if (FIXED_VALUE_INTENT.test(aim)) return "fixed";
  return INTERACTIVE_INTENT.test(aim) ? "interactive" : "fixed";
}

export function codeReadsProgramInput(code: string): boolean {
  return (
    /\b(?:input|raw_input|prompt)\s*\(/.test(code) ||
    /\bnew\s+Scanner\s*\(\s*System\.in\s*\)/.test(code) ||
    /\b(?:BufferedReader|InputStreamReader)\b/.test(code) ||
    /\b(?:readLine|readln)\s*\(/.test(code) ||
    /\b(?:scanf|fgets|getchar)\s*\(/.test(code) ||
    /\b(?:cin\s*>>|getline\s*\(\s*(?:std::)?cin|Console\.ReadLine\s*\()/.test(code) ||
    /\bprocess\.stdin\b/.test(code)
  );
}
