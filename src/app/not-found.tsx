import Link from "next/link";
import { Logo } from "@/components/ui/icons";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
      <Logo className="size-10" />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-2 text-fg-muted">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <div className="mt-6 flex gap-4 text-sm">
        <Link href="/" className="text-accent hover:underline">Home</Link>
        <Link href="/dashboard" className="text-accent hover:underline">Dashboard</Link>
      </div>
    </main>
  );
}
