"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Database,
  Download,
  HardDrive,
  KeyRound,
  Laptop,
  LogOut,
  Palette,
  Save,
  Shield,
  Trash2,
  User,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import {
  fetchMyDevices,
  fetchMyStorageUsage,
  publishDevicePublicKeys,
  registerOrTouchDevice,
  revokeDevice,
  updateAccountSettings,
  updateMyProfile,
} from "@/adapters/supabase/repository";
import { experimentalCrypto } from "@/adapters/crypto/web-crypto-adapter";
import { clearOfflineCache } from "@/adapters/local/offline-store";
import { getPublicEnv } from "@/lib/env";
import type {
  AccountSettings,
  BorderRadiusPreset,
  BubbleStyle,
  DensityPreset,
  FontFamilyPreset,
  FontSizePreset,
  StorageUsageRow,
  ThemeMode,
  UserDevice,
  VisibilityLevel,
  VisualizerStyle,
} from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { cn, formatBytes } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";

const ACCENT_PRESETS = [
  { name: "Sunset Coral", primary: "#f97352", secondary: "#8b5cf6" },
  { name: "Aurora Violet", primary: "#8b5cf6", secondary: "#06b6d4" },
  { name: "Emerald Pulse", primary: "#10b981", secondary: "#3b82f6" },
  { name: "Amber Vinyl", primary: "#f59e0b", secondary: "#ef4444" },
  { name: "Rose Quartz", primary: "#ec4899", secondary: "#6366f1" },
];

type SettingsTab = "profile" | "appearance" | "privacy" | "devices" | "storage";

