"use client";

import { AlertTriangle } from "lucide-react";
import { getPublicEnv } from "@/lib/env";

export function ConfigBanner() {
  const env = getPublicEnv();
  if (env.isSupabaseConfigured) return null;

  return (
    <div className="flex items-start gap-3 border-b border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
      <div>
        <span className="font-semibold text-amber-100">Supabase connection not configured yet.</span>{" "}
        Set <code className="rounded bg-black/30 px-1 py-0.5">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="rounded bg-black/30 px-1 py-0.5">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>{" "}
        in <code className="rounded bg-black/30 px-1 py-0.5">.env.local</code> (or Vercel env vars) to enable real authentication, PostgreSQL persistence, Realtime sync, and private Storage.
      </div>
    </div>
  );
}
