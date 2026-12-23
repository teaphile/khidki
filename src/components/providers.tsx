"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import {
  checkIsPlatformAdmin,
  fetchAccountSettings,
  fetchMyProfile,
  fetchNotifications,
} from "@/adapters/supabase/repository";
import { useAppStore } from "@/stores/app-store";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const settings = useAppStore((s) => s.settings);
  const setSession = useAppStore((s) => s.setSession);
  const setProfile = useAppStore((s) => s.setProfile);
  const setSettings = useAppStore((s) => s.setSettings);
  const setAdminRole = useAppStore((s) => s.setAdminRole);
  const setAuthReady = useAppStore((s) => s.setAuthReady);
  const setIsOnline = useAppStore((s) => s.setIsOnline);
  const setUnreadNotifications = useAppStore((s) => s.setUnreadNotifications);
  const reset = useAppStore((s) => s.reset);

  // Apply theme & deep customization tokens to <html>
  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const resolvedTheme =
      settings.theme_mode === "system" ? (prefersDark ? "dark" : "light") : settings.theme_mode;
    root.setAttribute("data-theme", resolvedTheme);
    root.setAttribute("data-radius", settings.border_radius);
    root.setAttribute("data-bubble", settings.bubble_style);
    root.setAttribute("data-density", settings.density);
    root.setAttribute("data-font-family", settings.font_family);
    root.setAttribute("data-font-size", settings.font_size);
    root.setAttribute("data-reduced-motion", String(settings.reduced_motion));
    root.style.setProperty("--accent", settings.accent_color);
    root.style.setProperty("--accent-secondary", settings.accent_secondary);
    root.style.setProperty("--glass-opacity", String(settings.glass_intensity));
  }, [settings]);

  // Monitor network connectivity
  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [setIsOnline]);

  // Register lightweight PWA service worker
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  // Hydrate Supabase Auth session & user context
  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setAuthReady(true);
      return;
    }

    let cancelled = false;

    async function hydrateUser(userId: string, email: string | null) {
      setSession(userId, email);
      try {
        const [profile, acctSettings, role, notifs] = await Promise.all([
          fetchMyProfile(userId),
          fetchAccountSettings(userId),
          checkIsPlatformAdmin(userId),
          fetchNotifications(userId),
        ]);
        if (cancelled) return;
        if (profile) setProfile(profile);
        if (acctSettings) setSettings(acctSettings);
        setAdminRole(role);
        setUnreadNotifications(notifs.filter((n) => !n.is_read).length);
      } catch {
        // Keep app responsive if transient network error occurs
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    }

    sb.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      if (data.user) {
        void hydrateUser(data.user.id, data.user.email ?? null);
      } else {
        reset();
        setAuthReady(true);
      }
    });

    const { data: listener } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session?.user) {
        reset();
        setAuthReady(true);
        return;
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        void hydrateUser(session.user.id, session.user.email ?? null);
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [reset, setAdminRole, setAuthReady, setProfile, setSession, setSettings, setUnreadNotifications]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
