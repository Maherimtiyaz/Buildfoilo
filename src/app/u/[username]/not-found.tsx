import Link from "next/link";

export default function PortfolioNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-fg-subtle">404</p>
      <h1 className="mt-3 font-serif text-5xl">Nothing here yet</h1>
      <p className="mt-3 max-w-md text-fg-muted">This portfolio doesn&apos;t exist or hasn&apos;t been published.</p>
      <Link href="/" className="mt-8 text-sm text-accent hover:underline">Build your own with Buildfolio →</Link>
    </main>
  );
}
