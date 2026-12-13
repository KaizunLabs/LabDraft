"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

export default function PortalButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  async function openPortal() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/billing/portal", { method: "POST", signal: AbortSignal.timeout(15_000) });
      const data = await response.json();
      if (!response.ok || typeof data.url !== "string") throw new Error();
      window.location.assign(data.url);
    } catch {
      setError("Could not open the billing portal. Please try again.");
      setPending(false);
      inFlight.current = false;
    }
  }

  return (
    <div>
      <Button variant="secondary" busy={pending} busyLabel="Opening billing portal…" onClick={openPortal}>
        Manage subscription and billing history
      </Button>
      {error ? <p role="alert" className="mt-2 text-sm text-ld-accent">{error}</p> : null}
    </div>
  );
}
