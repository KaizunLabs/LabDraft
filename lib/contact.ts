/**
 * Single source of truth for how LabDraft opens an email.
 *
 * Every contact/feedback control links to Gmail's web compose window rather
 * than a `mailto:` URL. `mailto:` hands off to whatever desktop mail client
 * the OS has registered — which on most student machines is nothing at all,
 * so the click appeared to do nothing (see KNOWN_ISSUES). A Gmail compose URL
 * always lands somewhere useful in the browser.
 */

export const CONTACT_EMAIL = "kaizunlabs.ofc@gmail.com";

/**
 * Gmail's web compose endpoint. `view=cm` opens the compose view and `fs=1`
 * makes it a full-screen compose rather than a docked draft; `tf=1` keeps it
 * working when the account is already signed in to a multi-account session.
 */
const GMAIL_COMPOSE_BASE = "https://mail.google.com/mail/?view=cm&fs=1&tf=1";

export type ComposeOptions = {
  subject?: string;
  body?: string;
  to?: string;
};

/** Builds a Gmail compose URL. Every part is encoded, so a subject or body
 *  containing the user's own text (the feedback form) is safe to pass here. */
export function gmailComposeUrl({ subject, body, to = CONTACT_EMAIL }: ComposeOptions = {}): string {
  const params = [`to=${encodeURIComponent(to)}`];
  if (subject) params.push(`su=${encodeURIComponent(subject)}`);
  if (body) params.push(`body=${encodeURIComponent(body)}`);
  return `${GMAIL_COMPOSE_BASE}&${params.join("&")}`;
}

/** Props every email link should carry: Gmail is a different origin, so the
 *  new tab must not get a live `window.opener` handle back into the app. */
export const EMAIL_LINK_PROPS = {
  target: "_blank",
  rel: "noopener noreferrer"
} as const;
