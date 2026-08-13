"use client";

import { useState } from "react";
import { ChevronDown } from "@/lib/icons";

export default function SettingsPanel({
  title,
  subtitle,
  children,
  defaultOpen = false,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="panel-ld overflow-hidden !p-0 transition-colors">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between p-5 text-left outline-none hover:bg-[rgb(var(--ld-bg))]/30 focus-visible:bg-[rgb(var(--ld-bg))]/30"
        aria-expanded={open}
      >
        <div>
          <div className="tag-label text-ld-text">{title}</div>
          {subtitle ? <p className="mt-1 text-xs text-ld-text2">{subtitle}</p> : null}
        </div>
        <ChevronDown
          className={`h-5 w-5 text-ld-muted transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open ? (
        <div className="border-t border-ld-border p-5">
          <div className="grid gap-6">{children}</div>
        </div>
      ) : null}
    </div>
  );
}
