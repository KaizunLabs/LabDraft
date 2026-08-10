import type { Metadata } from "next";
import { CONTACT_EMAIL, EMAIL_LINK_PROPS, gmailComposeUrl } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Privacy Policy"
};

export default function PrivacyPage() {
  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      
      <div className="mx-auto max-w-3xl px-6 py-16">
        <p className="section-kicker">— LEGAL</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ld-text">Privacy Policy</h1>
        <p className="mt-3 text-sm text-ld-text2">Last updated: July 2026</p>
        <div className="card-ld card-ld-static mt-8 space-y-6 text-sm leading-relaxed text-ld-text2">
          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">1. Information We Collect</h2>
            <p>
              LabDraft collects minimal data to provide its services. When you use the Lab Manual
              Generator, General Practical Generator, or Code Studio, the text and options you provide
              (such as subject, title, aim, and code) are sent to third-party AI provider platforms
              (including Groq, Google Gemini, NVIDIA, and OpenRouter) for processing. Requests may
              be intelligently routed between available providers to ensure reliability. We do not
              store your generated content on our servers after the response is delivered.
            </p>
            <p className="mt-2">
              We track anonymous usage statistics (number of practicals generated, sessions) using
              browser localStorage. This data stays on your device and is never transmitted to us.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">2. How We Use Your Data</h2>
            <ul className="list-inside list-disc space-y-1">
              <li>To generate lab manuals and code output as requested</li>
              <li>To improve site performance and user experience</li>
              <li>To enforce rate limits and prevent abuse</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">3. Third-Party Services</h2>
            <p>
              We integrate with third-party AI provider platforms (including Groq, Google Gemini,
              NVIDIA, and OpenRouter) to process AI generation requests. Your input text is sent to
              these provider services solely to generate your requested content, in accordance with
              their respective terms and privacy policies.
            </p>
            <p className="mt-2">
              The Service is hosted on Vercel. Vercel may collect standard web analytics data such as
              IP addresses and page views.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">4. Cookies &amp; Local Storage</h2>
            <p>
              LabDraft does not use tracking cookies. We use browser localStorage to store your
              personal usage counters (practicals generated, sessions) and sessionStorage for
              navigation state. This data never leaves your browser.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">5. Data Security</h2>
            <p>
              We implement industry-standard security measures including Content Security Policy
              headers, rate limiting, input validation, and HTTPS encryption. However, no method
              of transmission over the internet is 100% secure.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">6. Children&apos;s Privacy</h2>
            <p>
              LabDraft is designed for students of all ages. We do not knowingly collect personal
              information beyond what is necessary to provide the Service.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-ld-text">7. Contact</h2>
            <p>
              For privacy-related questions, contact us at{" "}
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
