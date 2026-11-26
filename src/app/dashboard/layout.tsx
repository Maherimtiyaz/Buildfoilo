import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { DashboardShell } from "@/components/dashboard/shell";
import { NoncedProviders } from "@/components/nonced-providers";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <NoncedProviders>
      <DashboardShell user={{ name: user.name, username: user.username, email: user.email, avatarUrl: user.avatarUrl }}>
        {children}
      </DashboardShell>
    </NoncedProviders>
  );
}
