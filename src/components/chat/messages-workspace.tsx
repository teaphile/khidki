"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  BellOff,
  FolderPlus,
  MessageSquarePlus,
  Pin,
  Search,
  Users,
} from "lucide-react";
import {
  createFolder,
  createGroupConversation,
  createOrGetDirectConversation,
  fetchFolders,
  listMyConversations,
  searchProfiles,
  updateMembership,
} from "@/adapters/supabase/repository";
import type { ConversationSummary, Profile, UserFolder } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { cn, formatConversationTime } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ChatView } from "@/components/chat/chat-view";
import { CallModal } from "@/components/chat/call-modal";

type InboxFilter = "all" | "unread" | "pinned" | "groups" | "archived";

export function MessagesWorkspace({ initialConversationId }: { initialConversationId?: string }) {
  const router = useRouter();
  const userId = useAppStore((s) => s.userId);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [folders, setFolders] = useState<UserFolder[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId ?? null);
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newMode, setNewMode] = useState<"direct" | "group">("direct");
  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState<Profile[]>([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [enableE2ee, setEnableE2ee] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [callState, setCallState] = useState<{ open: boolean; type: "audio" | "video" }>({ open: false, type: "audio" });
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    if (!userId) return;
    try {
      const [convs, fl] = await Promise.all([listMyConversations(userId), fetchFolders(userId)]);
      setConversations(convs);
      setFolders(fl);
      if (initialConversationId) setSelectedId(initialConversationId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inbox.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, initialConversationId]);

  useEffect(() => {
    if (!newChatOpen) return;
    const t = setTimeout(() => {
      searchProfiles(userQuery)
        .then((rows) => setUserResults(rows.filter((p) => p.id !== userId)))
        .catch(() => setUserResults([]));
    }, 220);
    return () => clearTimeout(t);
  }, [newChatOpen, userQuery, userId]);

  const filtered = useMemo(() => {
    return conversations.filter((item) => {
      const isArch = item.membership.is_archived;
      if (filter === "archived") return isArch;
      if (isArch) return false;
      if (filter === "unread" && item.membership.unread_count === 0) return false;
      if (filter === "pinned" && !item.membership.is_pinned) return false;
      if (filter === "groups" && item.conversation.kind !== "group" && item.conversation.kind !== "channel") return false;
      const q = search.trim().toLowerCase();
      if (q) {
        const title = item.conversation.kind === "direct" ? item.peer?.display_name ?? "" : item.conversation.title ?? "";
        return title.toLowerCase().includes(q) || (item.conversation.last_message_preview ?? "").toLowerCase().includes(q);
      }
      return true;
    });
  }, [conversations, filter, search]);

  const active = useMemo(
    () => conversations.find((c) => c.conversation.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  async function startDirect(peerId: string) {
    try {
      const convId = await createOrGetDirectConversation(peerId);
      setNewChatOpen(false);
      await refresh();
      setSelectedId(convId);
      router.push(`/messages/${convId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open conversation.");
    }
  }

  async function handleCreateGroup() {
    if (groupTitle.trim().length < 2) {
      setError("Group title must be at least 2 characters.");
      return;
    }
    try {
      const convId = await createGroupConversation({
        title: groupTitle.trim(),
        description: groupDesc.trim(),
        memberIds: selectedMemberIds,
        enableE2ee,
      });
      setNewChatOpen(false);
      setGroupTitle("");
      setGroupDesc("");
      setSelectedMemberIds([]);
      await refresh();
      setSelectedId(convId);
      router.push(`/messages/${convId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create group.");
    }
  }

  async function handleCreateFolder() {
    if (!userId || !newFolderName.trim()) return;
    await createFolder(userId, newFolderName.trim(), "#f97352");
    setNewFolderName("");
    setFolderModalOpen(false);
    await refresh();
  }

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <aside
        className={cn(
          "flex w-full shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] md:w-80",
          selectedId && "hidden md:flex"
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-4">
          <h1 className="text-sm font-semibold">Messages</h1>
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" onClick={() => setFolderModalOpen(true)} title="New folder">
              <FolderPlus className="h-4 w-4" />
            </Button>
            <Button size="icon" variant="primary" onClick={() => setNewChatOpen(true)} title="New conversation">
              <MessageSquarePlus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="space-y-2 border-b border-[var(--border-subtle)] p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats..."
              className="h-9 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div className="flex gap-1 overflow-x-auto pb-0.5">
            {(["all", "unread", "pinned", "groups", "archived"] as InboxFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium capitalize transition-colors cursor-pointer",
                  filter === f
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                )}
              >
                {f}
              </button>
            ))}
          </div>
          {folders.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto">
              {folders.map((fl) => (
                <span key={fl.id} className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  {fl.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {error && <p className="px-4 py-2 text-xs text-red-400">{error}</p>}

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {loading ? (
            <p className="py-10 text-center text-xs text-[var(--text-muted)]">Loading...</p>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No conversations here"
              description="Start a private 1:1 chat or create a group with your friends."
              action={
                <Button size="sm" variant="primary" onClick={() => setNewChatOpen(true)}>
                  Start chat
                </Button>
              }
            />
          ) : (
            filtered.map((item) => {
              const title =
                item.conversation.kind === "direct"
                  ? item.peer?.display_name || "Direct Message"
                  : item.conversation.title || "Group";
              const isSelected = selectedId === item.conversation.id;
              return (
                <div
                  key={item.conversation.id}
                  onClick={() => {
                    setSelectedId(item.conversation.id);
                    router.push(`/messages/${item.conversation.id}`);
                  }}
                  className={cn(
                    "group flex cursor-pointer items-center gap-3 rounded-[var(--radius-ui)] px-2.5 py-2.5 transition-colors",
                    isSelected ? "bg-[var(--bg-active)]" : "hover:bg-[var(--bg-hover)]"
                  )}
                >
                  <Avatar name={title} seed={item.conversation.id} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{title}</span>
                      <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                        {formatConversationTime(item.conversation.last_message_at)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] text-[var(--text-secondary)]">
                        {item.conversation.last_message_preview || "Start chatting..."}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {item.membership.is_muted && <BellOff className="h-3 w-3 text-[var(--text-muted)]" />}
                        {item.membership.is_pinned && <Pin className="h-3 w-3 text-[var(--accent)]" />}
                        {item.membership.unread_count > 0 && (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white">
                            {item.membership.unread_count}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {userId && (
                    <div className="hidden gap-0.5 group-hover:flex" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        title={item.membership.is_pinned ? "Unpin" : "Pin"}
                        onClick={() =>
                          void updateMembership(item.conversation.id, userId, { is_pinned: !item.membership.is_pinned }).then(refresh)
                        }
                        className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pin className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title={item.membership.is_archived ? "Unarchive" : "Archive"}
                        onClick={() =>
                          void updateMembership(item.conversation.id, userId, { is_archived: !item.membership.is_archived }).then(refresh)
                        }
                        className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Archive className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      <section className={cn("flex min-w-0 flex-1 flex-col overflow-hidden", !selectedId && "hidden md:flex")}>
        {active ? (
          <ChatView
            conversation={active.conversation}
            peerName={active.peer?.display_name}
            onStartCall={(type) => setCallState({ open: true, type })}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center atmosphere-bg">
            <EmptyState
              icon={MessageSquarePlus}
              title="Select a conversation"
              description="Choose an existing chat from the left panel or start a new private or group conversation."
              action={
                <Button variant="primary" size="sm" onClick={() => setNewChatOpen(true)}>
                  New conversation
                </Button>
              }
            />
          </div>
        )}
      </section>

      {active && (
        <CallModal
          open={callState.open}
          conversationId={active.conversation.id}
          peerName={active.peer?.display_name ?? active.conversation.title ?? "Peer"}
          callType={callState.type}
          onClose={() => setCallState((s) => ({ ...s, open: false }))}
        />
      )}

      <Modal open={newChatOpen} onClose={() => setNewChatOpen(false)} title="Start a conversation" description="Search real registered accounts by username or display name.">
        <div className="mb-3 flex gap-1.5">
          <Button size="sm" variant={newMode === "direct" ? "primary" : "secondary"} onClick={() => setNewMode("direct")}>Direct Message</Button>
          <Button size="sm" variant={newMode === "group" ? "primary" : "secondary"} onClick={() => setNewMode("group")}>New Group</Button>
        </div>

        {newMode === "group" && (
          <div className="mb-3 space-y-2">
            <Input placeholder="Group title" value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} />
            <Textarea rows={2} placeholder="Description (optional)" value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)} />
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input type="checkbox" checked={enableE2ee} onChange={(e) => setEnableE2ee(e.target.checked)} className="accent-[var(--accent)]" />
              Mark as Experimental E2EE group
            </label>
          </div>
        )}

        <Input placeholder="Search username or name..." value={userQuery} onChange={(e) => setUserQuery(e.target.value)} />
        <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
          {userResults.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">No matching users found yet.</p>
          ) : (
            userResults.map((u) => {
              const checked = selectedMemberIds.includes(u.id);
              return (
                <div
                  key={u.id}
                  onClick={() => {
                    if (newMode === "direct") void startDirect(u.id);
                    else setSelectedMemberIds((prev) => (prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]));
                  }}
                  className={cn(
                    "flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 transition-colors",
                    checked ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar name={u.display_name} seed={u.id} size="sm" />
                    <div>
                      <div className="text-xs font-semibold">{u.display_name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">@{u.username}</div>
                    </div>
                  </div>
                  {newMode === "group" && <span className="text-[11px] text-[var(--accent)]">{checked ? "Added" : "Add"}</span>}
                </div>
              );
            })
          )}
        </div>
        {newMode === "group" && (
          <div className="mt-4 flex justify-end">
            <Button variant="primary" onClick={() => void handleCreateGroup()}>
              Create group ({selectedMemberIds.length})
            </Button>
          </div>
        )}
      </Modal>

      <Modal open={folderModalOpen} onClose={() => setFolderModalOpen(false)} title="Create conversation folder">
        <div className="space-y-3">
          <Input placeholder="e.g. Music Circle, Work, Close Friends" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setFolderModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleCreateFolder()}>Create</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
