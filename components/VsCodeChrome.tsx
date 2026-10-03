import {
  STUDIO_TERMINAL_STYLES,
  type StudioTerminalStyle
} from "@/lib/code-studio-terminal";

type Props = {
  variant: "editor" | "terminal";
  language?: string;
  isSimulated?: boolean;
  terminalStyle?: StudioTerminalStyle;
};

export function VsCodeDots() {
  return (
    <div className="flex items-center gap-1.5" aria-hidden>
      <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
      <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
      <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
    </div>
  );
}

export default function VsCodeChrome({ variant, language, isSimulated, terminalStyle = "mac" }: Props) {
  const style = STUDIO_TERMINAL_STYLES.find((item) => item.value === terminalStyle);
  return (
    <div className="vscode-chrome relative z-[2] flex items-center justify-between gap-3 px-3 py-2">
      <div className="flex min-w-0 items-center gap-3">
        {variant === "editor" || terminalStyle === "mac" ? (
          <VsCodeDots />
        ) : (
          <span className="studio-terminal-mark" aria-hidden="true">
            {terminalStyle === "windows" ? "▣" : ">_"}
          </span>
        )}
        {variant === "editor" ? (
          <span className="vscode-chrome-label truncate text-[11px] font-medium">
            {language ?? "Code"}
          </span>
        ) : (
          <span className="vscode-chrome-label truncate text-[11px] font-medium">{style?.title ?? "Terminal"}</span>
        )}
      </div>
      {isSimulated ? (
        <span className="studio-terminal-badge shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider">
          AI prediction
        </span>
      ) : null}
    </div>
  );
}
