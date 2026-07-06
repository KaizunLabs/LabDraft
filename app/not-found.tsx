import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page-fade-in mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <p className="section-kicker">— 404</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ld-text">Page not found</h1>
      <p className="mt-3 text-sm leading-relaxed text-ld-text2">
        The page you are looking for does not exist or may have been moved.
      </p>
      <Link href="/" className="btn-ld-primary mt-8">
        Back to home
      </Link>
    </main>
  );
}
