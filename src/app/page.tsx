import Link from "next/link";
import {
  ArrowRight,
  Disc3,
  Lock,
  MessageSquare,
  Radio,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
} from "lucide-react";
import { MeloSaathLogo } from "@/components/brand/logo";
import { ConfigBanner } from "@/components/config-banner";

const CAPABILITIES = [
  {
    icon: MessageSquare,
    title: "Real-Time Messaging Engine",
    desc: "1:1 chats, groups, announcement channels, replies, reactions, edits, voice notes, polls, drafts, and IndexedDB offline queues backed by cursor-paginated PostgreSQL.",
  },
  {
    icon: Disc3,
    title: "SAATHWAVE Music Rooms",
    desc: "State-based synchronized playback with clock-offset estimation, drift correction, Collaborative DJ queues, Song Moments, Shared Pulse, and Listening Memories.",
  },
  {
    icon: ShieldCheck,
    title: "Private by Architecture",
    desc: "Row Level Security on every table, private Storage buckets with signed URLs, private Realtime channels, device registries, and experimental Web Crypto E2EE.",
  },
  {
    icon: Users,
    title: "Social & Communities",
    desc: "Friends, ephemeral 24h stories with close-friends audiences, customizable profiles, topic channels, and privacy-conscious discovery.",
  },
  {
    icon: Sparkles,
    title: "Deep Personalization",
    desc: "Dark/light/system themes, custom accent palettes, glass intensity, bubble geometry, typography, density, panel sizing, and visualizer modes saved to your account.",
  },
  {
    icon: Server,
    title: "Free-Tier Ready, VPS Portable",
    desc: "Runs on Supabase Free and Vercel Hobby today behind clean service adapters — ready to move to Docker, PostgreSQL, MinIO, and custom WebSockets anytime.",
  },
];

export default function WelcomePage() {
  return (
    <div className="min-h-screen atmosphere-bg bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <ConfigBanner />

      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="hover:opacity-90 transition-opacity">
            <MeloSaathLogo />
          </Link>
          <nav className="hidden items-center gap-6 text-xs font-medium text-[var(--text-secondary)] md:flex">
            <a href="#features" className="hover:text-[var(--text-primary)] transition-colors">Platform</a>
            <a href="#saathwave" className="hover:text-[var(--text-primary)] transition-colors">SAATHWAVE</a>
            <a href="#security" className="hover:text-[var(--text-primary)] transition-colors">Security</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-[var(--radius-ui)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="accent-gradient inline-flex items-center gap-1.5 rounded-[var(--radius-ui)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 transition-all"
            >
              Get started
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-16 sm:px-6 sm:pt-24">
        {/* Hero */}
        <section className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
              <Radio className="h-3.5 w-3.5 text-[var(--accent)]" />
              Independent social messaging & synchronized listening
            </div>
            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-6xl sm:leading-[1.06]">
              Conversations that{" "}
              <span className="accent-gradient-text">sound better</span> together.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
              MeloSaath brings private real-time chats, communities, ephemeral stories, and{" "}
              <strong className="font-medium text-[var(--text-primary)]">SAATHWAVE</strong>{" "}
              synchronized listening rooms into one calm, atmospheric, self-hostable platform.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="accent-gradient inline-flex h-11 items-center gap-2 rounded-[var(--radius-ui)] px-6 text-sm font-semibold text-white shadow-lg hover:brightness-110 transition-all"
              >
                Create your account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-ui)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
              >
                Open workspace
              </Link>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-5 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-emerald-400" />
                RLS + Private Storage
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                Authorized & Local Audio Sync
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
                Adapter-Based Architecture
              </span>
            </div>
          </div>

          {/* Interactive architectural preview card (product UI showcase — not fake user data) */}
          <div className="lg:col-span-5">
            <div className="surface-glass rounded-2xl border border-[var(--border-strong)] p-4 shadow-[var(--shadow-soft)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg accent-gradient text-white">
                    <Disc3 className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">SAATHWAVE Room Engine</div>
                    <div className="text-[11px] text-[var(--text-muted)]">State-based sync · NTP clock offset</div>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                  Zero 1Hz polling
                </span>
              </div>

              <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
                <div className="flex items-end justify-center gap-1.5 h-16">
                  {[38, 65, 92, 54, 80, 100, 72, 48, 86, 60, 42, 75, 58, 34].map((h, i) => (
                    <div
                      key={i}
                      className="w-2 rounded-full accent-gradient animate-eq-bar"
                      style={{
                        height: `${h}%`,
                        animationDelay: `${i * 0.09}s`,
                      }}
                    />
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Drift tolerance</span>
                  <span className="font-mono text-[var(--text-primary)]">&lt; 350 ms ignored</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Supported sources</span>
                  <span className="font-mono text-[var(--text-primary)]">Upload · HTTPS · Local SHA-256</span>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {["Shared Pulse", "Song Moments", "Collab DJ"].map((item) => (
                  <div
                    key={item}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-2 py-2.5 text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section id="features" className="mt-24">
          <div className="mb-10 max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              Platform Architecture
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Engineered as a real system, not a mock dashboard.
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-5 transition-colors hover:border-[var(--border-strong)]"
              >
                <div className="mb-3.5 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Security Honesty Block */}
        <section
          id="security"
          className="mt-20 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-8"
        >
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
                Security Transparency
              </p>
              <h2 className="mt-2 text-xl font-semibold sm:text-2xl">
                Strict database isolation & honest cryptography labels.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Every table enforces PostgreSQL Row Level Security. All storage buckets are private
                with short-lived signed URLs. Optional client-side E2EE uses standard Web Crypto API
                primitives (ECDH P-256, HKDF-SHA256, AES-256-GCM) with non-extractable device keys
                stored in IndexedDB — and is explicitly labeled <em>experimental</em> until full
                Double Ratchet / MLS forward secrecy is integrated.
              </p>
            </div>
            <div id="saathwave" className="flex flex-col gap-2.5 lg:col-span-4 lg:items-end">
              <Link
                href="/register"
                className="accent-gradient inline-flex h-10 items-center gap-2 rounded-[var(--radius-ui)] px-5 text-xs font-semibold text-white hover:brightness-110 transition-all"
              >
                Launch MeloSaath
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <span className="text-[11px] text-[var(--text-muted)]">
                Zero paid APIs · No DRM circumvention · No mock auth
              </span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
