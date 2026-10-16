import Link from "next/link";
import ButtonLink from "@/components/ui/ButtonLink";

export default function NotFound() {
  return (
    <main className="page-fade-in mx-auto flex min-h-[70vh] w-full max-w-4xl flex-col justify-center px-6 py-16">
      <p className="section-kicker">— PAGE NOT FOUND / 404</p>
      <h1 className="mt-4 max-w-xl font-display text-4xl font-bold tracking-tight text-ld-text sm:text-5xl">
        This page isn&apos;t in the manual.
      </h1>
      <p className="mt-4 max-w-lg text-base leading-relaxed text-ld-text2">
        The address may have changed, or the page may no longer be available. You can return to
        your work from one of the places below.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/" variant="primary">Back to home</ButtonLink>
        <ButtonLink href="/dashboard/practicals" variant="secondary">Open your library</ButtonLink>
      </div>
      <nav aria-label="Other destinations" className="mt-12 border-t border-ld-border pt-6">
        <p className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-rdLabel">Keep drafting</p>
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3 text-sm font-medium">
          <Link href="/practical" className="text-ld-text2 underline-offset-4 hover:text-ld-text hover:underline focus-visible:underline">
            Lab Manual Generator
          </Link>
          <Link href="/code-studio" className="text-ld-text2 underline-offset-4 hover:text-ld-text hover:underline focus-visible:underline">
            Code Studio
          </Link>
          <Link href="/about" className="text-ld-text2 underline-offset-4 hover:text-ld-text hover:underline focus-visible:underline">
            How LabDraft works
          </Link>
        </div>
      </nav>
    </main>
  );
}
