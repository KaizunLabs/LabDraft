import Link from "next/link";
import LabDraftLogo from "@/components/LabDraftLogo";
import { APP_VERSION_LABEL } from "@/lib/app-version";
import { CONTACT_EMAIL, EMAIL_LINK_PROPS, gmailComposeUrl } from "@/lib/contact";
import { buildGeneralHref, buildProgrammingHref } from "@/lib/search-index";

export default function SiteFooter() {
  return (
    <footer className="footer-ld w-full">
      <div className="mx-auto max-w-6xl px-6 pb-8 pt-[60px]">
        <div className="grid gap-10 md:grid-cols-4 md:gap-8">
          <div>
            <Link href="/" className="inline-flex items-center gap-3">
              <LabDraftLogo className="h-8 w-8 shrink-0 object-contain" width={32} height={32} />
              <span className="text-base font-semibold text-ld-text">LabDraft</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-ld-text2">
              Your AI Lab Manual, Drafted Instantly.
            </p>
          </div>

          <div>
            <p className="mb-4 block font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">Product</p>
            <nav className="flex flex-col gap-3 text-sm font-medium text-ld-text2">
              {/* Deep-linked through the same param vocabulary global search
                  uses (lib/search-index.ts), so a footer link lands on a
                  pre-selected form instead of the generic entry screen. */}
              <Link
                href={buildProgrammingHref({})}
                className="transition-colors hover:text-ld-text"
              >
                Engineering Lab Manual
              </Link>
              <Link href={buildGeneralHref({})} className="transition-colors hover:text-ld-text">
                General Practical
              </Link>
              <Link href="/code-studio" className="transition-colors hover:text-ld-text">
                Code Studio
              </Link>
              <Link
                href={buildProgrammingHref({ mode: "multiple" })}
                className="transition-colors hover:text-ld-text"
              >
                Bulk Generation
              </Link>
              <Link href="/about" className="transition-colors hover:text-ld-text">
                About &amp; How to Use
              </Link>
              <Link href="/pricing" prefetch={false} className="transition-colors hover:text-ld-text">Plans</Link>
            </nav>
          </div>

          <div>
            <p className="mb-4 block font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">Connect</p>
            <nav className="flex flex-col gap-3 text-sm font-medium text-ld-text2">
              <a
                href={gmailComposeUrl({ subject: "LabDraft — Contact" })}
                {...EMAIL_LINK_PROPS}
                className="transition-colors hover:text-ld-text"
              >
                Contact Us
              </a>
              <a
                href={gmailComposeUrl({ subject: "LabDraft — Bug Report" })}
                {...EMAIL_LINK_PROPS}
                className="transition-colors hover:text-ld-text"
              >
                Report a Bug
              </a>
              <a
                href={gmailComposeUrl({ subject: "LabDraft — Feature Request" })}
                {...EMAIL_LINK_PROPS}
                className="transition-colors hover:text-ld-text"
              >
                Request a Feature
              </a>
              <a
                href={gmailComposeUrl()}
                {...EMAIL_LINK_PROPS}
                className="break-all transition-colors hover:text-ld-text"
              >
                {CONTACT_EMAIL}
              </a>
            </nav>
          </div>

          <div>
            <p className="mb-4 block font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">Legal</p>
            <nav className="flex flex-col gap-3 text-sm font-medium text-ld-text2">
              <Link href="/privacy" className="transition-colors hover:text-ld-text">
                Privacy Policy
              </Link>
              <Link href="/terms" className="transition-colors hover:text-ld-text">
                Terms of Service
              </Link>
              <Link href="/refunds" className="transition-colors hover:text-ld-text">
                Refund Policy
              </Link>
              <Link href="/changelog" className="transition-colors hover:text-ld-text">
                Changelog
              </Link>
            </nav>
          </div>
        </div>

        <div className="my-8 h-px w-full bg-ld-border" />

        <div className="flex flex-col gap-3 text-ld12 text-ld-rdFaint sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} LabDraft. All rights reserved.</span>
          <span className="flex items-center gap-3">
            <span>Made by KaizunLabs</span>
            <span aria-hidden className="text-ld-border">
              •
            </span>
            <span>{APP_VERSION_LABEL}</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
