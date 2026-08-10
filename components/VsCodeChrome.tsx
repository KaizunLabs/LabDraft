type Props = {
  variant: "editor" | "terminal";
  language?: string;
  isSimulated?: boolean;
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

export default function VsCodeChrome({ variant, language, isSimulated }: Props) {
  return (
    <div className="vscode-chrome relative z-[2] flex items-center justify-between gap-3 px-3 py-2">
      <div className="flex items-center gap-3">
        <VsCodeDots />
        {variant === "editor" ? (
          <span className="vscode-chrome-label text-[11px] font-medium">
            {language ?? "Code"}
          </span>
        ) : (
          <span className="vscode-chrome-label text-[11px] font-medium">Terminal</span>
        )}
      </div>
      {isSimulated ? (
        <span className="rounded bg-ld-elevated/80 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-ld-accent">
          Simulated Output
        </span>
      ) : null}
    </div>
  );
}
