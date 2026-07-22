import Link from "next/link";

/**
 * Small floating action button, present on every page, linking to the
 * dedicated feedback form. Kept as a plain server-renderable link (no
 * client state) since it's just navigation — the interactive part lives on
 * the /feedback page itself.
 */
export default function FeedbackButton() {
  return (
    <Link href="/feedback" className="feedback-fab" aria-label="Send feedback">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M4 5.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-4.2 3.3a.5.5 0 0 1-.8-.4V16.5H6a2 2 0 0 1-2-2v-9Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
      <span>Feedback</span>
    </Link>
  );
}
