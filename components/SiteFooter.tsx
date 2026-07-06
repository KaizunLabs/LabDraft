import Link from "next/link";
import LabDraftLogo from "@/components/LabDraftLogo";

export default function SiteFooter() {
  return (
    <footer className="footer-ld w-full">
      <div className="mx-auto max-w-6xl px-6 pb-8 pt-[60px]">
        <div className="grid gap-10 md:grid-cols-3 md:gap-8">
          <div>
            <Link href="/" className="inline-flex items-center gap-3">
              <LabDraftLogo className="h-8 w-8 shrink-0 object-contain" width={32} height={32} />
              <span className="text-base font-semibold text-ld-text">LabDraft</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#4a4f5a]">
              Your AI Lab Manual, Drafted Instantly.
            </p>
          </div>

          <div>
            <p className="tag-label mb-4 block">Product</p>
            <nav className="flex flex-col gap-3 text-sm font-medium text-ld-text2">
              <Link href="/practical" className="transition-colors hover:text-ld-text">
                Lab Manual Generator
              </Link>
              <Link href="/code-studio" className="transition-colors hover:text-ld-text">
                Code Studio
              </Link>
              <Link href="/practical" className="transition-colors hover:text-ld-text">
                Bulk Generation
              </Link>
              <Link href="/practical" className="transition-colors hover:text-ld-text">
                PDF Export
              </Link>
            </nav>
          </div>

          <div>
            <p className="tag-label mb-4 block">Connect</p>
            <nav className="flex flex-col gap-3 text-sm font-medium text-ld-text2">
              <a href="mailto:hello@labdraft.app" className="transition-colors hover:text-ld-text">
                Contact Us
              </a>
              <a href="mailto:bugs@labdraft.app" className="transition-colors hover:text-ld-text">
                Report a Bug
              </a>
              <a href="mailto:features@labdraft.app" className="transition-colors hover:text-ld-text">
                Request a Feature
              </a>
            </nav>
          </div>
        </div>

        <div className="my-8 h-px w-full bg-white/[0.05]" />

        <div className="flex flex-col gap-3 text-[13px] text-[#4a4f5a] sm:flex-row sm:items-center sm:justify-between">
          <span>© 2025 LabDraft. Built for students.</span>
          <span>Made with ♥ in India</span>
        </div>
      </div>
    </footer>
  );
}
