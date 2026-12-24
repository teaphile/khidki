"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Hash, Megaphone, UserPlus } from "lucide-react";
import { fetchCommunityChannels, joinPublicCommunity } from "@/adapters/supabase/repository";
import type { Conversation } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ChatView } from "@/components/chat/chat-view";

export default function CommunityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: communityId } = use(params);
  const userId = useAppStore((s) => s.userId);
  const [channels, setChannels] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    fetchCommunityChannels(communityId)
      .then((chs) => {
        setChannels(chs);
        setSelected(chs[0] ?? null);
      })
      .catch(() => setChannels([]));
  }, [communityId]);

  async function handleJoin() {
    if (!userId) return;
    await joinPublicCommunity(communityId, userId);
    setJoined(true);
    const chs = await fetchCommunityChannels(communityId);
    setChannels(chs);
    setSelected(chs[0] ?? null);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
      {/* Mobile / compact top channel bar */}
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-2 md:hidden">
        <Link href="/communities" className="shrink-0">
          <Button size="icon" variant="ghost" aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {channels.map((ch) => {
            const Icon = ch.channel_type === "announcement" ? Megaphone : Hash;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelected(ch)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors",
                  selected?.id === ch.id
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{ch.title}</span>
              </button>
            );
          })}
        </div>
        <Button size="sm" variant="primary" className="shrink-0" onClick={() => void handleJoin()} disabled={joined}>
          <UserPlus className="h-3.5 w-3.5" />
          {joined ? "Joined" : "Join"}
        </Button>
      </div>

      {/* Desktop channel sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] md:flex lg:w-60">
        <div className="flex h-14 items-center gap-2 border-b border-[var(--border-subtle)] px-3">
          <Link href="/communities">
            <Button size="icon" variant="ghost" aria-label="Back">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <span className="truncate text-xs font-semibold">Channels</span>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {channels.map((ch) => {
            const Icon = ch.channel_type === "announcement" ? Megaphone : Hash;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelected(ch)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors",
                  selected?.id === ch.id
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{ch.title}</span>
              </button>
            );
          })}
        </div>
        <div className="border-t border-[var(--border-subtle)] p-3">
          <Button size="sm" variant="primary" className="w-full" onClick={() => void handleJoin()} disabled={joined}>
            <UserPlus className="h-3.5 w-3.5" />
            {joined ? "Joined" : "Join"}
          </Button>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {selected ? (
          <ChatView conversation={selected} />
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-[var(--text-muted)]">
            Join to view channels.
          </div>
        )}
      </div>
    </div>
  );
}
