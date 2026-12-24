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
      setError(body.error ?? "Access denied.");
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
      body: JSON.stringify({ actionType, reportId, reason: actionType }),
    });
    if (res.ok) void load();
  }

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <ShieldAlert className="h-9 w-9 text-red-400" />
        <h1 className="mt-3 text-base font-semibold">Restricted</h1>
        <p className="mt-1 max-w-xs text-xs text-[var(--text-secondary)]">{error}</p>
      </div>
    );
  }

  if (!data) {
    return <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-muted)]">Loading...</div>;
  }

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Admin</h1>
          <Badge variant="danger">{data.role}</Badge>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Users", data.telemetry.users],
            ["Chats", data.telemetry.conversations],
            ["Rooms", data.telemetry.musicRooms],
            ["Storage", `${formatBytes(data.telemetry.totalStorageBytes)} / 1 GB`],
          ].map(([label, val]) => (
            <div key={String(label)} className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
              <div className="mt-1 truncate text-base font-semibold sm:text-lg">{val}</div>
            </div>
          ))}
        </div>

        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <h2 className="text-sm font-semibold">Reports ({data.reports.length})</h2>
          {data.reports.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No open reports.</p>
          ) : (
            <div className="space-y-2.5">
              {data.reports.map((r) => (
                <div key={r.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold capitalize">{r.category}</div>
                    <Badge variant={r.status === "open" ? "warning" : "success"}>{r.status}</Badge>
                  </div>
                  <p className="wrap-anywhere mt-1.5 text-[var(--text-secondary)]">{r.description}</p>
                  {r.evidence_excerpt && (
                    <div className="wrap-anywhere mt-2 rounded bg-black/25 p-2 text-[11px] text-[var(--text-muted)]">
                      &ldquo;{r.evidence_excerpt}&rdquo;
                    </div>
                  )}
                  {r.status === "open" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="primary" onClick={() => void handleAction(r.id, "resolve_report")}>Resolve</Button>
                      <Button size="sm" variant="ghost" onClick={() => void handleAction(r.id, "dismiss_report")}>Dismiss</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <h2 className="text-sm font-semibold">Audit Log</h2>
          {data.auditLogs.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No events yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {data.auditLogs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0 truncate font-mono text-[var(--text-primary)]">{log.action}</span>
                  <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{new Date(log.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
