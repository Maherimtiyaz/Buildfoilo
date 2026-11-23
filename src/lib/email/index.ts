import "server-only";
import { env, features } from "@/lib/env";
import { log } from "@/lib/logger";

export type Email = { to: string; subject: string; text: string; html: string };
export type SendResult = { delivered: boolean; via: "resend" | "log" };

/** Test seam: capture outgoing mail instead of sending/logging it. */
let outbox: Email[] | null = null;
export function __captureEmailsForTests(): Email[] {
  outbox = [];
  return outbox;
}

/**
 * Sends through Resend's REST API when RESEND_API_KEY is set. Otherwise the
 * message is written to the server log (local development) and reported as
 * not delivered, so the UI never claims an email went out when it didn't.
 */
export async function sendEmail(email: Email): Promise<SendResult> {
  if (outbox) {
    outbox.push(email);
    return { delivered: true, via: "log" };
  }
  if (!features.email()) {
    log.info("email.not_sent_no_provider", { to: email.to, subject: email.subject, text: email.text });
    return { delivered: false, via: "log" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env().RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env().EMAIL_FROM, to: [email.to], subject: email.subject, text: email.text, html: email.html }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      log.error("email.send_failed", { status: res.status, subject: email.subject });
      return { delivered: false, via: "resend" };
    }
    return { delivered: true, via: "resend" };
  } catch (err) {
    log.error("email.send_failed", { error: err, subject: email.subject });
    return { delivered: false, via: "resend" };
  }
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Simple, accessible transactional layout: one message, one button, the raw link as fallback. */
export function actionEmail(opts: { to: string; subject: string; heading: string; body: string; actionLabel: string; actionUrl: string; footer: string }): Email {
  const { heading, body, actionLabel, actionUrl, footer } = opts;
  const text = `${heading}\n\n${body}\n\n${actionLabel}: ${actionUrl}\n\n${footer}`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#111116">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:12px;padding:32px">
<tr><td><p style="margin:0 0 24px;font-weight:600">Buildfolio</p>
<h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(heading)}</h1>
<p style="margin:0 0 24px;line-height:1.6;color:#5d5d6e">${escapeHtml(body)}</p>
<a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#6d4aff;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${escapeHtml(actionLabel)}</a>
<p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#8a8a9a">If the button doesn't work, copy this link:<br>${escapeHtml(actionUrl)}</p>
<p style="margin:16px 0 0;font-size:12px;color:#8a8a9a">${escapeHtml(footer)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { to: opts.to, subject: opts.subject, text, html };
}
