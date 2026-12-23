"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookmarkCheck,
  Clock,
  Copy,
  Disc3,
  FileAudio,
  Heart,
  Link2,
  ListMusic,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Repeat,
  Shuffle,
  SkipForward,
  Sparkles,
  ThumbsUp,
  Trash2,
  Upload,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import {
  addMusicTrack,
  enqueueTrack,
  fetchMusicRoom,
  fetchRoomMembers,
  fetchRoomQueue,
  fetchSongMoments,
  removeQueueItem,
  saveListeningSession,
  saveSongMoment,
  updateMusicRoomState,
  uploadAuthorizedAudio,
  voteQueueItem,
} from "@/adapters/supabase/repository";
import { prepareLocalAudioFile } from "@/adapters/audio/source-adapter";
import {
  applyPlaybackTransition,
  estimateClockOffsetMs,
  estimateRoomAudioEgressBytes,
  MUSIC_MOODS,
  pickNextQueueItem,
  roomToSnapshot,
  shouldAcceptPlaybackUpdate,
  sortCollaborativeQueue,
  type ClockSample,
} from "@/core/music-sync";
import { canControlMusicPlayback } from "@/core/permissions";
import { ALLOWED_AUDIO_MIMES, MAX_FILE_LIMITS } from "@/core/validation";
import type {
  Conversation,
  MusicQueueItem,
  MusicRoom,
  MusicRoomMember,
  SongMoment,
} from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { usePlayerStore } from "@/stores/player-store";
import { cn, formatBytes, formatDurationMs } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ChatView } from "@/components/chat/chat-view";

const LIVE_REACTIONS = ["🔥", "❤️", "✨", "🎧", "🥹", "👏"];

