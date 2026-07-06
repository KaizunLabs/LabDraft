import type { Metadata } from "next";
import MainNavbar from "@/components/MainNavbar";

export const metadata: Metadata = {
  title: "Terms of Service"
};

export default function TermsPage() {
  return (
    <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
      <MainNavbar />
      <div className="mx-auto max-w-3xl px-6 py-16">
        <p className="section-kicker">— LEGAL</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ld-text">Terms of Service</h1>
        <div className="card-ld card-ld-static mt-8 space-y-4 text-sm leading-relaxed text-ld-text2">
          <p>
            By using LabDraft you agree to use generated content responsibly and verify outputs
            before academic submission. This placeholder terms page will be expanded before public
            launch.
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