export default function SettingsPage() {
  const router = useRouter();
  const env = getPublicEnv();
  const userId = useAppStore((s) => s.userId);
  const profile = useAppStore((s) => s.profile);
  const settings = useAppStore((s) => s.settings);
  const setProfile = useAppStore((s) => s.setProfile);
  const setSettings = useAppStore((s) => s.setSettings);
  const patchSettingsLocal = useAppStore((s) => s.patchSettingsLocal);

  const [tab, setTab] = useState<SettingsTab>("appearance");
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [location, setLocation] = useState(profile?.location ?? "");
  const [statusText, setStatusText] = useState(profile?.status_text ?? "");
  const [devices, setDevices] = useState<UserDevice[]>([]);
  const [usage, setUsage] = useState<StorageUsageRow[]>([]);
  const [safetyFingerprint, setSafetyFingerprint] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name);
      setBio(profile.bio);
      setLocation(profile.location);
      setStatusText(profile.status_text);
    }
  }, [profile]);

  useEffect(() => {
    if (!userId) return;
    fetchMyDevices(userId).then(setDevices).catch(() => setDevices([]));
    fetchMyStorageUsage().then(setUsage).catch(() => setUsage([]));
  }, [userId]);

  async function saveSetting(patch: Partial<AccountSettings>) {
    patchSettingsLocal(patch);
    if (!userId) return;
    try {
      const updated = await updateAccountSettings(userId, patch);
      setSettings(updated);
      setNotice("Saved to your account.");
      setTimeout(() => setNotice(null), 2200);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not save setting.");
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSaving(true);
    try {
      const updated = await updateMyProfile(userId, {
        display_name: displayName.trim(),
        bio: bio.trim(),
        location: location.trim(),
        status_text: statusText.trim(),
      });
      setProfile(updated);
      setNotice("Profile updated.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Profile update failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleInitDeviceKey() {
    if (!userId) return;
    setSaving(true);
    try {
      const storedFpKey = "melosaath_device_fp";
      let fp = localStorage.getItem(storedFpKey);
      if (!fp) {
        fp = crypto.randomUUID();
        localStorage.setItem(storedFpKey, fp);
      }
      const ua = navigator.userAgent;
      const browserHint = ua.includes("Chrome") ? "Chrome" : ua.includes("Firefox") ? "Firefox" : ua.includes("Safari") ? "Safari" : "Browser";
      const device = await registerOrTouchDevice({
        userId,
        fingerprint: fp,
        label: `${browserHint} on ${navigator.platform || "Web"}`,
        platform: navigator.platform || "web",
        browserHint,
      });
      const bundle = await experimentalCrypto.ensureDeviceKeys(device.id);
      await publishDevicePublicKeys({
        deviceId: device.id,
        userId,
        signPublicJwk: bundle.signPublicJwk,
        ecdhPublicJwk: bundle.ecdhPublicJwk,
        safetyFingerprint: bundle.safetyFingerprint,
      });
      setSafetyFingerprint(bundle.safetyFingerprint);
      setDevices(await fetchMyDevices(userId));
      setNotice("Device registered & non-extractable Web Crypto keys generated locally.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Device key setup failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOutAll() {
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    await sb.auth.signOut({ scope: "global" });
    router.push("/login");
  }

  async function handleDeleteAccount() {
    if (deleteConfirm !== "DELETE MY ACCOUNT") return;
    const res = await fetch("/api/account/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: deleteConfirm }),
    });
    const body = (await res.json()) as { error?: string; deleted?: boolean };
    if (!res.ok) {
      setNotice(body.error ?? "Account deletion failed.");
      return;
    }
    router.push("/");
  }

  const totalUsedBytes = usage.reduce((sum, r) => sum + Number(r.total_bytes || 0), 0);
  const quotaPct = Math.min(100, (totalUsedBytes / env.maxUserStorageBytes) * 100);

  return (
    <div className="flex-1 overflow-y-auto atmosphere-bg p-4 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Settings & Customization</h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Every appearance, privacy, and security setting persists directly to your account.
            </p>
          </div>
          {notice && <Badge variant="success">{notice}</Badge>}
        </div>

        {/* Tab Strip */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-[var(--border-subtle)] pb-2">
          {[
            { id: "appearance", label: "Appearance", icon: Palette },
            { id: "profile", label: "Profile", icon: User },
            { id: "privacy", label: "Privacy & E2EE", icon: Shield },
            { id: "devices", label: "Devices", icon: Laptop },
            { id: "storage", label: "Storage & Data", icon: HardDrive },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as SettingsTab)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-[var(--radius-ui)] px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
                tab === id
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* APPEARANCE */}
        {tab === "appearance" && (
          <div className="grid gap-5 md:grid-cols-2">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <h2 className="text-sm font-semibold">Theme & Accent</h2>
              <div className="grid grid-cols-3 gap-2">
                {(["dark", "light", "system"] as ThemeMode[]).map((mode) => (
                  <Button
                    key={mode}
                    size="sm"
                    variant={settings.theme_mode === mode ? "primary" : "secondary"}
                    className="capitalize"
                    onClick={() => void saveSetting({ theme_mode: mode })}
                  >
                    {mode}
                  </Button>
                ))}
              </div>

              <div>
                <p className="mb-2 text-xs text-[var(--text-secondary)]">Accent palettes</p>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => void saveSetting({ accent_color: p.primary, accent_secondary: p.secondary })}
                      className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] hover:border-[var(--border-strong)] cursor-pointer"
                    >
                      <span className="h-3 w-3 rounded-full" style={{ background: `linear-gradient(135deg,${p.primary},${p.secondary})` }} />
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-[var(--text-secondary)]">
                  Primary accent
                  <input
                    type="color"
                    value={settings.accent_color}
                    onChange={(e) => void saveSetting({ accent_color: e.target.value })}
                    className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-transparent"
                  />
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Secondary accent
                  <input
                    type="color"
                    value={settings.accent_secondary}
                    onChange={(e) => void saveSetting({ accent_secondary: e.target.value })}
                    className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-transparent"
                  />
                </label>
              </div>

              <div>
                <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>Glass opacity</span>
                  <span className="font-mono">{Math.round(settings.glass_intensity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={0.95}
                  step={0.05}
                  value={settings.glass_intensity}
                  onChange={(e) => void saveSetting({ glass_intensity: Number(e.target.value) })}
                  className="mt-1.5 w-full accent-[var(--accent)]"
                />
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <h2 className="text-sm font-semibold">Layout, Bubbles & Typography</h2>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-[var(--text-secondary)]">
                  Border radius
                  <select
                    value={settings.border_radius}
                    onChange={(e) => void saveSetting({ border_radius: e.target.value as BorderRadiusPreset })}
                    className="mt-1 h-9 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="sharp">Sharp</option>
                    <option value="balanced">Balanced</option>
                    <option value="soft">Soft</option>
                  </select>
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Bubble shape
                  <select
                    value={settings.bubble_style}
                    onChange={(e) => void saveSetting({ bubble_style: e.target.value as BubbleStyle })}
                    className="mt-1 h-9 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="modern">Modern</option>
                    <option value="minimal">Minimal</option>
                    <option value="pill">Pill</option>
                    <option value="glass">Glass</option>
                  </select>
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Font family
                  <select
                    value={settings.font_family}
                    onChange={(e) => void saveSetting({ font_family: e.target.value as FontFamilyPreset })}
                    className="mt-1 h-9 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="inter">Sans (Default)</option>
                    <option value="space">Rounded</option>
                    <option value="mono">Monospace</option>
                    <option value="system">System</option>
                  </select>
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Font size
                  <select
                    value={settings.font_size}
                    onChange={(e) => void saveSetting({ font_size: e.target.value as FontSizePreset })}
                    className="mt-1 h-9 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="sm">Small</option>
                    <option value="md">Medium</option>
                    <option value="lg">Large</option>
                  </select>
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Density
                  <select
                    value={settings.density}
                    onChange={(e) => void saveSetting({ density: e.target.value as DensityPreset })}
                    className="mt-1 h-9 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="compact">Compact</option>
                    <option value="comfortable">Comfortable</option>
                    <option value="spacious">Spacious</option>
                  </select>
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Visualizer style
                  <select
                    value={settings.visualizer_style}
                    onChange={(e) => void saveSetting({ visualizer_style: e.target.value as VisualizerStyle })}
                    className="mt-1 h-9 w-full rounded-[var(--radius-ui)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="bars">Spectrum Bars</option>
                    <option value="wave">Wave</option>
                    <option value="pulse">Pulse</option>
                    <option value="minimal">Minimal</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2 pt-1 text-xs">
                <label className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Show message timestamps</span>
                  <input
                    type="checkbox"
                    checked={settings.show_timestamps}
                    onChange={(e) => void saveSetting({ show_timestamps: e.target.checked })}
                    className="accent-[var(--accent)]"
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Reduced motion</span>
                  <input
                    type="checkbox"
                    checked={settings.reduced_motion}
                    onChange={(e) => void saveSetting({ reduced_motion: e.target.checked })}
                    className="accent-[var(--accent)]"
                  />
                </label>
              </div>
            </section>
          </div>
        )}

        {/* PROFILE */}
        {tab === "profile" && (
          <form onSubmit={handleSaveProfile} className="max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
            <h2 className="text-sm font-semibold">Edit Profile</h2>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Display name</label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Status text</label>
              <Input value={statusText} onChange={(e) => setStatusText(e.target.value)} placeholder="Listening to late-night vinyl..." maxLength={100} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Bio</label>
              <Textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={400} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Location (privacy-controlled)</label>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} />
            </div>
            <Button type="submit" variant="primary" disabled={saving}>
              <Save className="h-4 w-4" /> Save profile
            </Button>
          </form>
        )}

        {/* PRIVACY & EXPERIMENTAL E2EE */}
        {tab === "privacy" && (
          <div className="grid gap-5 md:grid-cols-2">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h2 className="text-sm font-semibold">Visibility Controls</h2>
              {(
                [
                  ["last_seen_visibility", "Last seen"],
                  ["online_visibility", "Online status"],
                  ["profile_visibility", "Profile discovery"],
                  ["location_visibility", "Location field"],
                  ["allow_message_requests", "Message requests"],
                ] as Array<[keyof AccountSettings, string]>
              ).map(([field, label]) => (
                <label key={field} className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">{label}</span>
                  <select
                    value={String(settings[field])}
                    onChange={(e) => void saveSetting({ [field]: e.target.value as VisibilityLevel })}
                    className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="friends">Friends</option>
                    <option value="nobody">Nobody</option>
                  </select>
                </label>
              ))}
              <label className="flex items-center justify-between text-xs pt-2 border-t border-[var(--border-subtle)]">
                <span className="text-[var(--text-secondary)]">Send read receipts</span>
                <input
                  type="checkbox"
                  checked={settings.read_receipts_enabled}
                  onChange={(e) => void saveSetting({ read_receipts_enabled: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
              </label>
              <label className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Hide sensitive notification previews</span>
                <input
                  type="checkbox"
                  checked={settings.hide_notification_previews}
                  onChange={(e) => void saveSetting({ hide_notification_previews: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
              </label>
              <label className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Share Now Playing on profile</span>
                <input
                  type="checkbox"
                  checked={settings.share_now_playing}
                  onChange={(e) => void saveSetting({ share_now_playing: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
              </label>
            </section>

            <section className="rounded-2xl border border-amber-500/30 bg-[var(--bg-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Experimental E2EE Keys</h2>
                <Badge variant="warning">Experimental</Badge>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Generates a non-extractable <strong>ECDH P-256 + ECDSA P-256</strong> key pair strictly inside this browser&apos;s IndexedDB. Only public keys are published. Note: Double Ratchet forward secrecy & MLS group ratcheting are <strong>not yet implemented</strong>.
              </p>
              <Button variant="secondary" size="sm" onClick={() => void handleInitDeviceKey()} disabled={saving}>
                <KeyRound className="h-3.5 w-3.5" />
                Register device & generate local keys
              </Button>
              {safetyFingerprint && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Safety fingerprint</div>
                  <div className="mt-1 font-mono text-xs font-semibold text-[var(--accent)]">{safetyFingerprint}</div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* DEVICES */}
        {tab === "devices" && (
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Registered Devices ({devices.length})</h2>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => void handleInitDeviceKey()}>
                  Register this device
                </Button>
                <Button size="sm" variant="danger" onClick={() => void handleSignOutAll()}>
                  <LogOut className="h-3.5 w-3.5" /> Sign out all devices
                </Button>
              </div>
            </div>
            {devices.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No devices registered yet. Click &ldquo;Register this device&rdquo; above.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {devices.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-3 text-xs">
                    <div>
                      <div className="font-semibold flex items-center gap-2">
                        {d.device_label}
                        {d.is_revoked && <Badge variant="danger">Revoked</Badge>}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {d.platform} · Last active {new Date(d.last_active_at).toLocaleString()}
                      </div>
                    </div>
                    {!d.is_revoked && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void revokeDevice(d.id).then(() => {
                            if (userId) return fetchMyDevices(userId).then(setDevices);
                          })
                        }
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* STORAGE & DATA */}
        {tab === "storage" && (
          <div className="space-y-5">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <Database className="h-4 w-4 text-[var(--accent)]" /> Storage Usage & Free-Tier Quota
                </h2>
                <span className="font-mono text-xs text-[var(--text-secondary)]">
                  {formatBytes(totalUsedBytes)} / {formatBytes(env.maxUserStorageBytes)}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                <div className="h-full accent-gradient transition-all" style={{ width: `${quotaPct}%` }} />
              </div>
              {usage.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-3 text-xs">
                  {usage.map((row) => (
                    <div key={row.bucket} className="rounded-xl bg-[var(--bg-elevated)]/60 p-3">
                      <div className="font-medium capitalize">{row.bucket}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {row.file_count} files · {formatBytes(Number(row.total_bytes))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-2">
                <a href="/api/account/export" download>
                  <Button size="sm" variant="outline">
                    <Download className="h-3.5 w-3.5" /> Export my data (JSON)
                  </Button>
                </a>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void clearOfflineCache().then(() => setNotice("Local IndexedDB drafts & queue cleared."))}
                >
                  Clear local offline cache
                </Button>
              </div>
            </section>

            <section className="rounded-2xl border border-red-500/30 bg-[var(--bg-surface)] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-red-400">Delete Account</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Permanently deletes your profile, uploads, and session via the server-side admin endpoint. Type <code className="rounded bg-black/30 px-1">DELETE MY ACCOUNT</code> to confirm.
              </p>
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder="DELETE MY ACCOUNT"
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  className="max-w-xs"
                />
                <Button
                  variant="danger"
                  disabled={deleteConfirm !== "DELETE MY ACCOUNT"}
                  onClick={() => void handleDeleteAccount()}
                >
                  <Trash2 className="h-4 w-4" /> Delete permanently
                </Button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
