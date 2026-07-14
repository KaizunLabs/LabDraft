"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { EMPTY_BRANDING, loadBranding, saveBranding, type Branding } from "@/lib/branding";

type BrandingContextValue = {
  branding: Branding;
  update: (patch: Partial<Branding>) => void;
  /** True when the last save was rejected (quota) — branding is session-only. */
  sessionOnly: boolean;
  isOpen: boolean;
  open: () => void;
  close: () => void;
};

const BrandingContext = createContext<BrandingContextValue | null>(null);

export function useBranding(): BrandingContextValue {
  const ctx = useContext(BrandingContext);
  if (!ctx) throw new Error("useBranding must be used inside <BrandingProvider>");
  return ctx;
}

/**
 * Holds the branding (logo + roll no.) applied to every exported page.
 * Restored from localStorage on mount; each change is written back, falling
 * back to session-only state if the browser rejects the write.
 */
export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<Branding>(EMPTY_BRANDING);
  const [sessionOnly, setSessionOnly] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  // Read after mount — localStorage isn't available during SSR.
  useEffect(() => {
    setBranding(loadBranding());
  }, []);

  const update = useCallback(
    (patch: Partial<Branding>) => {
      const next = { ...branding, ...patch };
      setBranding(next);
      setSessionOnly(!saveBranding(next));
    },
    [branding]
  );

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  return (
    <BrandingContext.Provider value={{ branding, update, sessionOnly, isOpen, open, close }}>
      {children}
    </BrandingContext.Provider>
  );
}
