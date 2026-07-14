type Props = {
  variant: "editor" | "terminal";
  language?: string;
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

export default function VsCodeChrome({ variant, language }: Props) {
  return (
    <div className="vscode-chrome relative z-[2] flex items-center gap-3 px-3 py-2">
      <VsCodeDots />
      {variant === "editor" ? (
        <span className="vscode-chrome-label flex-1 text-center text-[11px] font-medium">
          {language ?? "Code"}
        </span>
      ) : (
        <span className="vscode-chrome-label text-[11px] font-medium">Terminal</span>
      )}
      {variant === "editor" ? <span className="w-12" aria-hidden /> : null}
    </div>
  );
}
