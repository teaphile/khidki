import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getPublicEnv, getServerSecrets } from "@/lib/env";

export async function getSupabaseServerClient(): Promise<SupabaseClient | null> {
  const env = getPublicEnv();
  if (!env.isSupabaseConfigured) return null;

  const cookieStore = await cookies();

  return createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component where mutating cookies is disallowed; handled by middleware/proxy.
        }
      },
    },
  });
}

/**
 * Privileged server-only client using SUPABASE_SECRET_KEY.
 * Strictly for admin operations, usage telemetry, and account deletion routes.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  const env = getPublicEnv();
  const secrets = getServerSecrets();
  if (!env.isSupabaseConfigured || !secrets.isAdminClientConfigured) return null;

  return createClient(env.supabaseUrl, secrets.supabaseSecretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
