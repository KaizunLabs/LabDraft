import type { Metadata } from "next";
import { CONTACT_EMAIL, EMAIL_LINK_PROPS, gmailComposeUrl } from "@/lib/contact";
import { pdfAllowancesEnabled } from "@/lib/pdf-download-config";

export const metadata: Metadata = {
  title: "Privacy Policy"
};

export default function PrivacyPage() {
  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      
      <div className="mx-auto max-w-3xl px-6 py-16">
        <p className="section-kicker">— LEGAL</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ld-text">Privacy Policy</h1>
        <p className="mt-3 text-sm text-ld-text2">Last updated December 2026</p>
        <div className="card-ld card-ld-static mt-8 space-y-6 text-sm leading-relaxed text-ld-text2">
          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">1. Information we process</h2>
            <p>
              Generation requests contain the prompts, code, settings, and any reference material you
              submit. LabDraft sends the information needed for a request to its AI providers: Groq,
              Google Gemini, or OpenRouter. A request may move to another available provider if the
              first cannot complete it. Generated content is not automatically added to your Library.
            </p>
            <p className="mt-2">
              If you create an account, Supabase stores your account details. If you explicitly save
              a practical, its content and revisions are stored in your private Library. Saved
              preferences and account usage are also stored. Security audit records may include your
              account email, IP address, browser user agent, and the type of action performed; they
              do not intentionally contain prompts or generated content.
            </p>
            {pdfAllowancesEnabled ? (
              <p className="mt-2">
                For PDF allowances, LabDraft processes the rendered file in memory and stores a
                fingerprint and issuance time so you can download the same document again without
                using another allowance. The PDF itself is not stored by this check.
              </p>
            ) : null}
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">2. How we use this information</h2>
            <ul className="list-inside list-disc space-y-1">
              <li>To generate lab manuals and code output as requested</li>
              <li>To improve site performance and user experience</li>
              <li>To enforce rate limits and prevent abuse</li>
              <li>To maintain accounts, saved work, and security audit records</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">3. Service providers</h2>
            <p>
              We integrate with third-party AI provider platforms (Groq, Google Gemini, and
              OpenRouter) to process AI generation requests. Your input text is sent to
              these provider services solely to generate your requested content, in accordance with
              their respective terms and privacy policies.
            </p>
            <p className="mt-2">
              Vercel hosts the website and processes standard request logs. Vercel Web Analytics
              records aggregated page-view information without third-party analytics cookies.
              Supabase provides account authentication and private data storage.
            </p>
            <p className="mt-2">
              If you subscribe through Paddle, Paddle collects billing and payment details under its{" "}
              <a href="https://www.paddle.com/legal/privacy" className="text-ld-text underline">Privacy Notice</a>.
              LabDraft receives subscription identifiers, plan status, and billing dates from Paddle
              to manage your account access. LabDraft does not receive your full card number.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">4. Cookies and browser storage</h2>
            <p>
              LabDraft uses cookies for signed-in sessions and, when configured, a signed device
              identifier to apply guest usage limits fairly on shared networks. These are functional
              cookies, not advertising cookies. Browser localStorage and sessionStorage hold display
              preferences, draft-related settings, and local usage counters. The local counters are
              not sent as account statistics; server-side usage is counted separately.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">5. Advertising</h2>
            <p>
              LabDraft does not currently load an ad network or use advertising cookies. Before
              introducing ads, we will update this notice and implement the consent controls required
              for the selected provider and the regions where ads are shown.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">6. Security and retention</h2>
            <p>
              We use HTTPS, input validation, access controls, security headers, and rate limits.
              Removing a practical from the Library is reversible, so a deleted item can remain
              stored for restoration. You can contact us about deletion of account data. Security
              audit records may be retained after an account is deleted; an automatic retention
              period for those records is not yet configured.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">7. Children&apos;s privacy</h2>
            <p>
              LabDraft is used for education, but it is not designed to collect information from
              children beyond what is needed to provide the service. Please avoid putting sensitive
              personal information in prompts or uploaded material.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">8. Your questions and requests</h2>
            <p>
              To ask about your data or request access or deletion, contact us at{" "}
              <a
                href={gmailComposeUrl()}
                {...EMAIL_LINK_PROPS}
                className="text-ld-text underline"
              >
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
