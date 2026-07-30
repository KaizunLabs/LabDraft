import Link from "next/link";
import { Feedback } from "@/lib/icons";

/**
 * Small floating action button, present on every page, linking to the
 * dedicated feedback form. Kept as a plain server-renderable link (no
 * client state) since it's just navigation — the interactive part lives on
 * the /feedback page itself.
 */
export default function FeedbackButton() {
  return (
    <Link href="/feedback" className="feedback-fab" aria-label="Send feedback">
      <Feedback size={16} strokeWidth={1.6} aria-hidden />
      <span>Feedback</span>
    </Link>
  );
}
