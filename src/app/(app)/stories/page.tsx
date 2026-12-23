"use client";

import { useEffect, useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { createStory, fetchActiveStories } from "@/adapters/supabase/repository";
import { createStorySchema } from "@/core/validation";
import type { Story } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { formatConversationTime } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

const STORY_BACKGROUNDS = [
  "linear-gradient(135deg, #1e1b4b 0%, #7c2d12 100%)",
  "linear-gradient(135deg, #0f172a 0%, #4c1d95 100%)",
  "linear-gradient(135deg, #134e4a 0%, #1d4ed8 100%)",
  "linear-gradient(135deg, #831843 0%, #f97316 100%)",
];

export default function StoriesPage() {
  const userId = useAppStore((s) => s.userId);
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [caption, setCaption] = useState("");
  const [bg, setBg] = useState(STORY_BACKGROUNDS[0]!);
  const [audience, setAudience] = useState<"everyone" | "friends" | "close_friends">("friends");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchActiveStories()
      .then(setStories)
      .catch(() => setStories([]))
      .finally(() => setLoading(false));
  }, []);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setError(null);
    const parsed = createStorySchema.safeParse({
      media_type: "text",
      caption,
      background_style: bg,
      audience,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Add text to post a story.");
      return;
    }
    const created = await createStory({
      authorId: userId,
      mediaType: "text",
      caption: parsed.data.caption,
      backgroundStyle: parsed.data.background_style,
      audience: parsed.data.audience,
    });
    setStories((prev) => [created, ...prev]);
    setCaption("");
    setOpen(false);
  }

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Stories & Moments</h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Ephemeral 24-hour updates restricted by audience & RLS policies.</p>
          </div>
          <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Share story
          </Button>
        </div>

        {loading ? (
          <p className="py-12 text-center text-xs text-[var(--text-muted)]">Loading stories...</p>
        ) : stories.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <EmptyState
              icon={Sparkles}
              title="No active stories"
              description="Post a mood, lyric line, or moment for friends or close friends. Stories expire after 24 hours."
              action={<Button variant="primary" onClick={() => setOpen(true)}>Share story</Button>}
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((st) => (
              <div
                key={st.id}
                style={{ background: st.background_style }}
                className="flex min-h-[240px] flex-col justify-between rounded-2xl border border-white/10 p-5 text-white shadow-lg"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Avatar name={st.author?.display_name ?? "User"} seed={st.author_id} size="xs" />
                    <div>
                      <div className="text-xs font-semibold">{st.author?.display_name ?? "Listener"}</div>
                      <div className="text-[10px] text-white/70">{formatConversationTime(st.created_at)}</div>
                    </div>
                  </div>
                  <Badge className="bg-black/30 border-white/15 text-white/90">{st.audience.replace("_", " ")}</Badge>
                </div>
                <p className="my-6 text-base font-medium leading-relaxed">{st.caption}</p>
                <div className="text-[10px] text-white/60">Expires in 24h</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Share a story">
        <form onSubmit={handlePost} className="space-y-4">
          <div style={{ background: bg }} className="rounded-xl p-5 min-h-[140px] flex items-center justify-center text-center text-white">
            <Textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a thought, lyric, or listening mood..."
              className="border-none bg-transparent text-center text-base text-white placeholder:text-white/60 focus:ring-0"
              maxLength={300}
            />
          </div>
          <div className="flex gap-2">
            {STORY_BACKGROUNDS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setBg(swatch)}
                style={{ background: swatch }}
                className={`h-8 w-8 rounded-full cursor-pointer border-2 ${bg === swatch ? "border-white" : "border-transparent"}`}
              />
            ))}
          </div>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as typeof audience)}
            className="h-10 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs"
          >
            <option value="friends">Friends only</option>
            <option value="close_friends">Close friends</option>
            <option value="everyone">Everyone (authenticated)</option>
          </select>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Publish story</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
