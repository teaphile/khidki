import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";

let browserClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  const env = getPublicEnv();
  if (!env.isSupabaseConfigured) return null;

  if (!browserClient) {
    browserClient = createBrowserClient(env.supabaseUrl, env.supabasePublishableKey);
  }
  return browserClient;
}
