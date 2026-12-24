"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, UserPlus } from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import { registerSchema } from "@/core/validation";
import { KhidkiLogo } from "@/components/brand/logo";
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
      setError(parsed.error.issues[0]?.message ?? "Check your details.");
      return;
    }

    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setError("Supabase is not configured.");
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
    <div className="flex min-h-dvh flex-col atmosphere-bg bg-[var(--bg-canvas)]">
      <ConfigBanner />
      <div className="safe-bottom flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/92 p-6 shadow-[var(--shadow-soft)] backdrop-blur-md sm:p-7">
          <Link href="/" className="mb-6 inline-block">
            <KhidkiLogo />
          </Link>

          {verifiedNotice ? (
            <div className="py-3 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h1 className="text-base font-semibold text-[var(--text-primary)]">Check your email</h1>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Open the verification link, then sign in.
              </p>
              <Link href="/login" className="mt-5 inline-block">
                <Button variant="primary">Sign in</Button>
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                Create account
              </h1>

              <form onSubmit={handleSubmit} className="mt-5 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="reg-display">
                    Name
                  </label>
                  <Input
                    id="reg-display"
                    placeholder="Your name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="reg-username">
                    Username
                  </label>
                  <Input
                    id="reg-username"
                    placeholder="lowercase_handle"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="reg-email">
                    Email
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
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="reg-password">
                    Password
                  </label>
                  <Input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="8+ characters"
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
                  Register
                </Button>
              </form>

              <p className="mt-5 text-center text-xs text-[var(--text-secondary)]">
                Have an account?{" "}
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
