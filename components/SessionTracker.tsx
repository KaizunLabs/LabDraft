"use client";

import { useEffect } from "react";
import { trackSession } from "@/lib/labdraft-stats";

export default function SessionTracker() {
  useEffect(() => {
    trackSession();
  }, []);
  return null;
}
