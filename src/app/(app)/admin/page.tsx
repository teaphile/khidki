"use client";

import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import type { UserReport } from "@/core/types";
import { formatBytes } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AdminOverview {
  role: string;
  telemetry: {
    users: number;
    conversations: number;
    musicRooms: number;
    uploadedFiles: number;
    totalStorageBytes: number;
    freeTierStorageCapBytes: number;
  };
  reports: UserReport[];
  auditLogs: Array<{ id: string; action: string; target_type: string; created_at: string; details: Record<string, unknown> }>;
}

export default function AdminPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/admin/overview");
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "Access denied. Admin privileges are enforced server-side.");
      return;
    }
    setData((await res.json()) as AdminOverview);
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAction(reportId: string, actionType: "resolve_report" | "dismiss_report") {
    const res = await fetch("/api/admin/moderate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actionType, reportId, reason: `Moderator marked ${actionType}` }),
    });
    if (res.ok) void load();
  }

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <ShieldAlert className="h-10 w-10 text-red-400" />
        <h1 className="mt-3 text-lg font-semibold">Admin Console Restricted</h1>
        <p className="mt-1 max-w-sm text-xs text-[var(--text-secondary)]">{error}</p>
      </div>
    );
  }

  if (!data) {
    return <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-muted)]">Verifying privileges...</div>;
  }

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Admin & Moderation Console</h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">RBAC role verified server-side against <code>platform_admins</code>.</p>
          </div>
          <Badge variant="danger">{data.role}</Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ["Users", data.telemetry.users],
            ["Conversations", data.telemetry.conversations],
            ["SAATHWAVE Rooms", data.telemetry.musicRooms],
            ["Storage Used", `${formatBytes(data.telemetry.totalStorageBytes)} / 1 GB`],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
              <div className="mt-1 text-lg font-semibold">{val}</div>
            </div>
          ))}
        </div>

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
          <h2 className="text-sm font-semibold">User Reports ({data.reports.length})</h2>
          {data.reports.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No open reports.</p>
          ) : (
            <div className="space-y-2.5">
              {data.reports.map((r) => (
                <div key={r.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold capitalize">{r.category} report</div>
                    <Badge variant={r.status === "open" ? "warning" : "success"}>{r.status}</Badge>
                  </div>
                  <p className="mt-1.5 text-[var(--text-secondary)]">{r.description}</p>
                  {r.evidence_excerpt && (
                    <div className="mt-2 rounded bg-black/25 p-2 text-[11px] text-[var(--text-muted)]">
                      User-submitted excerpt: &ldquo;{r.evidence_excerpt}&rdquo;
                    </div>
                  )}
                  {r.status === "open" && (
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="primary" onClick={() => void handleAction(r.id, "resolve_report")}>Resolve</Button>
                      <Button size="sm" variant="ghost" onClick={() => void handleAction(r.id, "dismiss_report")}>Dismiss</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
          <h2 className="text-sm font-semibold">Administrative Audit Log</h2>
          {data.auditLogs.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No audit events recorded yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {data.auditLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between py-2">
                  <span className="font-mono text-[var(--text-primary)]">{log.action}</span>
                  <span className="text-[11px] text-[var(--text-muted)]">{new Date(log.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