export default function MusicRoomDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: roomId } = use(params);
  const userId = useAppStore((s) => s.userId);
  const profile = useAppStore((s) => s.profile);

  const setActiveRoom = usePlayerStore((s) => s.setActiveRoom);
  const setCurrentTrack = usePlayerStore((s) => s.setCurrentTrack);
  const setPlayerQueue = usePlayerStore((s) => s.setQueue);
  const setPlayback = usePlayerStore((s) => s.setPlayback);
  const positionMs = usePlayerStore((s) => s.positionMs);
  const durationMs = usePlayerStore((s) => s.durationMs);
  const requiresLocalFile = usePlayerStore((s) => s.requiresLocalFile);
  const audioError = usePlayerStore((s) => s.audioError);
  const registerLocalFile = usePlayerStore((s) => s.registerLocalFile);
  const setClockOffsetMs = usePlayerStore((s) => s.setClockOffsetMs);

  const [room, setRoom] = useState<MusicRoom | null>(null);
  const [members, setMembers] = useState<MusicRoomMember[]>([]);
  const [queue, setQueue] = useState<MusicQueueItem[]>([]);
  const [moments, setMoments] = useState<SongMoment[]>([]);
  const [loading, setLoading] = useState(true);
  const [sideTab, setSideTab] = useState<"chat" | "queue" | "moments">("queue");
  const [mobileView, setMobileView] = useState<"stage" | "queue" | "moments" | "chat">("stage");
  const [floatingReactions, setFloatingReactions] = useState<Array<{ id: string; emoji: string; left: number }>>([]);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [sourceMode, setSourceMode] = useState<"external_url" | "authorized_upload" | "local_ref">("external_url");
  const [trackTitle, setTrackTitle] = useState("");
  const [trackArtist, setTrackArtist] = useState("");
  const [trackUrl, setTrackUrl] = useState("");
  const [licenseAttested, setLicenseAttested] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [momentNote, setMomentNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [onlineIds, setOnlineIds] = useState<string[]>([]);

  const channelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseBrowserClient>>["channel"]> | null>(null);
  const localMatchInputRef = useRef<HTMLInputElement | null>(null);

  const myMember = useMemo(() => members.find((m) => m.user_id === userId), [members, userId]);
  const canControl = Boolean(
    userId && room && canControlMusicPlayback(userId, room.host_id, room.owner_id, myMember?.role)
  );
  const sortedQueue = useMemo(() => sortCollaborativeQueue(queue), [queue]);

  // Initial fetch
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [rm, mems, q] = await Promise.all([
          fetchMusicRoom(roomId),
          fetchRoomMembers(roomId),
          userId ? fetchRoomQueue(roomId, userId) : Promise.resolve([]),
        ]);
        if (!active) return;
        setRoom(rm);
        setMembers(mems);
        setQueue(q);
        if (rm) {
          setActiveRoom(rm);
          setCurrentTrack(rm.current_track ?? null);
          setPlayback({ isPlaying: rm.is_playing, positionMs: rm.position_ms });
          setPlayerQueue(q);
          if (rm.current_track_id) {
            const ms = await fetchSongMoments(rm.current_track_id, rm.id).catch(() => []);
            if (active) setMoments(ms);
          }
        }
      } catch (err) {
        if (active) setNotice(err instanceof Error ? err.message : "Could not load music room.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, userId]);

  // Realtime state sync, clock offset estimation, presence & live reactions
  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb || !userId) return;

    const channel = sb.channel(`room:${roomId}`, {
      config: { presence: { key: userId } },
    });
    channelRef.current = channel;

    const clockSamples: ClockSample[] = [];

    channel
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "music_rooms", filter: `id=eq.${roomId}` },
        async (payload) => {
          const updated = payload.new as MusicRoom;
          setRoom((prev) => {
            if (prev && !shouldAcceptPlaybackUpdate(roomToSnapshot(prev), roomToSnapshot(updated))) {
              return prev;
            }
            const merged = { ...prev, ...updated } as MusicRoom;
            setActiveRoom(merged);
            setPlayback({ isPlaying: updated.is_playing });
            return merged;
          });
          // Re-fetch joined track metadata if track changed
          const refreshed = await fetchMusicRoom(roomId).catch(() => null);
          if (refreshed) {
            setRoom(refreshed);
            setActiveRoom(refreshed);
            setCurrentTrack(refreshed.current_track ?? null);
            if (refreshed.current_track_id) {
              fetchSongMoments(refreshed.current_track_id, roomId).then(setMoments).catch(() => undefined);
            }
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "music_queue", filter: `room_id=eq.${roomId}` },
        () => {
          fetchRoomQueue(roomId, userId).then((q) => {
            setQueue(q);
            setPlayerQueue(q);
          }).catch(() => undefined);
        }
      )
      .on("broadcast", { event: "reaction" }, ({ payload }) => {
        const emoji = String(payload?.emoji ?? "✨");
        const rid = `${Date.now()}-${Math.random()}`;
        setFloatingReactions((prev) => [...prev.slice(-10), { id: rid, emoji, left: 16 + Math.random() * 68 }]);
        setTimeout(() => {
          setFloatingReactions((prev) => prev.filter((r) => r.id !== rid));
        }, 2700);
      })
      .on("broadcast", { event: "sync_ping" }, ({ payload }) => {
        if (payload?.from !== userId) {
          const now = Date.now();
          void channel.send({
            type: "broadcast",
            event: "sync_pong",
            payload: { to: payload?.from, clientSendMs: payload?.clientSendMs, serverReceiveMs: now, serverSendMs: now },
          });
        }
      })
      .on("broadcast", { event: "sync_pong" }, ({ payload }) => {
        if (payload?.to === userId) {
          clockSamples.push({
            clientSendMs: Number(payload.clientSendMs),
            serverReceiveMs: Number(payload.serverReceiveMs),
            serverSendMs: Number(payload.serverSendMs),
            clientReceiveMs: Date.now(),
          });
          setClockOffsetMs(estimateClockOffsetMs(clockSamples.slice(-5)));
        }
      })
      .on("presence", { event: "sync" }, () => {
        setOnlineIds(Object.keys(channel.presenceState()));
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ userId, name: profile?.display_name ?? "Listener" });
          void channel.send({
            type: "broadcast",
            event: "sync_ping",
            payload: { from: userId, clientSendMs: Date.now() },
          });
        }
      });

    return () => {
      channelRef.current = null;
      void sb.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, userId]);

  async function dispatchTransition(
    action: { type: "play" } | { type: "pause" } | { type: "seek"; positionMs: number } | { type: "set_track"; trackId: string | null; autoPlay?: boolean }
  ) {
    if (!room || !canControl) return;
    const next = applyPlaybackTransition(roomToSnapshot(room), action, Date.now());
    const optimistic: MusicRoom = {
      ...room,
      current_track_id: next.currentTrackId,
      position_ms: next.positionMs,
      is_playing: next.isPlaying,
      started_at_ms: next.startedAtMs,
      version: next.version,
    };
    setRoom(optimistic);
    setActiveRoom(optimistic);
    setPlayback({ isPlaying: next.isPlaying, positionMs: next.positionMs });
    await updateMusicRoomState(room.id, {
      current_track_id: next.currentTrackId,
      position_ms: next.positionMs,
      is_playing: next.isPlaying,
      started_at_ms: next.startedAtMs,
      version: next.version,
    });
  }

  async function handleSkipNext() {
    if (!room || !canControl) return;
    const nextItem = pickNextQueueItem(queue, room.shuffle_enabled);
    if (!nextItem?.track) {
      setNotice("Add tracks to the queue first.");
      return;
    }
    setCurrentTrack(nextItem.track);
    await dispatchTransition({ type: "set_track", trackId: nextItem.track.id, autoPlay: true });
    await removeQueueItem(nextItem.id);
    if (userId) {
      const updatedQ = await fetchRoomQueue(room.id, userId);
      setQueue(updatedQ);
      setPlayerQueue(updatedQ);
    }
  }

  async function handleAddTrack(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !room) return;
    setNotice(null);
    if (!licenseAttested) {
      setNotice("Confirm that you own or have permission to play this audio source.");
      return;
    }
    if (!trackTitle.trim()) {
      setNotice("Track title is required.");
      return;
    }

    setSubmitting(true);
    try {
      let storagePath: string | null = null;
      let sha256Hash: string | null = null;
      let sizeBytes = 0;
      let duration = 0;
      let localObjUrl: string | null = null;

      if (sourceMode === "authorized_upload") {
        if (!selectedFile) throw new Error("Choose an audio file to upload.");
        if (!ALLOWED_AUDIO_MIMES.has(selectedFile.type)) throw new Error("Unsupported audio MIME type.");
        if (selectedFile.size > MAX_FILE_LIMITS.musicUpload) {
          throw new Error(`Max upload size is ${formatBytes(MAX_FILE_LIMITS.musicUpload)}.`);
        }
        const prepared = await prepareLocalAudioFile(selectedFile);
        sha256Hash = prepared.sha256;
        duration = prepared.durationMs;
        const uploaded = await uploadAuthorizedAudio(userId, selectedFile);
        storagePath = uploaded.path;
        sizeBytes = uploaded.sizeBytes;
      } else if (sourceMode === "local_ref") {
        if (!selectedFile) throw new Error("Select a local audio file to fingerprint (never uploaded).");
        const prepared = await prepareLocalAudioFile(selectedFile);
        sha256Hash = prepared.sha256;
        duration = prepared.durationMs;
        localObjUrl = prepared.objectUrl;
      } else {
        if (!trackUrl.startsWith("https://")) {
          throw new Error("External audio URL must use HTTPS and point to permitted direct audio.");
        }
      }

      const track = await addMusicTrack({
        ownerId: userId,
        title: trackTitle.trim(),
        artist: trackArtist.trim() || "Unknown Artist",
        durationMs: duration,
        sourceType: sourceMode,
        storagePath,
        externalUrl: sourceMode === "external_url" ? trackUrl.trim() : null,
        sha256Hash,
        sizeBytes,
        licenseAttestation: sourceMode === "local_ref" ? "local_copy" : "user_owned",
        isPublic: room.visibility === "public",
      });

      if (localObjUrl && selectedFile) {
        registerLocalFile(track.id, { url: localObjUrl, sha256: sha256Hash ?? undefined, name: selectedFile.name });
      }

      await enqueueTrack(room.id, track.id, userId, queue.length);

      // If no current track, auto-load it into room player
      if (!room.current_track_id && canControl) {
        setCurrentTrack(track);
        await updateMusicRoomState(room.id, {
          current_track_id: track.id,
          position_ms: 0,
          is_playing: false,
          version: Number(room.version) + 1,
        });
        setRoom((prev) => (prev ? { ...prev, current_track_id: track.id, current_track: track } : prev));
      }

      const updatedQ = await fetchRoomQueue(room.id, userId);
      setQueue(updatedQ);
      setPlayerQueue(updatedQ);
      setAddModalOpen(false);
      setTrackTitle("");
      setTrackArtist("");
      setTrackUrl("");
      setSelectedFile(null);
      setLicenseAttested(false);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not add track.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMatchLocalFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !room?.current_track) return;
    const prepared = await prepareLocalAudioFile(file);
    registerLocalFile(room.current_track.id, {
      url: prepared.objectUrl,
      sha256: prepared.sha256,
      name: file.name,
    });
    if (room.current_track.sha256_hash && prepared.sha256 !== room.current_track.sha256_hash) {
      setNotice("Warning: Selected file fingerprint does NOT match the host's copy.");
    } else {
      setNotice("Local audio file matched and ready for synchronized playback!");
    }
  }

  async function handleSaveMoment(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !room?.current_track_id || !momentNote.trim()) return;
    const saved = await saveSongMoment({
      roomId: room.id,
      trackId: room.current_track_id,
      authorId: userId,
      timestampMs: positionMs,
      note: momentNote.trim(),
    });
    setMoments((prev) => [...prev, saved].sort((a, b) => a.timestamp_ms - b.timestamp_ms));
    setMomentNote("");
  }

  async function handleSaveMemory() {
    if (!userId || !room) return;
    const mins = Math.max(1, Math.round((Date.now() - new Date(room.session_started_at).getTime()) / 60_000));
    await saveListeningSession({
      roomId: room.id,
      roomTitle: room.title,
      createdBy: userId,
      participantIds: Array.from(new Set([...members.map((m) => m.user_id), userId])),
      tracksPlayed: [
        ...(room.current_track ? [{ title: room.current_track.title, artist: room.current_track.artist }] : []),
        ...queue.filter((q) => q.track).map((q) => ({ title: q.track!.title, artist: q.track!.artist })),
      ].slice(0, 20),
      momentsSaved: moments.length,
      durationMinutes: mins,
      mood: room.mood,
    });
    setNotice("Session saved.");
  }

  function sendLiveReaction(emoji: string) {
    const rid = crypto.randomUUID();
    const byte = new Uint8Array(1);
    crypto.getRandomValues(byte);
    const left = 16 + ((byte[0] ?? 128) / 255) * 68;
    setFloatingReactions((prev) => [...prev.slice(-10), { id: rid, emoji, left }]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== rid));
    }, 2700);
    void channelRef.current?.send({ type: "broadcast", event: "reaction", payload: { emoji } });
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-muted)]">
        Loading room...
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <p className="text-sm font-semibold">Room unavailable or access denied.</p>
        <Link href="/rooms" className="mt-4">
          <Button variant="primary" size="sm">Back to rooms</Button>
        </Link>
      </div>
    );
  }

  const chatConversation: Conversation | null = room.conversation_id
    ? {
        id: room.conversation_id,
        kind: "music_room",
        title: room.title,
        description: room.description,
        avatar_path: null,
        cover_path: null,
        created_by: room.owner_id,
        community_id: null,
        channel_type: null,
        channel_topic: "",
        is_e2ee_experimental: false,
        disappearing_seconds: null,
        wallpaper: "default",
        theme_accent: null,
        invite_code: null,
        invite_enabled: false,
        last_message_at: room.updated_at,
        last_message_preview: "",
        last_message_sender_id: null,
        created_at: room.created_at,
        updated_at: room.updated_at,
      }
    : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      {/* Mobile / tablet tab bar */}
      <div className="grid shrink-0 grid-cols-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:hidden">
        {(
          [
            { id: "stage", label: "Stage", icon: Disc3 },
            { id: "queue", label: `Queue (${sortedQueue.length})`, icon: ListMusic },
            { id: "moments", label: `Pins (${moments.length})`, icon: Sparkles },
            { id: "chat", label: "Chat", icon: MessageSquare },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setMobileView(id);
              if (id !== "stage") setSideTab(id);
            }}
            className={cn(
              "flex min-w-0 items-center justify-center gap-1 border-b-2 px-1 py-2.5 text-[11px] font-medium transition-colors cursor-pointer",
              mobileView === id
                ? "border-[var(--accent)] text-[var(--accent)]"
                : "border-transparent text-[var(--text-muted)]"
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* Main Listening Stage */}
      <div
        className={cn(
          "relative min-h-0 min-w-0 flex-1 flex-col overflow-y-auto atmosphere-bg p-4 sm:p-6",
          mobileView === "stage" ? "flex" : "hidden lg:flex"
        )}
      >
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href="/rooms" className="shrink-0">
              <Button size="icon" variant="ghost" aria-label="Back to rooms">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-sm font-semibold sm:text-base">{room.title}</h1>
                <Badge variant="accent" className="hidden shrink-0 sm:inline-flex">{room.mood}</Badge>
              </div>
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                v{room.version} · {onlineIds.length || members.length} in room ·{" "}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(room.invite_code);
                    setNotice("Code copied.");
                  }}
                  className="inline-flex items-center gap-1 font-mono text-[var(--text-primary)] hover:text-[var(--accent)] cursor-pointer"
                >
                  {room.invite_code} <Copy className="h-2.5 w-2.5" />
                </button>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button size="sm" variant="outline" onClick={() => void handleSaveMemory()}>
              <BookmarkCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Save</span>
            </Button>
            <Button size="sm" variant="primary" onClick={() => setAddModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add track
            </Button>
          </div>
        </div>

        {notice && (
          <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {notice}
          </div>
        )}

        {/* Artwork Stage */}
        <div className="relative mx-auto my-auto flex w-full max-w-xl flex-col items-center py-6 text-center sm:py-8">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {floatingReactions.map((r) => (
              <span
                key={r.id}
                style={{ left: `${r.left}%` }}
                className="animate-float-up absolute bottom-12 text-2xl"
              >
                {r.emoji}
              </span>
            ))}
          </div>

          <div className="relative flex h-40 w-40 items-center justify-center sm:h-52 sm:w-52 lg:h-60 lg:w-60">
            <div
              className={cn(
                "absolute inset-0 rounded-full accent-gradient opacity-20 blur-2xl",
                room.is_playing && "animate-pulse-ring"
              )}
            />
            <div className="relative flex h-32 w-32 items-center justify-center rounded-3xl border border-white/15 accent-gradient shadow-2xl sm:h-44 sm:w-44 lg:h-52 lg:w-52">
              <Disc3
                className={cn("h-14 w-14 text-white/90 sm:h-20 sm:w-20", room.is_playing && "animate-spin")}
                style={{ animationDuration: "9s" }}
              />
            </div>
          </div>

          <h2 className="mt-5 max-w-full truncate px-2 text-lg font-semibold tracking-tight sm:text-xl">
            {room.current_track?.title ?? "No track loaded"}
          </h2>
          <p className="mt-1 max-w-full truncate px-2 text-xs text-[var(--text-secondary)]">
            {room.current_track
              ? `${room.current_track.artist} · ${room.current_track.source_type.replace("_", " ")}`
              : "Add a track to start."}
          </p>

          {/* Local File Sync Matcher */}
          {(requiresLocalFile || room.current_track?.source_type === "local_ref") && (
            <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              <span>{audioError || "Load your authorized local copy to sync playback."}</span>
              <input ref={localMatchInputRef} type="file" accept="audio/*" className="hidden" onChange={handleMatchLocalFile} />
              <Button size="sm" variant="secondary" onClick={() => localMatchInputRef.current?.click()}>
                <FileAudio className="h-3.5 w-3.5" />
                Select local audio file
              </Button>
            </div>
          )}

          {/* Seek Bar */}
          <div className="mt-6 w-full max-w-md">
            <input
              type="range"
              min={0}
              max={Math.max(1000, durationMs)}
              value={Math.min(positionMs, Math.max(1000, durationMs))}
              disabled={!canControl || !room.current_track}
              onChange={(e) => void dispatchTransition({ type: "seek", positionMs: Number(e.target.value) })}
              className="h-1.5 w-full accent-[var(--accent)] cursor-pointer disabled:opacity-50"
            />
            <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[var(--text-muted)]">
              <span>{formatDurationMs(positionMs)}</span>
              <span>{formatDurationMs(durationMs)}</span>
            </div>
          </div>

          {/* Playback Controls */}
          <div className="mt-4 flex items-center gap-3">
            <Button
              size="icon"
              variant={room.shuffle_enabled ? "secondary" : "ghost"}
              disabled={!canControl}
              onClick={() => void updateMusicRoomState(room.id, { shuffle_enabled: !room.shuffle_enabled })}
              title="Toggle shuffle"
            >
              <Shuffle className={cn("h-4 w-4", room.shuffle_enabled && "text-[var(--accent)]")} />
            </Button>
            <Button
              size="lg"
              variant="primary"
              className="h-12 w-12 rounded-full p-0"
              disabled={!canControl || !room.current_track}
              onClick={() => void dispatchTransition({ type: room.is_playing ? "pause" : "play" })}
              aria-label={room.is_playing ? "Pause room" : "Play room"}
            >
              {room.is_playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
            </Button>
            <Button size="icon" variant="secondary" disabled={!canControl} onClick={() => void handleSkipNext()} title="Skip to next queued track">
              <SkipForward className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant={room.repeat_mode !== "off" ? "secondary" : "ghost"}
              disabled={!canControl}
              onClick={() => {
                const next = room.repeat_mode === "off" ? "track" : room.repeat_mode === "track" ? "queue" : "off";
                void updateMusicRoomState(room.id, { repeat_mode: next });
              }}
              title={`Repeat: ${room.repeat_mode}`}
            >
              <Repeat className={cn("h-4 w-4", room.repeat_mode !== "off" && "text-[var(--accent)]")} />
            </Button>
          </div>

          {/* Live Reactions Bar */}
          <div className="mt-6 flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-1.5">
            {LIVE_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => sendLiveReaction(emoji)}
                className="text-base hover:scale-125 transition-transform cursor-pointer"
                title="Send live reaction"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Shared Pulse Listeners & Mood Selector */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {members.map((m) => (
              <div
                key={m.user_id}
                className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px]"
              >
                <Avatar name={m.profile?.display_name ?? "Listener"} seed={m.user_id} size="xs" online={onlineIds.includes(m.user_id)} />
                <span>{m.profile?.display_name ?? "Member"}</span>
                {m.role !== "listener" && <span className="text-[10px] font-semibold uppercase text-[var(--accent)]">{m.role}</span>}
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
            {MUSIC_MOODS.slice(0, 6).map((m) => (
              <button
                key={m}
                type="button"
                disabled={!canControl}
                onClick={() => void updateMusicRoomState(room.id, { mood: m }).then(() => setRoom((r) => (r ? { ...r, mood: m } : r)))}
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[10px] font-medium border cursor-pointer transition-colors",
                  room.mood === m
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Panel: Queue / Moments / Chat */}
      <aside
        className={cn(
          "min-h-0 w-full flex-1 flex-col bg-[var(--bg-surface)] lg:w-[340px] lg:flex-none lg:shrink-0 lg:border-l lg:border-[var(--border-subtle)] xl:w-[380px]",
          mobileView === "stage" ? "hidden lg:flex" : "flex"
        )}
      >
        <div className="hidden grid-cols-3 border-b border-[var(--border-subtle)] lg:grid">
          {[
            { id: "queue", label: `Queue (${sortedQueue.length})`, icon: ListMusic },
            { id: "moments", label: `Pins (${moments.length})`, icon: Sparkles },
            { id: "chat", label: "Chat", icon: MessageSquare },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSideTab(id as "chat" | "queue" | "moments")}
              className={cn(
                "flex min-w-0 items-center justify-center gap-1.5 border-b-2 py-3 text-xs font-medium transition-colors cursor-pointer",
                sideTab === id
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {sideTab === "queue" && (
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {sortedQueue.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                Queue is empty. Add a track to collaborate with everyone!
              </div>
            ) : (
              sortedQueue.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{item.track?.title ?? "Track"}</div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {item.track?.artist ?? "Unknown"} · {item.track?.source_type.replace("_", " ")}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {userId && (
                      <Button
                        size="sm"
                        variant={item.has_voted ? "primary" : "ghost"}
                        onClick={() =>
                          void voteQueueItem(item, userId).then(() =>
                            fetchRoomQueue(room.id, userId).then(setQueue)
                          )
                        }
                      >
                        <ThumbsUp className="h-3 w-3" />
                        {item.votes_count}
                      </Button>
                    )}
                    {(canControl || item.added_by === userId) && (
                      <button
                        type="button"
                        onClick={() =>
                          void removeQueueItem(item.id).then(() =>
                            setQueue((q) => q.filter((x) => x.id !== item.id))
                          )
                        }
                        className="rounded p-1.5 text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {sideTab === "moments" && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {moments.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                  Pin a timestamped Song Moment to remember a favorite lyric or beat drop.
                </div>
              ) : (
                moments.map((m) => (
                  <div key={m.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[var(--accent)]">
                        <Clock className="h-3 w-3" />
                        {formatDurationMs(m.timestamp_ms)}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">{m.author?.display_name ?? "Listener"}</span>
                    </div>
                    <p className="mt-1 text-[var(--text-primary)]">{m.note}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSaveMoment} className="border-t border-[var(--border-subtle)] p-3 flex gap-2">
              <Input
                placeholder={`Note at ${formatDurationMs(positionMs)}...`}
                value={momentNote}
                onChange={(e) => setMomentNote(e.target.value)}
                disabled={!room.current_track_id}
              />
              <Button type="submit" variant="primary" size="sm" disabled={!room.current_track_id || !momentNote.trim()}>
                <Heart className="h-3.5 w-3.5" />
              </Button>
            </form>
          </div>
        )}

        {sideTab === "chat" && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {chatConversation ? (
              <ChatView conversation={chatConversation} compact />
            ) : (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">Room chat unavailable.</div>
            )}
          </div>
        )}
      </aside>

      {/* Add Track Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add track"
        description="HTTPS audio URL, upload (max 8 MB), or local file."
      >
        <form onSubmit={handleAddTrack} className="space-y-3.5">
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: "external_url", label: "HTTPS URL", icon: Link2 },
              { id: "authorized_upload", label: "Upload", icon: Upload },
              { id: "local_ref", label: "Local Sync", icon: FileAudio },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSourceMode(id as typeof sourceMode)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border py-2.5 text-[11px] font-medium cursor-pointer transition-colors",
                  sourceMode === id
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                )}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>

          <Input placeholder="Track title" value={trackTitle} onChange={(e) => setTrackTitle(e.target.value)} required />
          <Input placeholder="Artist name" value={trackArtist} onChange={(e) => setTrackArtist(e.target.value)} />

          {sourceMode === "external_url" && (
            <Input
              type="url"
              placeholder="https://example.com/permitted-track.mp3"
              value={trackUrl}
              onChange={(e) => setTrackUrl(e.target.value)}
              required
            />
          )}

          {(sourceMode === "authorized_upload" || sourceMode === "local_ref") && (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-3 text-xs">
              <input
                type="file"
                accept="audio/mpeg,audio/mp4,audio/ogg,audio/webm,audio/wav,audio/flac"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-[var(--text-secondary)]"
              />
              {sourceMode === "authorized_upload" && selectedFile && (
                <p className="mt-2 text-[11px] text-amber-300">
                  Egress estimate: {formatBytes(estimateRoomAudioEgressBytes(selectedFile.size, Math.max(1, members.length)))} for {Math.max(1, members.length)} listener(s).
                </p>
              )}
              {sourceMode === "local_ref" && (
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                  Zero upload, zero egress. Listeners load their own matching copy verified by SHA-256.
                </p>
              )}
            </div>
          )}

          <label className="flex items-start gap-2 text-[11px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={licenseAttested}
              onChange={(e) => setLicenseAttested(e.target.checked)}
              className="mt-0.5 accent-[var(--accent)]"
            />
            I attest that I own, created, or have legal permission to listen to and share this audio source.
          </label>

          {notice && <p className="text-xs text-red-400">{notice}</p>}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAddModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Adding..." : "Add to queue"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
