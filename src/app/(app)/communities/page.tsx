"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Radio, Users } from "lucide-react";
import { createCommunity, fetchCommunities } from "@/adapters/supabase/repository";
import { createCommunitySchema } from "@/core/validation";
import type { Community } from "@/core/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export default function CommunitiesPage() {
  const router = useRouter();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [category, setCategory] = useState("music");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCommunities()
      .then(setCommunities)
      .catch(() => setCommunities([]))
      .finally(() => setLoading(false));
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = createCommunitySchema.safeParse({ name, slug, description, visibility, category });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check community details.");
      return;
    }
    try {
      const id = await createCommunity(parsed.data);
      setOpen(false);
      router.push(`/communities/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create community.");
    }
  }

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Communities & Channels</h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Topic-based hubs with announcements, roles, and group channels.</p>
          </div>
          <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Create community
          </Button>
        </div>

        {loading ? (
          <p className="py-12 text-center text-xs text-[var(--text-muted)]">Loading communities...</p>
        ) : communities.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <EmptyState
              icon={Radio}
              title="No communities yet"
              description="Launch a public or private community with automatic #announcements and #general channels."
              action={<Button variant="primary" onClick={() => setOpen(true)}>Create community</Button>}
            />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {communities.map((comm) => (
              <Link
                key={comm.id}
                href={`/communities/${comm.id}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 hover:border-[var(--accent)]/50 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] font-bold">
                    {comm.name.slice(0, 2).toUpperCase()}
                  </div>
                  <Badge variant={comm.visibility === "public" ? "success" : "default"}>{comm.visibility}</Badge>
                </div>
                <h2 className="mt-3 text-sm font-semibold">{comm.name}</h2>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{comm.description || "Community space on MeloSaath."}</p>
                <div className="mt-4 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>#{comm.slug}</span>
                  <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> {comm.category}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create community">
        <form onSubmit={handleCreate} className="space-y-3">
          <Input
            placeholder="Community name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slug) setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
            }}
            required
          />
          <Input placeholder="url-slug" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} required />
          <Textarea rows={2} placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as "public" | "private")}
              className="h-10 rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs"
            >
              <option value="public">Public</option>
              <option value="private">Private</option>
            </select>
            <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" />
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
