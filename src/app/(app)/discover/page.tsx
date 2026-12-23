"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Disc3, MessageSquare, Radio, Search } from "lucide-react";
import {
  createOrGetDirectConversation,
  fetchCommunities,
  fetchMusicRooms,
  searchProfiles,
} from "@/adapters/supabase/repository";
import type { Community, MusicRoom, Profile } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function DiscoverPage() {
  const router = useRouter();
  const userId = useAppStore((s) => s.userId);
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<Profile[]>([]);
  const [rooms, setRooms] = useState<MusicRoom[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);

  useEffect(() => {
    const t = setTimeout(() => {
      Promise.all([
        searchProfiles(query).catch(() => []),
        fetchMusicRooms().catch(() => []),
        fetchCommunities().catch(() => []),
      ]).then(([u, r, c]) => {
        setUsers(u.filter((p) => p.id !== userId));
        setRooms(
          r.filter(
            (rm) =>
              rm.visibility === "public" &&
              (!query.trim() || rm.title.toLowerCase().includes(query.toLowerCase()))
          )
        );
        setCommunities(
          c.filter(
            (cm) =>
              cm.visibility === "public" &&
              (!query.trim() || cm.name.toLowerCase().includes(query.toLowerCase()))
          )
        );
      });
    }, 200);
    return () => clearTimeout(t);
  }, [query, userId]);

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Discover</h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Privacy-conscious search across public listeners, SAATHWAVE rooms, and communities.
          </p>
          <div className="relative mt-4 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people, @usernames, rooms, communities..."
              className="h-11 w-full rounded-[var(--radius-ui)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>

        <section>
          <h2 className="mb-3 text-sm font-semibold">Public Listening Rooms</h2>
          {rooms.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No public rooms currently active.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((rm) => (
                <Link key={rm.id} href={`/rooms/${rm.id}`} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 hover:border-[var(--accent)]/50">
                  <div className="flex items-center justify-between">
                    <Disc3 className="h-4 w-4 text-[var(--accent)]" />
                    <Badge variant="accent">{rm.mood}</Badge>
                  </div>
                  <div className="mt-2 text-xs font-semibold">{rm.title}</div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">{rm.current_track?.title ?? "Ready to play"}</div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold">Public Communities</h2>
          {communities.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No public communities found yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {communities.map((cm) => (
                <Link key={cm.id} href={`/communities/${cm.id}`} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 hover:border-[var(--accent)]/50">
                  <Radio className="h-4 w-4 text-[var(--accent-secondary)]" />
                  <div className="mt-2 text-xs font-semibold">{cm.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)] line-clamp-1">{cm.description || cm.category}</div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold">People</h2>
          {users.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No other registered profiles match this search.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={u.display_name} seed={u.id} size="md" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{u.display_name}</div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">@{u.username}</div>
                      {u.bio && <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">{u.bio}</p>}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void createOrGetDirectConversation(u.id).then((cid) => router.push(`/messages/${cid}`))}
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Chat
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
