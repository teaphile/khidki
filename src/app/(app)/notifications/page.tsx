"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { fetchNotifications, markAllNotificationsRead } from "@/adapters/supabase/repository";
import type { AppNotification } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { cn, formatConversationTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotificationsPage() {
  const userId = useAppStore((s) => s.userId);
  const setUnreadNotifications = useAppStore((s) => s.setUnreadNotifications);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) return;
    fetchNotifications(userId)
      .then((rows) => {
        setItems(rows);
        setUnreadNotifications(rows.filter((n) => !n.is_read).length);
      })
      .finally(() => setLoading(false));
  }, [setUnreadNotifications, userId]);

  async function handleReadAll() {
    if (!userId) return;
    await markAllNotificationsRead(userId);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadNotifications(0);
  }

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Alerts</h1>
          {items.some((n) => !n.is_read) && (
            <Button size="sm" variant="outline" onClick={() => void handleReadAll()}>
              <CheckCheck className="h-3.5 w-3.5" /> Read all
            </Button>
          )}
        </div>

        {loading ? (
          <p className="py-10 text-center text-xs text-[var(--text-muted)]">Loading...</p>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <EmptyState icon={Bell} title="No alerts" description="You're all caught up." />
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((n) => (
              <Link
                key={n.id}
                href={n.link_path || "/home"}
                className={cn(
                  "block rounded-xl border p-4 transition-colors",
                  n.is_read
                    ? "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70"
                    : "border-[var(--accent)]/40 bg-[var(--accent-soft)]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{n.title}</span>
                  <span className="shrink-0 text-[10px] text-[var(--text-muted)]">{formatConversationTime(n.created_at)}</span>
                </div>
                {n.body && <p className="wrap-anywhere mt-1 text-xs text-[var(--text-secondary)]">{n.body}</p>}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
