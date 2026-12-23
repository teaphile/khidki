"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Compass,
  Disc3,
  MessageSquare,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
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

  const greetingName = profile?.display_name?.split(" ")[0] || profile?.username || "listener";

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--accent)]">
              Welcome back
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
              Hey {greetingName}, what&apos;s playing?
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Jump back into a private conversation or launch a synchronized SAATHWAVE room.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/messages">
              <Button variant="secondary" size="sm">
                <MessageSquare className="h-3.5 w-3.5" />
                Open chats
              </Button>
            </Link>
            <Link href="/rooms">
              <Button variant="primary" size="sm">
                <Disc3 className="h-3.5 w-3.5" />
                SAATHWAVE Rooms
              </Button>
            </Link>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { href: "/messages", icon: MessageSquare, label: "New Message", sub: "1:1 & group chats" },
            { href: "/rooms", icon: Disc3, label: "Listen Together", sub: "Sync audio in real time" },
            { href: "/communities", icon: Radio, label: "Communities", sub: "Channels & threads" },
            { href: "/stories", icon: Sparkles, label: "Stories", sub: "24h private moments" },
          ].map(({ href, icon: Icon, label, sub }) => (
            <Link
              key={href}
              href={href}
              className="group rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-4 transition-all hover:border-[var(--accent)]/50 hover:bg-[var(--bg-elevated)]"
            >
              <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Icon className="h-4 w-4" />
              </div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">{label}</div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{sub}</div>
            </Link>
          ))}
        </div>

        {/* Two-column activity */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Recent Conversations */}
          <section className="lg:col-span-7 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Recent Conversations</h2>
              <Link href="/messages" className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline">
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {loading ? (
              <p className="py-8 text-center text-xs text-[var(--text-muted)]">Loading conversations...</p>
            ) : conversations.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs text-[var(--text-muted)]">No conversations yet.</p>
                <Link href="/discover" className="mt-3 inline-block">
                  <Button size="sm" variant="outline">
                    <Compass className="h-3.5 w-3.5" />
                    Find people on Discover
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {conversations.map((item) => {
                  const title =
                    item.conversation.kind === "direct"
                      ? item.peer?.display_name || "Direct Message"
                      : item.conversation.title || "Group";
                  return (
                    <Link
                      key={item.conversation.id}
                      href={`/messages/${item.conversation.id}`}
                      className="flex items-center justify-between gap-3 py-3 hover:opacity-90 transition-opacity"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={title} seed={item.conversation.id} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{title}</div>
                          <div className="truncate text-[11px] text-[var(--text-muted)]">
                            {item.conversation.last_message_preview || "No messages yet"}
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

          {/* Active SAATHWAVE Rooms */}
          <section className="lg:col-span-5 space-y-5">
            <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold">SAATHWAVE Rooms</h2>
                <Link href="/rooms" className="text-xs text-[var(--accent)] hover:underline">
                  Manage
                </Link>
              </div>
              {rooms.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-xs text-[var(--text-muted)]">No active rooms yet.</p>
                  <Link href="/rooms" className="mt-3 inline-block">
                    <Button size="sm" variant="primary">Create a room</Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {rooms.map((room) => (
                    <Link
                      key={room.id}
                      href={`/rooms/${room.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3 hover:border-[var(--accent)]/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">{room.title}</div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {room.current_track?.title ?? "Queue empty"} · {room.mood}
                        </div>
                      </div>
                      <Badge variant={room.is_playing ? "success" : "default"}>
                        {room.is_playing ? "Live" : "Idle"}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {memories.length > 0 && (
              <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <h2 className="mb-3 text-sm font-semibold">Recent Listening Memories</h2>
                <div className="space-y-2">
                  {memories.map((mem) => (
                    <div key={mem.id} className="rounded-xl bg-[var(--bg-elevated)]/60 p-3 text-xs">
                      <div className="font-semibold text-[var(--text-primary)]">{mem.room_title}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {mem.duration_minutes} min · {mem.tracks_played.length} tracks · {mem.moments_saved} moments
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-4 flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
              <div className="text-[11px] text-[var(--text-secondary)]">
                Private by design: RLS-enforced storage, customizable privacy controls, and device-only keys.{" "}
                <Link href="/settings" className="text-[var(--accent)] hover:underline">
                  Review security
                </Link>
              </div>
            </div>
          </section>
        </div>

        {profile && !profile.is_onboarded && (
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4">
            <div className="flex items-center gap-3">
              <Users className="h-5 w-5 text-[var(--accent)]" />
              <div className="text-xs">
                <span className="font-semibold text-[var(--text-primary)]">Finish setting up your profile</span>{" "}
                <span className="text-[var(--text-secondary)]">— add your music taste tags and bio.</span>
              </div>
            </div>
            <Link href="/onboarding">
              <Button size="sm" variant="primary">Complete</Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
