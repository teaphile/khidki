"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Disc3, KeyRound, Plus, Radio, Users } from "lucide-react";
import {
  createMusicRoom,
  fetchMusicRooms,
  fetchMyListeningMemories,
  joinRoomByInviteCode,
} from "@/adapters/supabase/repository";
import { MUSIC_MOODS } from "@/core/music-sync";
import { createRoomSchema } from "@/core/validation";
import type { ListeningSession, MusicRoom } from "@/core/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export default function MusicRoomsPage() {
  const router = useRouter();
  const [rooms, setRooms] = useState<MusicRoom[]>([]);
  const [memories, setMemories] = useState<ListeningSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "invite_only" | "private">("invite_only");
  const [mood, setMood] = useState<string>("Late Night");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      fetchMusicRooms().catch(() => []),
      fetchMyListeningMemories().catch(() => []),
    ]).then(([rms, mems]) => {
      setRooms(rms);
      setMemories(mems);
      setLoading(false);
    });
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = createRoomSchema.safeParse({ title, description, visibility, mood });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check room details.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createMusicRoom(parsed.data);
      setCreateOpen(false);
      router.push(`/rooms/${created.room_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create music room.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!inviteCode.trim()) return;
    setSubmitting(true);
    try {
      const roomId = await joinRoomByInviteCode(inviteCode.trim());
      setJoinOpen(false);
      router.push(`/rooms/${roomId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid invite code.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              <Radio className="h-3.5 w-3.5" /> SAATHWAVE
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Shared Music Rooms</h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Synchronized state-based playback with authorized uploads, HTTPS direct audio, or local SHA-256 matched files.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setJoinOpen(true)}>
              <KeyRound className="h-3.5 w-3.5" />
              Join with code
            </Button>
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Create room
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="py-12 text-center text-xs text-[var(--text-muted)]">Loading listening rooms...</p>
        ) : rooms.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <EmptyState
              icon={Disc3}
              title="Start your first SAATHWAVE room"
              description="Invite friends with a private code, queue authorized audio, pin Song Moments, and chat alongside the music."
              action={
                <Button variant="primary" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Create listening room
                </Button>
              }
            />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => (
              <Link
                key={room.id}
                href={`/rooms/${room.id}`}
                className="group rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-all hover:border-[var(--accent)]/60 hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl accent-gradient text-white shadow-sm">
                    <Disc3 className={`h-5 w-5 ${room.is_playing ? "animate-spin" : ""}`} style={{ animationDuration: "7s" }} />
                  </div>
                  <Badge variant={room.is_playing ? "success" : "default"}>
                    {room.is_playing ? "Playing" : room.visibility.replace("_", " ")}
                  </Badge>
                </div>
                <h2 className="mt-4 truncate text-sm font-semibold text-[var(--text-primary)]">
                  {room.title}
                </h2>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                  {room.description || "Shared listening session on SAATHWAVE."}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
                  <span className="truncate">{room.current_track?.title ?? "No track queued"}</span>
                  <span className="inline-flex shrink-0 items-center gap-1">
                    <Users className="h-3 w-3" /> {room.mood}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {memories.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Your Listening Memories</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {memories.map((mem) => (
                <div key={mem.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs">
                  <div className="font-semibold text-[var(--text-primary)]">{mem.room_title}</div>
                  <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    {mem.duration_minutes} mins · {mem.tracks_played.length} tracks · {mem.moments_saved} moments
                  </div>
                  <Badge variant="accent" className="mt-2">{mem.mood}</Badge>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create SAATHWAVE Room" description="Launch a synchronized listening space with built-in chat and Collaborative DJ queue.">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Room title</label>
            <Input placeholder="Midnight Chai & Lo-Fi" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Description</label>
            <Textarea rows={2} placeholder="What's the vibe tonight?" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Visibility</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as "public" | "invite_only" | "private")}
                className="h-10 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="invite_only">Invite only</option>
                <option value="private">Private</option>
                <option value="public">Public</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Mood</label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="h-10 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
              >
                {MUSIC_MOODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submitting}>Create room</Button>
          </div>
        </form>
      </Modal>

      <Modal open={joinOpen} onClose={() => setJoinOpen(false)} title="Join a listening room" description="Paste the private invite code shared by the room host.">
        <form onSubmit={handleJoinByCode} className="space-y-3">
          <Input placeholder="e.g. 9f4c2b8a1d7e" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} required />
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setJoinOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submitting}>Join room</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
