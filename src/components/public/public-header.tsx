import Link from "next/link";
import { Logo } from "@/components/ui/icons";

export function PreviewBanner({ published, username }: { published: boolean; username: string }) {
  return (
    <div className="border-b border-warning/30 bg-warning-soft px-5 py-2 text-center text-xs text-warning">
      {published ? "You're viewing your live portfolio." : "Preview — this portfolio is unpublished and only visible to you."}{" "}
      <Link href="/dashboard/portfolio" className="font-medium underline underline-offset-2">Edit portfolio</Link>
      <span className="sr-only"> for @{username}</span>
    </div>
  );
}

export function PoweredBy() {
  return (
    <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-fg-subtle hover:text-fg-muted">
      <Logo className="size-4" /> Built with Buildfolio
    </Link>
  );
}
