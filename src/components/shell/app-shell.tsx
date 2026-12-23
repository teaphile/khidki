"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Bookmark,
  Compass,
  Disc3,
  Home,
  LogOut,
  MessageSquare,
  Radio,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
  WifiOff,
} from "lucide-react";
import { useAppStore } from "@/stores/app-store";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import { getPublicEnv } from "@/lib/env";
import { cn } from "@/lib/utils";
import { KhidkiLogo } from "@/components/brand/logo";
import { ConfigBanner } from "@/components/config-banner";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { MiniPlayer } from "./mini-player";

const NAV_ITEMS = [
  { id: "home", href: "/home", label: "Home", icon: Home },
  { id: "messages", href: "/messages", label: "Messages", icon: MessageSquare },
  { id: "rooms", href: "/rooms", label: "Rooms", icon: Disc3 },
  { id: "friends", href: "/friends", label: "Friends", icon: Users },
  { id: "communities", href: "/communities", label: "Communities", icon: Radio },
  { id: "discover", href: "/discover", label: "Discover", icon: Compass },
  { id: "stories", href: "/stories", label: "Stories", icon: Sparkles },
  { id: "saved", href: "/saved", label: "Saved", icon: Bookmark },
  { id: "notifications", href: "/notifications", label: "Alerts", icon: Bell },
  { id: "settings", href: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_NAV = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/messages", label: "Chats", icon: MessageSquare },
  { href: "/rooms", label: "Rooms", icon: Disc3 },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/settings", label: "More", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const env = getPublicEnv();
  const userId = useAppStore((s) => s.userId);
  const profile = useAppStore((s) => s.profile);
  const adminRole = useAppStore((s) => s.adminRole);
  const authReady = useAppStore((s) => s.authReady);
  const isOnline = useAppStore((s) => s.isOnline);
  const unreadNotifications = useAppStore((s) => s.unreadNotifications);
  const navOrder = useAppStore((s) => s.settings.nav_order);

  const orderedNav = [
    ...navOrder
      .map((id) => NAV_ITEMS.find((n) => n.id === id))
      .filter((n): n is (typeof NAV_ITEMS)[number] => Boolean(n)),
    ...NAV_ITEMS.filter((n) => !navOrder.includes(n.id)),
  ];

  async function handleSignOut() {
    const sb = getSupabaseBrowserClient();
    if (sb) {
      await sb.auth.signOut();
    }
    router.push("/login");
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <ConfigBanner />

      {!isOnline && (
        <div className="flex items-center justify-center gap-2 border-b border-amber-500/25 bg-amber-500/15 px-3 py-1.5 text-[11px] font-medium text-amber-200">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Offline. Outbound messages are queued locally.</span>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop / tablet rail */}
        <aside className="hidden w-16 shrink-0 flex-col items-center border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] py-3 md:flex lg:w-52 lg:items-stretch lg:px-3 xl:w-56">
          <Link href="/home" className="mb-4 flex items-center justify-center px-1 lg:justify-start">
            <KhidkiLogo compact className="lg:hidden" />
            <KhidkiLogo className="hidden lg:inline-flex" />
          </Link>

          <nav className="flex flex-1 flex-col gap-1 overflow-y-auto" aria-label="Primary navigation">
            {orderedNav.map(({ id, href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={id}
                  href={href}
                  title={label}
                  className={cn(
                    "group relative flex h-9 items-center justify-center gap-3 rounded-[var(--radius-ui)] px-2.5 text-xs font-medium transition-colors lg:justify-start",
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="hidden truncate lg:inline">{label}</span>
                  {id === "notifications" && unreadNotifications > 0 && (
                    <span className="absolute right-1.5 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white lg:static lg:ml-auto">
                      {unreadNotifications > 9 ? "9+" : unreadNotifications}
                    </span>
                  )}
                </Link>
              );
            })}

            {adminRole && (
              <Link
                href="/admin"
                title="Admin"
                className={cn(
                  "flex h-9 items-center justify-center gap-3 rounded-[var(--radius-ui)] px-2.5 text-xs font-medium transition-colors lg:justify-start",
                  pathname.startsWith("/admin")
                    ? "bg-red-500/15 text-red-400"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-red-300"
                )}
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span className="hidden truncate lg:inline">Admin</span>
              </Link>
            )}
          </nav>

          <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
            {profile ? (
              <div className="flex items-center justify-center gap-2 lg:justify-between">
                <Link href="/settings" className="flex min-w-0 items-center gap-2.5 hover:opacity-90">
                  <Avatar name={profile.display_name} seed={profile.id} size="sm" online={isOnline} />
                  <div className="hidden min-w-0 lg:block">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {profile.display_name}
                    </div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">
                      @{profile.username}
                    </div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Sign out"
                  aria-label="Sign out"
                  className="hidden shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:inline-flex cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Link href="/login" className="hidden lg:block">
                <Button variant="primary" size="sm" className="w-full">
                  Sign in
                </Button>
              </Link>
            )}
          </div>
        </aside>

        {/* Main workspace */}
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {authReady && !userId && env.isSupabaseConfigured ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <KhidkiLogo className="mb-4" />
              <h2 className="text-base font-semibold">Sign in to continue</h2>
              <p className="mt-1 max-w-xs text-xs text-[var(--text-secondary)]">
                Your chats and rooms require an account.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <Link href="/login">
                  <Button variant="primary">Sign in</Button>
                </Link>
                <Link href="/register">
                  <Button variant="outline">Create account</Button>
                </Link>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      <MiniPlayer />

      {/* Mobile bottom nav */}
      <nav
        className="short-compact-bar safe-bottom flex h-14 shrink-0 items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 md:hidden"
        aria-label="Mobile navigation"
      >
        {MOBILE_NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] font-medium transition-colors",
                active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
              )}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="max-w-full truncate">{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
