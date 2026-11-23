import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/password-forms";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <div className="w-full max-w-sm">
      <h1 className="text-3xl font-semibold tracking-tight">Forgot your password?</h1>
      <p className="mt-2 text-fg-muted">Enter your email and we&apos;ll send you a link to choose a new one.</p>
      <div className="mt-8"><ForgotPasswordForm /></div>
    </div>
  );
}
