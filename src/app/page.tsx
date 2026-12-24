import Link from "next/link";
import { ArrowRight, Disc3, Lock, MessageSquare, Users } from "lucide-react";
import { KhidkiLogo } from "@/components/brand/logo";
import { ConfigBanner } from "@/components/config-banner";

const FEATURES = [
  {
    icon: MessageSquare,
    title: "Messages",
    desc: "Direct chats, groups, replies, reactions, polls, and voice notes.",
  },
  {
    icon: Disc3,
    title: "Listening Rooms",
    desc: "Synced playback with shared queues, reactions, and live chat.",
  },
  {
    icon: Users,
    title: "Circles",
    desc: "Friends, communities, channels, and 24-hour stories.",
  },
  {
    icon: Lock,
    title: "Privacy",
    desc: "Row-level access control, private storage, and local device keys.",
  },
];

export default function WelcomePage() {
  return (
    <div className="flex min-h-dvh flex-col atmosphere-bg bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <ConfigBanner />

      <header className="safe-top sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <Link href="/" className="shrink-0 hover:opacity-90 transition-opacity">
            <KhidkiLogo />
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/login"
              className="rounded-[var(--radius-ui)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="accent-gradient inline-flex items-center gap-1.5 rounded-[var(--radius-ui)] px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-110 transition-all"
            >
              Start
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-20">
        <section className="max-w-2xl">
          <h1 className="text-[clamp(2rem,6vw,3.75rem)] font-semibold leading-[1.06] tracking-tight text-[var(--text-primary)]">
            Chats and shared listening.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            Private messages, synced music rooms, and small communities in one quiet window.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/register"
              className="accent-gradient inline-flex h-10 items-center gap-2 rounded-[var(--radius-ui)] px-5 text-sm font-semibold text-white hover:brightness-110 transition-all"
            >
              Create account
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-[var(--radius-ui)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              Sign in
            </Link>
          </div>
        </section>

        <section className="mt-14 grid grid-cols-1 gap-3 sm:mt-20 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="min-w-0 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-4"
            >
              <Icon className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">{title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{desc}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="safe-bottom border-t border-[var(--border-subtle)] py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 text-[11px] text-[var(--text-muted)] sm:px-6">
          <span className="font-medium tracking-[0.1em]">KHIDKI</span>
          <span>Messaging · Rooms · Communities</span>
        </div>
      </footer>
    </div>
  );
}
