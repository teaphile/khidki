"use client";

import { AlertTriangle } from "lucide-react";
import { getPublicEnv } from "@/lib/env";

export function ConfigBanner() {
  const env = getPublicEnv();
  if (env.isSupabaseConfigured) return null;

  return (
    <div className="flex items-start gap-2.5 border-b border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] leading-snug text-amber-200 sm:px-4">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
      <p className="min-w-0 break-words">
        Missing Supabase keys. Add{" "}
        <code className="rounded bg-black/30 px-1 py-0.5">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="rounded bg-black/30 px-1 py-0.5">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>{" "}
        to connect auth and storage.
      </p>
    </div>
  );
}
