import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { features } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="w-full max-w-sm">
      <h1 className="text-3xl font-semibold tracking-tight">Build your portfolio</h1>
      <p className="mt-2 text-fg-muted">Create an account, connect GitHub, and publish in minutes.</p>
      <div className="mt-8">
        <Suspense>
          <AuthForm mode="signup" githubEnabled={features.github()} />
        </Suspense>
      </div>
      <p className="mt-8 text-center text-xs text-fg-subtle">
        By continuing you agree to let Buildfolio read the repositories you choose. You can disconnect GitHub and delete your account at any time.
      </p>
    </div>
  );
}
