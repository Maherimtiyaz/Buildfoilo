import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { features } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="w-full max-w-sm">
      <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-2 text-fg-muted">Sign in to keep your portfolio current.</p>
      <div className="mt-8">
        <Suspense>
          <AuthForm mode="login" githubEnabled={features.github()} />
        </Suspense>
      </div>
    </div>
  );
}
