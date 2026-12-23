"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { updateMyProfile } from "@/adapters/supabase/repository";
import { useAppStore } from "@/stores/app-store";
import { MeloSaathLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";

const INTEREST_OPTIONS = [
  "Indie",
  "Lo-Fi",
  "Ghazal & Sufi",
  "Electronic",
  "Hip-Hop",
  "Classical",
  "Jazz",
  "Podcasts",
  "Coding",
  "Late Night",
  "Film Scores",
  "Acoustic",
];

export default function OnboardingPage() {
  const router = useRouter();
  const userId = useAppStore((s) => s.userId);
  const profile = useAppStore((s) => s.profile);
  const setProfile = useAppStore((s) => s.setProfile);

  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [location, setLocation] = useState(profile?.location ?? "");
  const [selectedInterests, setSelectedInterests] = useState<string[]>(profile?.interests ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleInterest(tag: string) {
    setSelectedInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 8 ? [...prev, tag] : prev
    );
  }

  async function handleComplete(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) {
      router.push("/login");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await updateMyProfile(userId, {
        display_name: displayName.trim() || profile?.username || "Listener",
        bio: bio.trim(),
        location: location.trim(),
        interests: selectedInterests,
        is_onboarded: true,
      });
      setProfile(updated);
      router.push("/home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen atmosphere-bg bg-[var(--bg-canvas)] flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-7 shadow-[var(--shadow-soft)]">
        <MeloSaathLogo className="mb-5" />
        <h1 className="text-xl font-semibold">Set up your listening identity</h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Everything here respects your privacy settings and can be changed anytime.
        </p>

        <form onSubmit={handleComplete} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Display name</label>
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={profile?.username ?? "Your name"}
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Bio</label>
            <Textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="A line about you or what keeps you playing..."
              maxLength={400}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Location <span className="text-[var(--text-muted)]">(optional, privacy-controlled)</span>
            </label>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country" />
          </div>
          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Music & vibe tags ({selectedInterests.length}/8)
            </label>
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((tag) => {
                const active = selectedInterests.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleInterest(tag)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer border ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex items-center justify-between pt-2">
            <Button variant="ghost" onClick={() => router.push("/home")}>
              Skip for now
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Enter MeloSaath
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
