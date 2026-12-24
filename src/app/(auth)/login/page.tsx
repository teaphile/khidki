"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import { getPublicEnv } from "@/lib/env";
import { loginSchema } from "@/core/validation";
import { KhidkiLogo } from "@/components/brand/logo";
import { ConfigBanner } from "@/components/config-banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();
  const env = getPublicEnv();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check email and password.");
      return;
    }

    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setError("Supabase is not configured.");
      return;
    }

    setLoading(true);
    try {
      const { error: signInErr } = await sb.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (signInErr) {
        setError("Invalid email or password.");
        return;
      }
      router.push("/home");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleOAuth(provider: "github" | "google" | "discord") {
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    await sb.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/home` },
    });
  }

  return (
    <div className="flex min-h-dvh flex-col atmosphere-bg bg-[var(--bg-canvas)]">
      <ConfigBanner />
      <div className="safe-bottom flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/92 p-6 shadow-[var(--shadow-soft)] backdrop-blur-md sm:p-7">
          <Link href="/" className="mb-6 inline-block">
            <KhidkiLogo />
          </Link>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            Sign in
          </h1>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="login-email">
                Email
              </label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]" htmlFor="login-password">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  Forgot?
                </Link>
              </div>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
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
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Sign in
            </Button>
          </form>

          {env.oauthProviders.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-4">
              {env.oauthProviders.map((provider) => (
                <Button
                  key={provider}
                  variant="outline"
                  className="w-full capitalize"
                  onClick={() => handleOAuth(provider as "github" | "google" | "discord")}
                >
                  Continue with {provider}
                </Button>
              ))}
            </div>
          )}

          <p className="mt-5 text-center text-xs text-[var(--text-secondary)]">
            No account?{" "}
            <Link href="/register" className="font-medium text-[var(--accent)] hover:underline">
              Register
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
