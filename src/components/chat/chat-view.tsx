"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BarChart2,
  Bookmark,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Edit3,
  FileText,
  Flag,
  Info,
  Lock,
  Mic,
  Paperclip,
  Phone,
  Pin,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import {
  bookmarkMessage,
  deleteMessageForEveryone,
  editMessageText,
  fetchConversationMembers,
  fetchMessagesPage,
  getSignedStorageUrl,
  hideMessageForMe,
  linkAttachmentToMessage,
  markConversationRead,
  sendMessageRecord,
  submitUserReport,
  togglePinMessage,
  toggleReaction,
  uploadConversationAttachment,
} from "@/adapters/supabase/repository";
import {
  enqueuePendingMessage,
  listPendingMessages,
  loadDraft,
  removePendingMessage,
  saveDraft,
} from "@/adapters/local/offline-store";
import { ALLOWED_ATTACHMENT_MIMES, createPollSchema, MAX_FILE_LIMITS } from "@/core/validation";
import type { Attachment, ChatMessage, Conversation, ConversationMember } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { cn, formatBytes, formatDurationMs, formatShortTime, generateClientUuid } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { VoiceRecorder } from "./voice-recorder";

const QUICK_REACTIONS = ["❤️", "🔥", "😂", "👏", "🎧", "👍"];

interface ChatViewProps {
  conversation: Conversation;
  peerName?: string;
  peerAvatar?: string | null;
  compact?: boolean;
  onBack?: () => void;
  onStartCall?: (type: "audio" | "video") => void;
}

