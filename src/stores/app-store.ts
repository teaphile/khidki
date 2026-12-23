import { create } from "zustand";
import type { AccountSettings, Profile } from "@/core/types";

export const DEFAULT_SETTINGS: AccountSettings = {
  user_id: "",
  theme_mode: "dark",
  accent_color: "#f97352",
  accent_secondary: "#8b5cf6",
  gradient_theme: "sunset-vinyl",
  glass_intensity: 0.72,
  border_radius: "balanced",
  bubble_style: "modern",
  font_family: "inter",
  font_size: "md",
  density: "comfortable",
  reduced_motion: false,
  animation_intensity: "subtle",
  default_chat_wallpaper: "none",
  show_timestamps: true,
  nav_order: ["home", "messages", "friends", "communities", "discover", "stories", "rooms", "saved", "settings"],
  panel_layout: { sidebarWidth: 320, inspectorOpen: false, miniPlayerCompact: false },
  visualizer_style: "bars",
  share_now_playing: false,
  auto_join_audio_quality: "balanced",
  last_seen_visibility: "friends",
  online_visibility: "friends",
  profile_visibility: "everyone",
  location_visibility: "friends",
  read_receipts_enabled: true,
  allow_message_requests: "everyone",
  hide_notification_previews: true,
};

interface AppState {
  userId: string | null;
  email: string | null;
  profile: Profile | null;
  settings: AccountSettings;
  adminRole: string | null;
  authReady: boolean;
  isOnline: boolean;
  unreadNotifications: number;
  inspectorOpen: boolean;
  sidebarWidth: number;
  setSession: (userId: string | null, email: string | null) => void;
  setProfile: (profile: Profile | null) => void;
  setSettings: (settings: AccountSettings) => void;
  patchSettingsLocal: (patch: Partial<AccountSettings>) => void;
  setAdminRole: (role: string | null) => void;
  setAuthReady: (ready: boolean) => void;
  setIsOnline: (online: boolean) => void;
  setUnreadNotifications: (count: number) => void;
  setInspectorOpen: (open: boolean) => void;
  setSidebarWidth: (width: number) => void;
  reset: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  userId: null,
  email: null,
  profile: null,
  settings: DEFAULT_SETTINGS,
  adminRole: null,
  authReady: false,
  isOnline: true,
  unreadNotifications: 0,
  inspectorOpen: false,
  sidebarWidth: 320,
  setSession: (userId, email) => set({ userId, email }),
  setProfile: (profile) => set({ profile }),
  setSettings: (settings) =>
    set({
      settings,
      sidebarWidth: settings.panel_layout?.sidebarWidth ?? 320,
      inspectorOpen: settings.panel_layout?.inspectorOpen ?? false,
    }),
  patchSettingsLocal: (patch) =>
    set((state) => ({
      settings: { ...state.settings, ...patch },
    })),
  setAdminRole: (adminRole) => set({ adminRole }),
  setAuthReady: (authReady) => set({ authReady }),
  setIsOnline: (isOnline) => set({ isOnline }),
  setUnreadNotifications: (unreadNotifications) => set({ unreadNotifications }),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
  setSidebarWidth: (sidebarWidth) => set({ sidebarWidth: Math.min(440, Math.max(250, sidebarWidth)) }),
  reset: () =>
    set({
      userId: null,
      email: null,
      profile: null,
      settings: DEFAULT_SETTINGS,
      adminRole: null,
      unreadNotifications: 0,
      inspectorOpen: false,
    }),
}));
