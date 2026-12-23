"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, Mail } from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import { emailSchema } from "@/core/validation";
import { KhidkiLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError("Enter a valid email.");
      return;
    }

    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setError("Supabase is not configured.");
      return;
    }

    setLoading(true);
    try {
      await sb.auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${window.location.origin}/settings`,
      });
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="safe-bottom flex min-h-dvh items-center justify-center atmosphere-bg bg-[var(--bg-canvas)] p-4">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/92 p-6 shadow-[var(--shadow-soft)] sm:p-7">
        <KhidkiLogo className="mb-6" />
        {sent ? (
          <div className="py-3 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-400" />
            <h1 className="mt-3 text-base font-semibold">Reset link sent</h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Check your inbox if the account exists.
            </p>
            <Link href="/login" className="mt-5 inline-block">
              <Button variant="primary">Sign in</Button>
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-lg font-semibold">Reset password</h1>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <Input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {error && <p className="text-xs text-red-400">{error}</p>}
              <Button type="submit" variant="primary" className="w-full" disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                Send link
              </Button>
            </form>
            <Link
              href="/login"
              className="mt-5 inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
