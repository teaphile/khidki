"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, MessageSquare, ShieldBan, UserMinus, UserPlus, Users, X } from "lucide-react";
import {
  blockUser,
  createOrGetDirectConversation,
  fetchFriendsAndRequests,
  removeFriend,
  respondFriendRequest,
  searchProfiles,
  sendFriendRequest,
} from "@/adapters/supabase/repository";
import type { FriendRequest, Profile } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";

export default function FriendsPage() {
  const router = useRouter();
  const userId = useAppStore((s) => s.userId);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Profile[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  async function refresh() {
    if (!userId) return;
    const data = await fetchFriendsAndRequests(userId);
    setFriends(data.friends);
    setIncoming(data.incoming);
    setOutgoing(data.outgoing);
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(() => {
      searchProfiles(query)
        .then((rows) => setSearchResults(rows.filter((p) => p.id !== userId)))
        .catch(() => setSearchResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query, userId]);

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Friends</h1>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <Input placeholder="Search by name or @username" value={query} onChange={(e) => setQuery(e.target.value)} />
          {searchResults.length > 0 && (
            <div className="mt-3 divide-y divide-[var(--border-subtle)]">
              {searchResults.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={p.display_name} seed={p.id} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{p.display_name}</div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">@{p.username}</div>
                    </div>
                  </div>
                  {userId && (
                    <Button
                      size="sm"
                      variant="primary"
                      className="shrink-0"
                      onClick={() =>
                        void sendFriendRequest(userId, p.id)
                          .then(() => { setNotice(`Sent to @${p.username}`); void refresh(); })
                          .catch((e: Error) => setNotice(e.message))
                      }
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Add
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {notice && <p className="text-xs text-[var(--accent)]">{notice}</p>}

        {incoming.length > 0 && (
          <section className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
            <h2 className="text-sm font-semibold">Requests ({incoming.length})</h2>
            {incoming.map((req) => (
              <div key={req.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)]/70 p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={req.sender?.display_name ?? "User"} seed={req.sender_id} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{req.sender?.display_name}</div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">@{req.sender?.username}</div>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button size="sm" variant="primary" onClick={() => void respondFriendRequest(req.id, true).then(refresh)}>
                    <Check className="h-3.5 w-3.5" /> Accept
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="Decline" onClick={() => void respondFriendRequest(req.id, false).then(refresh)}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-semibold">Connections ({friends.length})</h2>
          {friends.length === 0 ? (
            <EmptyState icon={Users} title="No friends yet" description="Search above to add people." />
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {friends.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={f.display_name} seed={f.id} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{f.display_name}</div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">@{f.username}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Message"
                      onClick={() => void createOrGetDirectConversation(f.id).then((cid) => router.push(`/messages/${cid}`))}
                    >
                      <MessageSquare className="h-4 w-4" />
                    </Button>
                    {userId && (
                      <>
                        <Button size="icon" variant="ghost" title="Remove" onClick={() => void removeFriend(userId, f.id).then(refresh)}>
                          <UserMinus className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" title="Block" onClick={() => void blockUser(userId, f.id).then(refresh)}>
                          <ShieldBan className="h-4 w-4 text-red-400" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {outgoing.length > 0 && (
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Pending ({outgoing.length})
            </h2>
            <div className="space-y-1 text-xs text-[var(--text-secondary)]">
              {outgoing.map((req) => (
                <div key={req.id} className="truncate">@{req.receiver?.username ?? req.receiver_id.slice(0, 8)}</div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
