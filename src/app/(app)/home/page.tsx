"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass, Disc3, MessageSquare, Radio, Sparkles } from "lucide-react";
import {
  fetchMusicRooms,
  fetchMyListeningMemories,
  listMyConversations,
} from "@/adapters/supabase/repository";
import type { ConversationSummary, ListeningSession, MusicRoom } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { formatConversationTime } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  const userId = useAppStore((s) => s.userId);
  const profile = useAppStore((s) => s.profile);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [rooms, setRooms] = useState<MusicRoom[]>([]);
  const [memories, setMemories] = useState<ListeningSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setLoading(true);
    Promise.all([
      listMyConversations(userId).catch(() => []),
      fetchMusicRooms().catch(() => []),
      fetchMyListeningMemories().catch(() => []),
    ]).then(([convs, rms, mems]) => {
      if (!active) return;
      setConversations(convs.slice(0, 6));
      setRooms(rms.slice(0, 4));
      setMemories(mems.slice(0, 3));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const greetingName = profile?.display_name?.split(" ")[0] || profile?.username || "";

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
              {greetingName ? `Hi, ${greetingName}` : "Home"}
            </h1>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link href="/messages">
              <Button variant="secondary" size="sm">
                <MessageSquare className="h-3.5 w-3.5" />
                Chats
              </Button>
            </Link>
            <Link href="/rooms">
              <Button variant="primary" size="sm">
                <Disc3 className="h-3.5 w-3.5" />
                Rooms
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {[
            { href: "/messages", icon: MessageSquare, label: "Messages" },
            { href: "/rooms", icon: Disc3, label: "Rooms" },
            { href: "/communities", icon: Radio, label: "Communities" },
            { href: "/stories", icon: Sparkles, label: "Stories" },
          ].map(({ href, icon: Icon, label }) => (
            <Link
              key={href}
              href={href}
              className="flex min-w-0 items-center gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-3.5 transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--bg-elevated)]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                <Icon className="h-4 w-4" />
              </span>
              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{label}</span>
            </Link>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <section className="min-w-0 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Recent Chats</h2>
              <Link href="/messages" className="inline-flex shrink-0 items-center gap-1 text-xs text-[var(--accent)] hover:underline">
                All <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {loading ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">Loading...</p>
            ) : conversations.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs text-[var(--text-muted)]">No chats yet.</p>
                <Link href="/discover" className="mt-3 inline-block">
                  <Button size="sm" variant="outline">
                    <Compass className="h-3.5 w-3.5" />
                    Discover
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {conversations.map((item) => {
                  const title =
                    item.conversation.kind === "direct"
                      ? item.peer?.display_name || "Chat"
                      : item.conversation.title || "Group";
                  return (
                    <Link
                      key={item.conversation.id}
                      href={`/messages/${item.conversation.id}`}
                      className="flex items-center justify-between gap-3 py-2.5 hover:opacity-90 transition-opacity"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={title} seed={item.conversation.id} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{title}</div>
                          <div className="truncate text-[11px] text-[var(--text-muted)]">
                            {item.conversation.last_message_preview || "Empty"}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {formatConversationTime(item.conversation.last_message_at)}
                        </span>
                        {item.membership.unread_count > 0 && (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white">
                            {item.membership.unread_count}
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <section className="min-w-0 space-y-4 lg:col-span-5">
            <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Rooms</h2>
                <Link href="/rooms" className="shrink-0 text-xs text-[var(--accent)] hover:underline">
                  View
                </Link>
              </div>
              {rooms.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-xs text-[var(--text-muted)]">No active rooms.</p>
                  <Link href="/rooms" className="mt-3 inline-block">
                    <Button size="sm" variant="primary">New room</Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {rooms.map((room) => (
                    <Link
                      key={room.id}
                      href={`/rooms/${room.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3 hover:border-[var(--accent)]/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">{room.title}</div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {room.current_track?.title ?? "Idle"} · {room.mood}
                        </div>
                      </div>
                      <Badge variant={room.is_playing ? "success" : "default"} className="shrink-0">
                        {room.is_playing ? "Live" : "Idle"}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {memories.length > 0 && (
              <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
                <h2 className="mb-2.5 text-sm font-semibold">Memories</h2>
                <div className="space-y-2">
                  {memories.map((mem) => (
                    <div key={mem.id} className="rounded-xl bg-[var(--bg-elevated)]/60 p-3 text-xs">
                      <div className="truncate font-semibold text-[var(--text-primary)]">{mem.room_title}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {mem.duration_minutes}m · {mem.tracks_played.length} tracks
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {profile && !profile.is_onboarded && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4">
            <span className="text-xs font-medium text-[var(--text-primary)]">Finish your profile</span>
            <Link href="/onboarding">
              <Button size="sm" variant="primary">Setup</Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
