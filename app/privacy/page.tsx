import type { Metadata } from "next";
import MainNavbar from "@/components/MainNavbar";

export const metadata: Metadata = {
  title: "Privacy Policy"
};

export default function PrivacyPage() {
  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      <MainNavbar />
      <div className="mx-auto max-w-3xl px-6 py-16">
        <p className="section-kicker">— LEGAL</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ld-text">Privacy Policy</h1>
        <div className="card-ld card-ld-static mt-8 space-y-4 text-sm leading-relaxed text-ld-text2">
          <p>
            LabDraft helps students generate lab manuals and code output. This placeholder policy
            will be updated before public launch with full details on data collection, storage, and
            third-party AI processing.
          </p>
          <p>
            For questions, contact{" "}
            <a href="mailto:hello@labdraft.app" className="text-ld-text hover:underline">
              hello@labdraft.app
            </a>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
