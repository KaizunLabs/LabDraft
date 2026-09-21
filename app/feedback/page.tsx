"use client";

import { useState } from "react";
import { CONTACT_EMAIL, gmailComposeUrl } from "@/lib/contact";

type Category = "Feedback" | "Bug Report" | "Feature Request" | "UI/UX Change";

const CATEGORIES: Category[] = ["Feedback", "Bug Report", "Feature Request", "UI/UX Change"];

const pillTab = (active: boolean) => `pill-tab${active ? " pill-tab-active" : ""}`;

export default function FeedbackPage() {
  const [category, setCategory] = useState<Category>("Feedback");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");

  const canSend = message.trim().length > 0;

  function handleSend() {
    if (!canSend) return;
    const subject = `LabDraft — ${category}`;
    const body = [name.trim() ? `From: ${name.trim()}` : null, "", message.trim()]
      .filter((line) => line !== null)
      .join("\n");
    // Opened in a new tab rather than navigated to, so the user's typed
    // feedback is still here if they come back or Gmail asks them to sign in.
    window.open(gmailComposeUrl({ subject, body }), "_blank", "noopener,noreferrer");
  }

  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-16">
        <p className="section-kicker">— FEEDBACK</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ld-text">Send us your feedback</h1>
        <p className="mt-3 text-sm leading-relaxed text-ld-text2">
          Bugs, feature requests, or anything about the UI you&apos;d like changed — this opens
          Gmail in a new tab with the message ready to send. We read every one.
        </p>

        <div className="card-ld card-ld-static mt-8 p-4 sm:p-6">
          <div className="block">
            <span className="tag-label mb-2 block">What&apos;s this about?</span>
            <div className="pill-tab-switcher feedback-category-grid" role="group" aria-label="Feedback category">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                  className={pillTab(category === c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <label className="mt-5 block">
            <div className="mb-1 text-sm font-medium text-ld-text2">Your name (optional)</div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-ld"
              type="text"
              maxLength={80}
              placeholder="e.g., Priya Sharma"
            />
          </label>

          <label className="mt-5 block">
            <div className="mb-1 text-sm font-medium text-ld-text2">Message</div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="input-ld min-h-[160px] resize-y"
              maxLength={2000}
              placeholder="Tell us what's going on — the more detail, the better."
            />
          </label>

          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            className="btn-ld-coral mt-6 w-full rounded-full disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send Feedback
          </button>
          <p className="mt-3 text-center text-xs text-ld-text2">
            Opens Gmail in a new tab, addressed to {CONTACT_EMAIL}.
          </p>
        </div>
      </div>
    </main>
  );
}
