"use client";

import { useCallback, useEffect, useState } from "react";
import { Laptop, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiClientError } from "@/lib/api-client";
import { formatRelative } from "@/lib/utils";

type Session = { id: string; device: string; createdAt: string; lastSeenAt: string; current: boolean };

export function SessionsCard() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSessions((await api<{ sessions: Session[] }>("/api/account/sessions")).sessions);
    } catch {
      setSessions([]);
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  async function revoke(id: string | "others") {
    setBusy(id);
    try {
      if (id === "others") {
        const r = await api<{ revoked: number }>("/api/account/sessions", { method: "DELETE" });
        toast.success(r.revoked ? `Signed out ${r.revoked} other session${r.revoked === 1 ? "" : "s"}` : "No other sessions");
      } else {
        await api(`/api/account/sessions/${id}`, { method: "DELETE" });
        toast.success("Session signed out");
      }
      await load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Couldn't sign out session");
    } finally {
      setBusy(null);
    }
  }

  const others = sessions?.filter((s) => !s.current).length ?? 0;
  return (
    <Card id="sessions">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Active sessions</CardTitle>
          <CardDescription>Devices currently signed in to your account.</CardDescription>
        </div>
        {others > 0 && (
          <Button size="sm" variant="secondary" onClick={() => revoke("others")} loading={busy === "others"}>
            <LogOut /> Sign out other sessions
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {!sessions ? (
          <Skeleton className="h-16" />
        ) : (
          <ul className="divide-y divide-border">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3">
                <Laptop className="size-4 text-fg-subtle" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {s.device} {s.current && <Badge variant="success" className="ml-1.5">This device</Badge>}
                  </p>
                  <p className="text-xs text-fg-subtle">Signed in {formatRelative(s.createdAt)} · active {formatRelative(s.lastSeenAt)}</p>
                </div>
                {!s.current && (
                  <Button size="sm" variant="ghost" onClick={() => revoke(s.id)} loading={busy === s.id}>Sign out</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
