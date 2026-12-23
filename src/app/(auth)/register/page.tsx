"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, UserPlus } from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import { registerSchema } from "@/core/validation";
import { MeloSaathLogo } from "@/components/brand/logo";
import { ConfigBanner } from "@/components/config-banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function RegisterPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verifiedNotice, setVerifiedNotice] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = registerSchema.safeParse({
      email,
      password,
      username: username.toLowerCase(),
      displayName,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please review your registration details.");
      return;
    }

    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setError("Supabase is not configured yet. Set environment variables before registering.");
      return;
    }

    setLoading(true);
    try {
      const { data, error: signUpErr } = await sb.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
          data: {
            username: parsed.data.username,
            display_name: parsed.data.displayName,
          },
        },
      });

      if (signUpErr) {
        setError(signUpErr.message);
        return;
      }

      if (data.session) {
        router.push("/onboarding");
        router.refresh();
      } else {
        setVerifiedNotice(true);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen atmosphere-bg bg-[var(--bg-canvas)] flex flex-col">
      <ConfigBanner />
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 p-7 shadow-[var(--shadow-soft)] backdrop-blur-md">
          <Link href="/" className="inline-block mb-6">
            <MeloSaathLogo />
          </Link>

          {verifiedNotice ? (
            <div className="py-4 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-semibold text-[var(--text-primary)]">Check your inbox</h1>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                If this email can be registered, we sent a verification link. Confirm your email, then sign in to finish setting up your profile.
              </p>
              <Link href="/login" className="mt-6 inline-block">
                <Button variant="primary">Go to sign in</Button>
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                Create your account
              </h1>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Secured through Supabase Auth — passwords are never stored by app code.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="reg-display">
                    Display name
                  </label>
                  <Input
                    id="reg-display"
                    placeholder="Aarav Sharma"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="reg-username">
                    Username
                  </label>
                  <Input
                    id="reg-username"
                    placeholder="aarav_beats"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                    required
                  />
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">3–24 chars: lowercase letters, numbers, underscores.</p>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="reg-email">
                    Email address
                  </label>
                  <Input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="reg-password">
                    Password
                  </label>
                  <Input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Minimum 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                {error && (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {error}
                  </div>
                )}

                <Button type="submit" variant="primary" size="lg" className="w-full" disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  Create account
                </Button>
              </form>

              <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
                Already have an account?{" "}
                <Link href="/login" className="font-medium text-[var(--accent)] hover:underline">
                  Sign in
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
