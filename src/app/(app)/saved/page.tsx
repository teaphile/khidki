"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Trash2 } from "lucide-react";
import { fetchSavedMessages, removeSavedMessage } from "@/adapters/supabase/repository";
import type { ChatMessage } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { formatConversationTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function SavedItemsPage() {
  const userId = useAppStore((s) => s.userId);
  const [items, setItems] = useState<Array<{ message_id: string; note: string; created_at: string; message: ChatMessage }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) return;
    fetchSavedMessages(userId)
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [userId]);

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Saved</h1>
        {loading ? (
          <p className="py-10 text-center text-xs text-[var(--text-muted)]">Loading...</p>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <EmptyState icon={Bookmark} title="Nothing saved" description="Bookmark messages from any chat." />
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => (
              <div key={item.message_id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[var(--accent)]">
                    {item.message?.sender?.display_name ?? "Saved"} · {formatConversationTime(item.created_at)}
                  </div>
                  <p className="wrap-anywhere mt-1 text-sm text-[var(--text-primary)]">
                    {item.message?.is_encrypted ? "Encrypted message" : item.message?.body || "Attachment"}
                  </p>
                  {item.message?.conversation_id && (
                    <Link href={`/messages/${item.message.conversation_id}`} className="mt-2 inline-block text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)]">
                      Open chat →
                    </Link>
                  )}
                </div>
                {userId && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="shrink-0"
                    onClick={() =>
                      void removeSavedMessage(userId, item.message_id).then(() =>
                        setItems((prev) => prev.filter((x) => x.message_id !== item.message_id))
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
