import Link from "next/link";
import { Logo } from "@/components/ui/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { NoncedProviders } from "@/components/nonced-providers";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <NoncedProviders>
    <div className="relative flex min-h-screen flex-col">
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(60%_50%_at_50%_0%,black,transparent)]" aria-hidden />
      <div className="absolute inset-x-0 top-0 h-96 glow" aria-hidden />
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
        <Link href="/" className="flex items-center gap-2.5 font-semibold"><Logo className="size-7" /> Buildfolio</Link>
        <ThemeToggle />
      </header>
      <main className="relative flex flex-1 items-start justify-center px-5 pb-16 pt-8 md:pt-16">{children}</main>
    </div>
    </NoncedProviders>
  );
}
