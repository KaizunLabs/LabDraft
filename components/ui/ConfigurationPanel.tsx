"use client";

import { useState } from "react";
import { ChevronDown } from "@/lib/icons";
import FluidTabs from "@/components/FluidTabs";

export type ConfigGroup = {
  id: string;
  label: string;
  children: React.ReactNode;
};

export default function ConfigurationPanel({
  title = "CONFIGURATION",
  subtitle = "Advanced settings",
  groups,
  defaultOpen = false,
}: {
  title?: string;
  subtitle?: string;
  groups: ConfigGroup[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [activeTab, setActiveTab] = useState(groups[0]?.id);

  const hasTabs = groups.length > 1;
  const tabOptions = groups.map((g) => ({ value: g.id, label: g.label }));
  const activeContent = groups.find((g) => g.id === activeTab)?.children;

  return (
    <div className="panel-ld !p-0 transition-colors">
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
        <div className="min-w-0 border-t border-ld-border p-5">
          {hasTabs ? (
            <div className="mb-6 border-b border-ld-border pb-6">
              <FluidTabs
                value={activeTab}
                onChange={setActiveTab}
                options={tabOptions}
                ariaLabel="Configuration tabs"
                className="config-tabs"
              />
            </div>
          ) : null}
          <div className="grid gap-6">{activeContent}</div>
        </div>
      ) : null}
    </div>
  );
}