export function ChatView({ conversation, peerName, peerAvatar, compact = false, onBack, onStartCall }: ChatViewProps) {
  const userId = useAppStore((s) => s.userId);
  const profile = useAppStore((s) => s.profile);
  const isOnline = useAppStore((s) => s.isOnline);
  const showTimestamps = useAppStore((s) => s.settings.show_timestamps);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [members, setMembers] = useState<ConversationMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [inputText, setInputText] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [emojiMenuFor, setEmojiMenuFor] = useState<string | null>(null);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [reportTarget, setReportTarget] = useState<ChatMessage | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number>(0);
  const channelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseBrowserClient>>["channel"]> | null>(null);

  const myMembership = useMemo(
    () => members.find((m) => m.user_id === userId),
    [members, userId]
  );

  // Load initial messages, members & draft
  useEffect(() => {
    let active = true;
    setLoading(true);
    setMessages([]);
    setHasMore(true);

    async function load() {
      try {
        const [page, mems, draft, queued] = await Promise.all([
          fetchMessagesPage(conversation.id, undefined, 40),
          fetchConversationMembers(conversation.id),
          loadDraft(conversation.id),
          listPendingMessages(conversation.id),
        ]);
        if (!active) return;

        const queuedMapped: ChatMessage[] = queued.map((q) => ({
          id: `pending-${q.clientMessageId}`,
          conversation_id: q.conversationId,
          sender_id: q.senderId,
          client_message_id: q.clientMessageId,
          message_type: "text",
          body: q.body,
          is_encrypted: false,
          ciphertext: null,
          encryption_meta: null,
          metadata: {},
          reply_to_id: q.replyToId ?? null,
          forwarded_from_id: null,
          is_pinned: false,
          edited_at: null,
          deleted_for_everyone_at: null,
          expires_at: null,
          created_at: q.createdAt,
          delivery_status: "queued",
          sender: profile ?? undefined,
        }));

        setMessages([...page, ...queuedMapped]);
        setHasMore(page.length >= 40);
        setMembers(mems);
        if (draft?.text) setInputText(draft.text);
        if (userId) void markConversationRead(conversation.id, userId);
      } catch (err) {
        if (active) setNotice(err instanceof Error ? err.message : "Failed to load conversation.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [conversation.id, profile, userId]);

  // Auto-save draft to IndexedDB
  useEffect(() => {
    if (editingMsg) return;
    const t = setTimeout(() => {
      void saveDraft(conversation.id, inputText, replyTo?.id ?? null);
    }, 350);
    return () => clearTimeout(t);
  }, [conversation.id, editingMsg, inputText, replyTo]);

  // Scroll to bottom when messages change initially or new message arrives
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Resolve private signed URLs for attachments lazily
  useEffect(() => {
    let active = true;
    const needed: Attachment[] = [];
    for (const msg of messages) {
      for (const att of msg.attachments ?? []) {
        if (!signedUrls[att.id] && (att.bucket === "attachments" || att.bucket === "voice-notes")) {
          needed.push(att);
        }
      }
    }
    if (needed.length === 0) return;

    Promise.all(
      needed.slice(0, 12).map(async (att) => {
        const url = await getSignedStorageUrl(att.bucket, att.storage_path, 900);
        return url ? [att.id, url] as const : null;
      })
    ).then((pairs) => {
      if (!active) return;
      const updates: Record<string, string> = {};
      for (const p of pairs) {
        if (p) updates[p[0]] = p[1];
      }
      if (Object.keys(updates).length > 0) {
        setSignedUrls((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [messages, signedUrls]);

  // Subscribe to Supabase Realtime (messages, reactions, typing broadcast, presence)
  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb || !userId) return;

    const channel = sb.channel(`chat:${conversation.id}`, {
      config: { presence: { key: userId } },
    });
    channelRef.current = channel;

    channel
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversation.id}`,
        },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id || m.client_message_id === incoming.client_message_id)) {
              return prev.map((m) =>
                m.client_message_id === incoming.client_message_id
                  ? { ...incoming, sender: m.sender ?? members.find((mem) => mem.user_id === incoming.sender_id)?.profile, delivery_status: "sent" }
                  : m
              );
            }
            return [
              ...prev,
              {
                ...incoming,
                sender: members.find((mem) => mem.user_id === incoming.sender_id)?.profile ?? null,
                reactions: [],
                attachments: [],
                delivery_status: "delivered",
              },
            ];
          });
          if (incoming.sender_id !== userId) {
            void markConversationRead(conversation.id, userId);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversation.id}`,
        },
        (payload) => {
          const updated = payload.new as ChatMessage;
          setMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
        }
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const uid = String(payload?.userId ?? "");
        const isTyping = Boolean(payload?.isTyping);
        if (!uid || uid === userId) return;
        setTypingUsers((prev) =>
          isTyping ? Array.from(new Set([...prev, uid])) : prev.filter((id) => id !== uid)
        );
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        setOnlineUsers(Object.keys(state));
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ userId, at: Date.now() });
        }
      });

    return () => {
      channelRef.current = null;
      void sb.removeChannel(channel);
    };
  }, [conversation.id, members, userId]);

  // Flush offline queued messages when connection returns
  const flushOfflineQueue = useCallback(async () => {
    if (!isOnline || !userId) return;
    const queued = await listPendingMessages(conversation.id);
    for (const item of queued) {
      try {
        const sent = await sendMessageRecord({
          conversationId: item.conversationId,
          senderId: item.senderId,
          clientMessageId: item.clientMessageId,
          messageType: "text",
          body: item.body,
          replyToId: item.replyToId ?? null,
        });
        await removePendingMessage(item.clientMessageId);
        setMessages((prev) =>
          prev.map((m) =>
            m.client_message_id === item.clientMessageId ? { ...sent, delivery_status: "sent" } : m
          )
        );
      } catch {
        // Keep queued for next retry
      }
    }
  }, [conversation.id, isOnline, userId]);

  useEffect(() => {
    if (isOnline) void flushOfflineQueue();
  }, [isOnline, flushOfflineQueue]);

  function broadcastTyping(isTyping: boolean) {
    const now = Date.now();
    if (isTyping && now - typingTimerRef.current < 2400) return;
    typingTimerRef.current = now;
    void channelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { userId, isTyping },
    });
  }

  async function handleLoadOlder() {
    const first = messages[0];
    if (!first || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const older = await fetchMessagesPage(conversation.id, first.created_at, 40);
      setHasMore(older.length >= 40);
      setMessages((prev) => [...older, ...prev]);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSend() {
    if (!userId) return;
    const trimmed = inputText.trim();
    if (!trimmed) return;

    if (editingMsg) {
      try {
        await editMessageText(editingMsg.id, trimmed);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === editingMsg.id ? { ...m, body: trimmed, edited_at: new Date().toISOString() } : m
          )
        );
        setEditingMsg(null);
        setInputText("");
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "Could not edit message.");
      }
      return;
    }

    const clientMessageId = generateClientUuid();
    const optimistic: ChatMessage = {
      id: `local-${clientMessageId}`,
      conversation_id: conversation.id,
      sender_id: userId,
      client_message_id: clientMessageId,
      message_type: "text",
      body: trimmed,
      is_encrypted: false,
      ciphertext: null,
      encryption_meta: null,
      metadata: {},
      reply_to_id: replyTo?.id ?? null,
      forwarded_from_id: null,
      is_pinned: false,
      edited_at: null,
      deleted_for_everyone_at: null,
      expires_at: null,
      created_at: new Date().toISOString(),
      delivery_status: isOnline ? "sending" : "queued",
      sender: profile ?? undefined,
      reactions: [],
      attachments: [],
    };

    setMessages((prev) => [...prev, optimistic]);
    setInputText("");
    setReplyTo(null);
    void saveDraft(conversation.id, "");
    broadcastTyping(false);

    if (!isOnline) {
      await enqueuePendingMessage({
        clientMessageId,
        conversationId: conversation.id,
        senderId: userId,
        body: trimmed,
        replyToId: optimistic.reply_to_id,
        createdAt: optimistic.created_at,
        attempts: 0,
      });
      return;
    }

    setSending(true);
    try {
      const saved = await sendMessageRecord({
        conversationId: conversation.id,
        senderId: userId,
        clientMessageId,
        messageType: "text",
        body: trimmed,
        replyToId: optimistic.reply_to_id,
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.client_message_id === clientMessageId ? { ...saved, delivery_status: "sent" } : m
        )
      );
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.client_message_id === clientMessageId ? { ...m, delivery_status: "failed" } : m
        )
      );
      setNotice(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !userId) return;

    if (!ALLOWED_ATTACHMENT_MIMES.has(file.type)) {
      setNotice("Unsupported file type. Allowed: JPG, PNG, WebP, GIF, PDF, TXT.");
      return;
    }
    if (file.size > MAX_FILE_LIMITS.attachment) {
      setNotice(`Max file size: ${formatBytes(MAX_FILE_LIMITS.attachment)}.`);
      return;
    }

    setSending(true);
    try {
      const att = await uploadConversationAttachment({
        conversationId: conversation.id,
        ownerId: userId,
        file,
        originalName: file.name,
        mimeType: file.type,
        bucket: "attachments",
      });
      const msgType = file.type.startsWith("image/") ? "image" : "file";
      const msg = await sendMessageRecord({
        conversationId: conversation.id,
        senderId: userId,
        clientMessageId: generateClientUuid(),
        messageType: msgType,
        body: file.name,
      });
      await linkAttachmentToMessage(att.id, msg.id);
      setMessages((prev) => [
        ...prev,
        { ...msg, attachments: [att], delivery_status: "sent" },
      ]);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSending(false);
    }
  }

  async function handleSendVoice(blob: Blob, durationMs: number, waveform: number[]) {
    if (!userId) return;
    if (blob.size > MAX_FILE_LIMITS.voiceNote) {
      setNotice("Voice note exceeds 3 MB limit.");
      return;
    }
    setRecordingVoice(false);
    setSending(true);
    try {
      const att = await uploadConversationAttachment({
        conversationId: conversation.id,
        ownerId: userId,
        file: blob,
        originalName: `voice-${Date.now()}.webm`,
        mimeType: blob.type || "audio/webm",
        bucket: "voice-notes",
        durationMs,
        waveform,
      });
      const msg = await sendMessageRecord({
        conversationId: conversation.id,
        senderId: userId,
        clientMessageId: generateClientUuid(),
        messageType: "voice",
        body: `Voice note (${formatDurationMs(durationMs)})`,
      });
      await linkAttachmentToMessage(att.id, msg.id);
      setMessages((prev) => [...prev, { ...msg, attachments: [att], delivery_status: "sent" }]);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Voice note upload failed.");
    } finally {
      setSending(false);
    }
  }

  async function handleCreatePoll() {
    if (!userId) return;
    const cleanOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    const parsed = createPollSchema.safeParse({ question: pollQuestion, options: cleanOptions });
    if (!parsed.success) {
      setNotice(parsed.error.issues[0]?.message ?? "Enter a poll question and at least 2 options.");
      return;
    }
    const msg = await sendMessageRecord({
      conversationId: conversation.id,
      senderId: userId,
      clientMessageId: generateClientUuid(),
      messageType: "poll",
      body: parsed.data.question,
      metadata: {
        poll: {
          question: parsed.data.question,
          options: parsed.data.options.map((label, idx) => ({ id: `opt-${idx}`, label })),
        },
      },
    });
    setMessages((prev) => [...prev, { ...msg, delivery_status: "sent" }]);
    setPollModalOpen(false);
    setPollQuestion("");
    setPollOptions(["", ""]);
  }

  async function handleReaction(msg: ChatMessage, emoji: string) {
    if (!userId) return;
    const reacted = Boolean(msg.reactions?.some((r) => r.user_id === userId && r.emoji === emoji));
    await toggleReaction(msg.id, userId, emoji, reacted);
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msg.id) return m;
        const current = m.reactions ?? [];
        const next = reacted
          ? current.filter((r) => !(r.user_id === userId && r.emoji === emoji))
          : [...current, { message_id: m.id, user_id: userId, emoji, created_at: new Date().toISOString() }];
        return { ...m, reactions: next };
      })
    );
    setEmojiMenuFor(null);
  }

  async function handleSubmitReport() {
    if (!userId || !reportTarget || reportReason.trim().length < 5) return;
    await submitUserReport({
      reporterId: userId,
      reportedUserId: reportTarget.sender_id,
      conversationId: conversation.id,
      messageId: reportTarget.id,
      category: "harassment",
      description: reportReason.trim(),
      // Only explicitly selected excerpt submitted by user
      evidenceExcerpt: reportTarget.body?.slice(0, 500) ?? null,
    });
    setReportTarget(null);
    setReportReason("");
    setNotice("Report submitted for moderator review.");
  }

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => (m.body ?? "").toLowerCase().includes(q));
  }, [messages, searchQuery]);

  const pinnedMessages = useMemo(() => messages.filter((m) => m.is_pinned), [messages]);
  const displayTitle = conversation.kind === "direct" ? peerName || "Direct Message" : conversation.title || "Conversation";
  const canPost =
    conversation.channel_type !== "announcement" ||
    myMembership?.role === "owner" ||
    myMembership?.role === "admin" ||
    myMembership?.role === "moderator";

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
        {/* Conversation Header */}
        {!compact && (
          <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              {onBack && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="shrink-0 md:hidden"
                  onClick={onBack}
                  aria-label="Back to messages"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              )}
              <Avatar
                name={displayTitle}
                seed={conversation.id}
                src={peerAvatar}
                size="sm"
                online={conversation.kind === "direct" ? onlineUsers.length > 1 : undefined}
              />
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">{displayTitle}</h2>
                  {conversation.is_e2ee_experimental && (
                    <Badge variant="warning" className="hidden shrink-0 py-0 text-[10px] sm:inline-flex">
                      <Lock className="h-2.5 w-2.5" /> E2EE (beta)
                    </Badge>
                  )}
                </div>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {typingUsers.length > 0
                    ? "Typing..."
                    : conversation.kind === "direct"
                      ? onlineUsers.length > 1
                        ? "Online"
                        : "Offline"
                      : `${members.length} members`}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
              {onStartCall && conversation.kind === "direct" && (
                <>
                  <Button size="icon" variant="ghost" onClick={() => onStartCall("audio")} title="Audio call">
                    <Phone className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => onStartCall("video")} title="Video call">
                    <Video className="h-4 w-4" />
                  </Button>
                </>
              )}
              <Button size="icon" variant="ghost" onClick={() => setSearchOpen((v) => !v)} title="Search">
                <Search className="h-4 w-4" />
              </Button>
              <Button size="icon" variant="ghost" className="hidden xl:inline-flex" onClick={() => setInspectorOpen((v) => !v)} title="Details">
                <Info className="h-4 w-4" />
              </Button>
            </div>
          </header>
        )}

        {searchOpen && (
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search loaded messages locally..."
              className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchOpen(false);
              }}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {notice && (
          <div className="flex items-center justify-between border-b border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-200">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-5" style={{ display: "flex", flexDirection: "column", gap: "var(--msg-gap)" }}>
          {hasMore && !loading && messages.length >= 40 && (
            <div className="flex justify-center pb-2">
              <Button size="sm" variant="ghost" onClick={handleLoadOlder} disabled={loadingOlder}>
                {loadingOlder ? "Loading..." : "Load older messages"}
              </Button>
            </div>
          )}

          {loading ? (
            <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-muted)]">
              Loading conversation...
            </div>
          ) : visibleMessages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-[var(--text-muted)]">
              <p>No messages yet. Say hello to start the conversation.</p>
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const mine = msg.sender_id === userId;
              const deleted = Boolean(msg.deleted_for_everyone_at);
              const groupedReactions = (msg.reactions ?? []).reduce<Record<string, number>>((acc, r) => {
                acc[r.emoji] = (acc[r.emoji] ?? 0) + 1;
                return acc;
              }, {});
              const replied = msg.reply_to_id ? messages.find((x) => x.id === msg.reply_to_id) : null;

              return (
                <div
                  key={msg.id}
                  className={cn("group flex items-end gap-2", mine ? "justify-end" : "justify-start")}
                >
                  {!mine && (
                    <Avatar
                      name={msg.sender?.display_name ?? "User"}
                      seed={msg.sender_id ?? msg.id}
                      size="xs"
                    />
                  )}

                  <div className={cn("relative min-w-0 max-w-[85%] sm:max-w-[72%] lg:max-w-[65%]", mine && "flex flex-col items-end")}>
                    {/* Quick hover actions */}
                    {!deleted && (
                      <div
                        className={cn(
                          "absolute -top-6 z-10 hidden max-w-[calc(100vw-4rem)] items-center gap-0.5 overflow-x-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1 py-0.5 shadow-sm group-hover:flex",
                          mine ? "right-0" : "left-0"
                        )}
                      >
                        <button type="button" onClick={() => setEmojiMenuFor(emojiMenuFor === msg.id ? null : msg.id)} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer" title="React">
                          <Smile className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => setReplyTo(msg)} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer" title="Reply">
                          <Reply className="h-3 w-3" />
                        </button>
                        {msg.body && (
                          <button type="button" onClick={() => navigator.clipboard?.writeText(msg.body ?? "")} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer" title="Copy">
                            <Copy className="h-3 w-3" />
                          </button>
                        )}
                        {userId && (
                          <button type="button" onClick={() => void bookmarkMessage(userId, msg.id).then(() => setNotice("Saved to bookmarks."))} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer" title="Bookmark">
                            <Bookmark className="h-3 w-3" />
                          </button>
                        )}
                        <button type="button" onClick={() => void togglePinMessage(msg.id, !msg.is_pinned).then(() => setMessages((p) => p.map((x) => x.id === msg.id ? { ...x, is_pinned: !msg.is_pinned } : x)))} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer" title="Pin">
                          <Pin className="h-3 w-3" />
                        </button>
                        {mine && msg.message_type === "text" && (
                          <button type="button" onClick={() => { setEditingMsg(msg); setInputText(msg.body ?? ""); }} className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer" title="Edit">
                            <Edit3 className="h-3 w-3" />
                          </button>
                        )}
                        {(mine || myMembership?.role === "owner" || myMembership?.role === "admin") && (
                          <button type="button" onClick={() => void deleteMessageForEveryone(msg.id)} className="p-1 text-red-400 hover:text-red-300 cursor-pointer" title="Delete for everyone">
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                        {!mine && userId && (
                          <button type="button" onClick={() => void hideMessageForMe(userId, msg.id).then(() => setMessages((p) => p.filter((x) => x.id !== msg.id)))} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer" title="Hide for me">
                            <X className="h-3 w-3" />
                          </button>
                        )}
                        {!mine && (
                          <button type="button" onClick={() => setReportTarget(msg)} className="p-1 text-amber-400 hover:text-amber-300 cursor-pointer" title="Report message">
                            <Flag className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}

                    {emojiMenuFor === msg.id && (
                      <div className={cn("absolute -top-12 z-20 flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 shadow-lg", mine ? "right-0" : "left-0")}>
                        {QUICK_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleReaction(msg, emoji)}
                            className="text-sm hover:scale-125 transition-transform cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}

                    <div
                      className={cn(
                        "rounded-[var(--radius-bubble)] border px-3.5 py-2 text-sm leading-relaxed",
                        mine
                          ? "border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--bubble-own)] text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bubble-peer)] text-[var(--text-primary)]",
                        deleted && "italic text-[var(--text-muted)]"
                      )}
                    >
                      {!mine && conversation.kind !== "direct" && msg.sender?.display_name && (
                        <div className="mb-0.5 text-[11px] font-semibold text-[var(--accent)]">
                          {msg.sender.display_name}
                        </div>
                      )}

                      {replied && (
                        <div className="mb-1.5 rounded-lg border-l-2 border-[var(--accent)] bg-black/20 px-2 py-1 text-[11px] text-[var(--text-secondary)]">
                          {replied.deleted_for_everyone_at ? "Deleted message" : replied.body?.slice(0, 80)}
                        </div>
                      )}

                      {deleted ? (
                        <span className="text-xs">This message was deleted.</span>
                      ) : msg.is_encrypted && !msg.decrypted_body ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-amber-300">
                          <Lock className="h-3.5 w-3.5" />
                          Encrypted message (device key required to decrypt locally)
                        </span>
                      ) : msg.message_type === "poll" && msg.metadata?.poll ? (
                        <div className="w-full min-w-0 max-w-[260px] space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            <BarChart2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                            <span className="wrap-anywhere">{msg.metadata.poll.question}</span>
                          </div>
                          <div className="space-y-1.5">
                            {msg.metadata.poll.options.map((opt) => (
                              <div
                                key={opt.id}
                                className="wrap-anywhere rounded-lg border border-[var(--border-subtle)] bg-black/20 px-3 py-1.5 text-xs"
                              >
                                {opt.label}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <>
                          {msg.attachments?.map((att) => {
                            const url = signedUrls[att.id];
                            if (att.bucket === "voice-notes") {
                              return (
                                <div key={att.id} className="mb-1.5 w-full min-w-0 max-w-[260px] space-y-1">
                                  <div className="flex items-center gap-2">
                                    <Mic className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                                    <span className="text-[11px] text-[var(--text-secondary)]">
                                      Voice · {formatDurationMs(att.duration_ms ?? 0)}
                                    </span>
                                  </div>
                                  {url && <audio src={url} controls className="h-8 w-full max-w-full" />}
                                </div>
                              );
                            }
                            if (att.mime_type.startsWith("image/") && url) {
                              return (
                                <a key={att.id} href={url} target="_blank" rel="noreferrer" className="mb-1.5 block overflow-hidden rounded-xl">
                                  <img src={url} alt={att.original_name} className="max-h-64 h-auto max-w-full rounded-xl object-cover" loading="lazy" />
                                </a>
                              );
                            }
                            return (
                              <a
                                key={att.id}
                                href={url ?? "#"}
                                target="_blank"
                                rel="noreferrer"
                                className="mb-1.5 flex max-w-full items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-black/20 px-3 py-2 text-xs hover:bg-black/30"
                              >
                                <FileText className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                                <span className="min-w-0 truncate">{att.original_name}</span>
                                <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                                  {formatBytes(att.size_bytes)}
                                </span>
                              </a>
                            );
                          })}
                          {msg.body && <p className="wrap-anywhere whitespace-pre-wrap text-[13.5px]">{msg.decrypted_body ?? msg.body}</p>}
                        </>
                      )}

                      <div className={cn("mt-1 flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]", mine && "justify-end")}>
                        {msg.is_pinned && <Pin className="h-2.5 w-2.5 text-[var(--accent)]" />}
                        {msg.edited_at && <span>edited</span>}
                        {showTimestamps && <span>{formatShortTime(msg.created_at)}</span>}
                        {mine && (
                          msg.delivery_status === "queued" ? (
                            <span title="Queued offline" className="inline-flex items-center gap-0.5 text-amber-400">
                              <Clock className="h-2.5 w-2.5" /> queued
                            </span>
                          ) : msg.delivery_status === "failed" ? (
                            <span className="text-red-400">failed</span>
                          ) : msg.delivery_status === "read" ? (
                            <CheckCheck className="h-3 w-3 text-sky-400" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )
                        )}
                      </div>
                    </div>

                    {Object.keys(groupedReactions).length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {Object.entries(groupedReactions).map(([emoji, count]) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleReaction(msg, emoji)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <span>{emoji}</span>
                            <span className="text-[10px] text-[var(--text-secondary)]">{count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Composer */}
        <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 sm:px-4">
          {(replyTo || editingMsg) && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-2 border-[var(--accent)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-[var(--accent)]">
                  {editingMsg ? "Editing message" : "Replying to"}
                </span>
                <p className="truncate text-[var(--text-secondary)]">
                  {(editingMsg ?? replyTo)?.body ?? ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReplyTo(null);
                  setEditingMsg(null);
                  setInputText("");
                }}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!canPost ? (
            <div className="py-2 text-center text-xs text-[var(--text-muted)]">
              Moderators only.
            </div>
          ) : recordingVoice ? (
            <VoiceRecorder onSend={handleSendVoice} onCancel={() => setRecordingVoice(false)} />
          ) : (
            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain"
                className="hidden"
                onChange={handleFileSelect}
              />
              <Button size="icon" variant="ghost" className="shrink-0" onClick={() => fileInputRef.current?.click()} title="Attach (max 5 MB)">
                <Paperclip className="h-4 w-4" />
              </Button>
              {!compact && (
                <Button size="icon" variant="ghost" className="hidden shrink-0 sm:inline-flex" onClick={() => setPollModalOpen(true)} title="Poll">
                  <BarChart2 className="h-4 w-4" />
                </Button>
              )}
              <Button size="icon" variant="ghost" className="shrink-0" onClick={() => setRecordingVoice(true)} title="Voice note">
                <Mic className="h-4 w-4" />
              </Button>

              <textarea
                rows={1}
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  broadcastTyping(e.target.value.length > 0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={isOnline ? "Message..." : "Queued offline..."}
                className="max-h-28 min-h-[38px] min-w-0 flex-1 resize-none rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none sm:px-3.5"
              />

              <Button
                variant="primary"
                size="icon"
                className="shrink-0"
                disabled={sending || !inputText.trim()}
                onClick={() => void handleSend()}
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Inspector panel */}
      {inspectorOpen && !compact && (
        <aside className="hidden w-72 shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] xl:flex">
          <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Details
            </h3>
            <button type="button" onClick={() => setInspectorOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            <div className="text-center">
              <Avatar name={displayTitle} seed={conversation.id} src={peerAvatar} size="lg" className="mx-auto" />
              <h4 className="mt-2.5 truncate text-sm font-semibold">{displayTitle}</h4>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{conversation.description || "Private chat"}</p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-3 text-xs">
              <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                {conversation.is_e2ee_experimental ? "Experimental E2EE" : "RLS protected"}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                {conversation.is_e2ee_experimental
                  ? "Local AES-256-GCM mode (no Double Ratchet yet)."
                  : "Access controlled per member."}
              </p>
            </div>

            <div>
              <h5 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Pinned ({pinnedMessages.length})
              </h5>
              {pinnedMessages.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No pinned messages yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {pinnedMessages.map((pm) => (
                    <div key={pm.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs text-[var(--text-secondary)]">
                      {pm.body?.slice(0, 120) || "Attachment"}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h5 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Members ({members.length})
              </h5>
              <div className="space-y-2">
                {members.map((m) => (
                  <div key={m.user_id} className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar
                        name={m.profile?.display_name ?? "Member"}
                        seed={m.user_id}
                        size="xs"
                        online={onlineUsers.includes(m.user_id)}
                      />
                      <span className="truncate text-xs text-[var(--text-primary)]">
                        {m.profile?.display_name ?? m.user_id.slice(0, 6)}
                      </span>
                    </div>
                    {m.role !== "member" && <Badge variant="accent" className="text-[10px] py-0">{m.role}</Badge>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Create Poll Modal */}
      <Modal open={pollModalOpen} onClose={() => setPollModalOpen(false)} title="New poll">
        <div className="space-y-3">
          <Input placeholder="Ask a question..." value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} />
          {pollOptions.map((opt, idx) => (
            <Input
              key={idx}
              placeholder={`Option ${idx + 1}`}
              value={opt}
              onChange={(e) => setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
            />
          ))}
          {pollOptions.length < 6 && (
            <Button size="sm" variant="ghost" onClick={() => setPollOptions((prev) => [...prev, ""])}>
              + Add option
            </Button>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setPollModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleCreatePoll()}>Post poll</Button>
          </div>
        </div>
      </Modal>

      {/* Report Modal */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Report message"
        description="Only this excerpt is shared with moderators."
      >
        <div className="space-y-3">
          {reportTarget?.body && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs text-[var(--text-secondary)]">
              &ldquo;{reportTarget.body.slice(0, 180)}&rdquo;
            </div>
          )}
          <Textarea
            rows={3}
            placeholder="Describe why you are reporting this message..."
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => void handleSubmitReport()}>Submit report</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
