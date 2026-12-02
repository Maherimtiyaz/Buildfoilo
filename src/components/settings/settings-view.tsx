"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Database, Download, Lock, Unplug, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { GitHubIcon } from "@/components/ui/icons";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { api, ApiClientError } from "@/lib/api-client";
import { formatRelative } from "@/lib/utils";
import { SessionsCard } from "./sessions-card";

type Props = {
  notice: string | null;
  verifiedNotice: "verified" | "invalid" | "rate_limited" | null;
  emailConfigured: boolean;
  user: { username: string; email: string | null; name: string | null; hasPassword: boolean; emailVerified: boolean };
  github: { configured: boolean; connected: boolean; login: string | null; scopes: string[]; privateReposAuthorized: boolean; connectedAt: string | null; lastSyncedAt: string | null };
  integrations: { ai: boolean; inngest: boolean; storage: string };
  demo: { available: boolean; repositories: number };
};

function Status({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-start gap-3 py-3">
      {ok ? <CheckCircle2 className="mt-0.5 size-4 text-success" /> : <XCircle className="mt-0.5 size-4 text-fg-subtle" />}
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-fg-muted">{detail}</p>
      </div>
    </li>
  );
}

export function SettingsView({ notice, verifiedNotice, emailConfigured, user, github, integrations, demo }: Props) {
  const router = useRouter();
  const [includePrivate, setIncludePrivate] = useState(github.privateReposAuthorized);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirm, setConfirm] = useState("");

  async function act(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  const connectHref = `/api/auth/github?next=/dashboard/settings${includePrivate ? "&private=1" : ""}`;

  return (
    <div className="space-y-6">
      {verifiedNotice === "verified" && <Alert variant="success" title="Email confirmed. Thanks!" />}
      {verifiedNotice === "invalid" && <Alert variant="danger" title="That confirmation link is invalid or has expired">Send a new one from the Account section below.</Alert>}
      {verifiedNotice === "rate_limited" && <Alert variant="warning" title="Too many attempts. Try the link again in a few minutes." />}
      {notice && <Alert variant="warning" title={notice}>Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, or use sample repositories below.</Alert>}

      <Card id="github">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><GitHubIcon className="size-4" /> GitHub</CardTitle>
          <CardDescription>Buildfolio uses the official GitHub API with the minimum scopes needed. Tokens are encrypted at rest and never sent to your browser.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!github.configured ? (
            <p className="text-sm text-fg-muted">GitHub OAuth is not configured on this deployment, so Buildfolio is running in demo mode.</p>
          ) : github.connected ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="success"><CheckCircle2 /> Connected as @{github.login}</Badge>
                {github.privateReposAuthorized ? <Badge variant="warning"><Lock /> Private repositories authorized</Badge> : <Badge variant="neutral">Public repositories only</Badge>}
                <span className="text-xs text-fg-subtle">Connected {formatRelative(github.connectedAt)} · last sync {formatRelative(github.lastSyncedAt)}</span>
              </div>
              <p className="text-xs text-fg-subtle">Granted scopes: <span className="font-mono">{github.scopes.join(", ") || "none"}</span></p>
              <div className="flex flex-wrap gap-2">
                {!github.privateReposAuthorized && (
                  <Button asChild variant="secondary" size="sm"><a href="/api/auth/github?next=/dashboard/settings&private=1"><Lock /> Authorize private repositories</a></Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  loading={busy === "disconnect"}
                  onClick={() =>
                    act("disconnect", async () => {
                      const r = await api<{ revoked: boolean }>("/api/github/disconnect", { method: "POST" });
                      toast.success("GitHub disconnected", { description: r.revoked ? "The OAuth grant was revoked and the stored token deleted." : "The stored token was deleted. You can also revoke access in your GitHub settings." });
                      router.refresh();
                    })
                  }
                >
                  <Unplug /> Disconnect GitHub
                </Button>
              </div>
              <p className="text-xs text-fg-subtle">Disconnecting deletes the stored token. Imported projects and your portfolio stay until you delete them.</p>
            </>
          ) : (
            <>
              <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
                <Checkbox checked={includePrivate} onCheckedChange={(v) => setIncludePrivate(v === true)} className="mt-0.5" />
                <span>
                  <span className="font-medium">Include private repositories</span>
                  <span className="block text-xs text-fg-muted">Requests GitHub&apos;s <code className="font-mono">repo</code> scope, which grants read and write access to private repositories (GitHub offers no read-only option for OAuth apps). Buildfolio only reads. Leave unchecked for public repositories only.</span>
                </span>
              </label>
              <Button asChild><a href={connectHref}><GitHubIcon /> Connect GitHub</a></Button>
            </>
          )}
        </CardContent>
      </Card>

      {demo.available && (
        <Card id="demo">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Database className="size-4" /> Sample data</CardTitle>
            <CardDescription>Fictional repositories for exploring Buildfolio. Always labelled “Sample data”, including on your public portfolio.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">{demo.repositories} sample repositories loaded</Badge>
            <Button size="sm" variant="secondary" loading={busy === "demo"} onClick={() => act("demo", async () => { await api("/api/github/demo", { method: "POST" }); toast.success("Sample repositories loaded"); router.refresh(); })}>
              Load sample repositories
            </Button>
            {demo.repositories > 0 && (
              <Button size="sm" variant="ghost" loading={busy === "demo-remove"} onClick={() => act("demo-remove", async () => { await api("/api/github/demo", { method: "DELETE" }); toast.success("Sample data removed"); router.refresh(); })}>
                Remove sample data
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Integrations</CardTitle><CardDescription>Configured through environment variables on the server.</CardDescription></CardHeader>
        <CardContent>
          <ul className="divide-y divide-border">
            <Status ok={github.configured} label="GitHub OAuth" detail={github.configured ? "Configured" : "Not configured — demo mode available"} />
            <Status ok={integrations.ai} label="Claude API" detail={integrations.ai ? "AI case studies enabled" : "Optional, off — case studies use repository evidence"} />
            <Status ok={integrations.inngest} label="Inngest background jobs" detail={integrations.inngest ? "Jobs run on Inngest with retries" : "Jobs run in-process after each request (fine for development)"} />
            <Status ok={integrations.storage.startsWith("Supabase")} label="File storage" detail={integrations.storage} />
          </ul>
        </CardContent>
      </Card>

      <Card id="account">
        <CardHeader><CardTitle>Account</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p><span className="text-fg-muted">Username:</span> @{user.username} <span className="text-xs text-fg-subtle">(change it in the Portfolio Editor)</span></p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-fg-muted">Email:</span> {user.email ?? "—"}
            {user.email && (user.emailVerified ? <Badge variant="success"><CheckCircle2 /> Verified</Badge> : <Badge variant="warning">Not verified</Badge>)}
            {user.email && !user.emailVerified && (
              <Button
                size="sm"
                variant="secondary"
                loading={busy === "verify"}
                onClick={() =>
                  act("verify", async () => {
                    const r = await api<{ delivered: boolean; alreadyVerified: boolean }>("/api/auth/verify-email/resend", { method: "POST" });
                    if (r.alreadyVerified) toast.success("Your email is already verified");
                    else if (r.delivered) toast.success("Confirmation email sent", { description: "Check your inbox." });
                    else toast.warning("Email delivery isn't configured", { description: emailConfigured ? "The email couldn't be sent. Try again later." : "The confirmation link was written to the server log. Set RESEND_API_KEY to send real emails." });
                  })
                }
              >
                Send confirmation email
              </Button>
            )}
          </div>
          <p><span className="text-fg-muted">Sign-in:</span> {user.hasPassword ? "Email & password" : "GitHub"}{github.connected && user.hasPassword ? " or GitHub" : ""}</p>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button asChild size="sm" variant="secondary"><a href="/api/account/export" download><Download /> Download my data</a></Button>
            {!user.hasPassword && user.emailVerified && (
              <Button asChild size="sm" variant="ghost"><a href="/forgot-password">Add a password</a></Button>
            )}
          </div>
          <p className="text-xs text-fg-subtle">The export is a JSON file with your profile, projects, case studies, release notes, contributions and aggregate analytics. It contains no passwords or tokens.</p>
        </CardContent>
      </Card>

      <SessionsCard />

      <Card className="border-danger/40">
        <CardHeader><CardTitle className="text-danger">Danger zone</CardTitle><CardDescription>Permanently delete your account, projects, portfolio and analytics. This can&apos;t be undone.</CardDescription></CardHeader>
        <CardContent><Button variant="danger" onClick={() => setDeleteOpen(true)}>Delete account</Button></CardContent>
      </Card>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription>Everything is deleted immediately and your GitHub grant is revoked. Type <span className="font-mono text-fg">{user.username}</span> to confirm.</DialogDescription>
          <Field label="Username" htmlFor="confirm" className="mt-4"><Input id="confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></Field>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={confirm !== user.username}
              loading={busy === "delete"}
              onClick={() => act("delete", async () => {
                await api("/api/account", { method: "DELETE", json: { confirm } });
                // Full navigation on purpose: the account no longer exists.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.href = "/";
              })}
            >
              Delete everything
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
