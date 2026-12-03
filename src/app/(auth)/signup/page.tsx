import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { features } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { signupMode } from "@/config/launch";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="w-full max-w-sm">
      <h1 className="text-3xl font-semibold tracking-tight">Build your portfolio</h1>
      <p className="mt-2 text-fg-muted">Create an account, connect GitHub, and publish in minutes.</p>
      {signupMode() === "waitlist" && (
        <div className="mt-6">
          <Alert variant="info" title="Invite-only during early access">
            Use the email your invite was sent to. No invite yet? <Link href="/waitlist" className="text-accent-text underline underline-offset-4 hover:text-fg">Join the waitlist</Link>.
          </Alert>
        </div>
      )}
      <div className="mt-8">
        <Suspense>
          <AuthForm mode="signup" githubEnabled={features.github()} />
        </Suspense>
      </div>
      <p className="mt-8 text-center text-xs text-fg-subtle">
        By continuing you agree to the <Link href="/terms" className="underline underline-offset-4 hover:text-fg">terms</Link> and <Link href="/privacy" className="underline underline-offset-4 hover:text-fg">privacy policy</Link>, and let Buildfolio read the repositories you choose. You can disconnect GitHub and delete your account at any time.
      </p>
    </div>
  );
}
