"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { useHydrated } from "@/hooks/use-hydrated";
import { api, ApiClientError } from "@/lib/api-client";

const formSchema = z.object({ email: z.string().trim().email("Enter a valid email address").max(254), website: z.string().optional() });
type Values = z.infer<typeof formSchema>;

export function WaitlistForm() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const form = useForm<Values>({ resolver: zodResolver(formSchema), defaultValues: { email: "", website: "" } });
  const { errors, isSubmitting } = form.formState;

  async function onSubmit(values: Values) {
    setError(null);
    const ref = new URLSearchParams(window.location.search).get("ref") ?? undefined;
    try {
      await api("/api/waitlist", { method: "POST", json: { ...values, source: ref } });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong. Please try again.");
    }
  }

  if (done) {
    return (
      <div role="status" className="flex items-start gap-3 rounded-xl border border-border bg-bg-elevated p-5 text-left">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        <div>
          <p className="font-medium">You&apos;re on the list.</p>
          <p className="mt-1 text-sm text-fg-muted">We&apos;ll email you when your invite is ready. Nothing else, no newsletter.</p>
        </div>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4 text-left">
      {error && <Alert variant="danger" title={error} />}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Field label="Email" htmlFor="waitlist-email" error={errors.email?.message} className="flex-1">
          <Input id="waitlist-email" type="email" autoComplete="email" placeholder="you@example.com" className="h-11" aria-invalid={!!errors.email} {...form.register("email")} />
        </Field>
        <Button type="submit" size="lg" className="sm:mt-[26px]" loading={isSubmitting} disabled={!hydrated}>
          Join the waitlist
        </Button>
      </div>
      {/* Honeypot: hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="waitlist-website">Website</label>
        <input id="waitlist-website" tabIndex={-1} autoComplete="off" {...form.register("website")} />
      </div>
      <p className="text-xs text-fg-subtle">
        We only use your email to send your invite. See the <Link href="/privacy" className="text-accent-text underline underline-offset-4 hover:text-fg">privacy policy</Link>.
      </p>
    </form>
  );
}
