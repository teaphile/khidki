"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, Mail } from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import { emailSchema } from "@/core/validation";
import { MeloSaathLogo } from "@/components/brand/logo";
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
      setError("Enter a valid email address.");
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
      // Always display generic success message (prevents account enumeration)
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen atmosphere-bg bg-[var(--bg-canvas)] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 p-7 shadow-[var(--shadow-soft)]">
        <MeloSaathLogo className="mb-6" />
        {sent ? (
          <div className="text-center py-3">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
            <h1 className="mt-3 text-lg font-semibold">Reset email requested</h1>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              If an account matches that email, a password reset link is on its way.
            </p>
            <Link href="/login" className="mt-5 inline-block">
              <Button variant="primary">Back to sign in</Button>
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold">Reset password</h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Enter your account email to receive a secure reset link.
            </p>
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
                Send reset link
              </Button>
            </form>
            <Link
              href="/login"
              className="mt-5 inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
