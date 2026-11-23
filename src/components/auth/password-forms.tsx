"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { api, ApiClientError } from "@/lib/api-client";
import { useHydrated } from "@/hooks/use-hydrated";
import { emailSchema, passwordSchema } from "@/schemas";

const forgotSchema = z.object({ email: emailSchema });

export function ForgotPasswordForm() {
  const hydrated = useHydrated();
  const [sent, setSent] = useState<{ emailConfigured: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.input<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });

  if (sent) {
    return (
      <div className="space-y-4">
        <Alert variant="success" title="Check your inbox">
          If an account exists for that address, we&apos;ve sent a link to reset your password. It expires in one hour.
        </Alert>
        {!sent.emailConfigured && (
          <Alert variant="warning" title="Email delivery isn't configured on this deployment">
            The reset link was written to the server log instead. Set RESEND_API_KEY to send real emails.
          </Alert>
        )}
        <Link href="/login" className="block text-center text-sm text-accent hover:underline">Back to sign in</Link>
      </div>
    );
  }

  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async (values) => {
        setError(null);
        try {
          setSent(await api<{ emailConfigured: boolean }>("/api/auth/password/forgot", { method: "POST", json: values }));
        } catch (err) {
          setError(err instanceof ApiClientError ? err.message : "Something went wrong. Please try again.");
        }
      })}
    >
      {error && <Alert variant="danger" title={error} />}
      <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!form.formState.errors.email} {...form.register("email")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting} disabled={!hydrated}>
        <MailCheck /> Send reset link
      </Button>
      <Link href="/login" className="block text-center text-sm text-fg-muted hover:text-fg">Back to sign in</Link>
    </form>
  );
}

const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.input<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { password: "", confirm: "" } });
  const { errors, isSubmitting } = form.formState;

  if (!token) {
    return (
      <Alert variant="danger" title="This reset link is incomplete">
        Open the link from your email again, or <Link href="/forgot-password" className="underline">request a new one</Link>.
      </Alert>
    );
  }
  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async ({ password }) => {
        setError(null);
        try {
          await api("/api/auth/password/reset", { method: "POST", json: { token, password } });
          router.push("/dashboard?password=reset");
          router.refresh();
        } catch (err) {
          setError(err instanceof ApiClientError ? err.message : "Something went wrong. Please try again.");
        }
      })}
    >
      {error && (
        <Alert variant="danger" title={error}>
          <Link href="/forgot-password" className="underline">Request a new link</Link>
        </Alert>
      )}
      <Field label="New password" htmlFor="password" error={errors.password?.message} hint="At least 10 characters.">
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={errors.confirm?.message}>
        <Input id="confirm" type="password" autoComplete="new-password" aria-invalid={!!errors.confirm} {...form.register("confirm")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={isSubmitting} disabled={!hydrated}>Set new password</Button>
      <p className="text-center text-xs text-fg-subtle">You&apos;ll be signed out on every other device.</p>
    </form>
  );
}
