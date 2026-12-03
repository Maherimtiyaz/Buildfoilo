"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useHydrated } from "@/hooks/use-hydrated";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { GitHubIcon } from "@/components/ui/icons";
import { api, ApiClientError } from "@/lib/api-client";
import { loginSchema, signupSchema } from "@/schemas";
import { safeRedirectPath } from "@/lib/validation/url";

const OAUTH_ERRORS: Record<string, string> = {
  oauth_state: "The GitHub sign-in link expired or was tampered with. Please try again.",
  github_denied: "GitHub authorization was cancelled.",
  github_failed: "We couldn't complete the GitHub sign-in. Please try again.",
  github_linked_elsewhere: "That GitHub account is already connected to another Buildfolio account.",
  github_not_configured: "GitHub sign-in isn't configured on this deployment.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
  waitlist_only: "Buildfolio is invite-only during early access. Join the waitlist, or sign in with the email your invite was sent to.",
};

type Mode = "login" | "signup";

export function AuthForm({ mode, githubEnabled }: { mode: Mode; githubEnabled: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeRedirectPath(params.get("next"), "/dashboard");
  const oauthError = params.get("error");
  const [serverError, setServerError] = useState<string | null>(oauthError ? (OAUTH_ERRORS[oauthError] ?? "Sign-in failed. Please try again.") : null);

  const schema = mode === "signup" ? signupSchema : loginSchema;
  type Values = z.input<typeof signupSchema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema as typeof signupSchema),
    defaultValues: { name: "", email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;
  // Until React hydrates, a click would trigger a native form submission.
  // Keep the button disabled so credentials can never end up in a URL.
  const hydrated = useHydrated();

  async function onSubmit(values: Values) {
    setServerError(null);
    try {
      await api(`/api/auth/${mode}`, { method: "POST", json: mode === "signup" ? values : { email: values.email, password: values.password } });
      router.push(mode === "signup" ? "/dashboard?welcome=1" : next);
      router.refresh();
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : "Something went wrong. Please try again.");
    }
  }

  return (
    <div className="space-y-6">
      {serverError && <Alert variant="danger" title={serverError} />}
      {githubEnabled && (
        <>
          <Button asChild variant="secondary" size="lg" className="w-full">
            <a href={`/api/auth/github?next=${encodeURIComponent(mode === "signup" ? "/dashboard" : next)}`}>
              <GitHubIcon /> Continue with GitHub
            </a>
          </Button>
          <div className="flex items-center gap-3 text-xs text-fg-subtle">
            <span className="h-px flex-1 bg-border" /> or use email <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {mode === "signup" && (
          <Field label="Name" htmlFor="name" error={errors.name?.message}>
            <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...form.register("name")} />
          </Field>
        )}
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          hint={mode === "signup" ? "At least 10 characters." : <Link href="/forgot-password" className="text-accent hover:underline">Forgot password?</Link>}
        >
          <Input id="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} aria-invalid={!!errors.password} {...form.register("password")} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting} disabled={!hydrated}>
          {mode === "signup" ? "Create account" : "Sign in"}
        </Button>
      </form>
      <p className="text-center text-sm text-fg-muted">
        {mode === "signup" ? (
          <>Already have an account? <Link href="/login" className="text-accent hover:underline">Sign in</Link></>
        ) : (
          <>New to Buildfolio? <Link href="/signup" className="text-accent hover:underline">Create an account</Link></>
        )}
      </p>
    </div>
  );
}
