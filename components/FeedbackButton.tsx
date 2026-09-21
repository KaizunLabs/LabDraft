"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Feedback } from "@/lib/icons";

/**
 * Small floating action button linking to the dedicated feedback form.
 * It is intentionally absent on the form itself, where it would duplicate
 * the current destination and cover the mobile message field.
 */
export default function FeedbackButton() {
  const pathname = usePathname();

  if (pathname === "/feedback") return null;

  return (
    <Link href="/feedback" className="feedback-fab" aria-label="Send feedback">
      <Feedback size={16} strokeWidth={1.6} aria-hidden />
      <span>Feedback</span>
    </Link>
  );
}
