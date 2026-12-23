"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import { getPublicEnv } from "@/lib/env";
import { loginSchema } from "@/core/validation";
import { MeloSaathLogo } from "@/components/brand/logo";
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
      setError(parsed.error.issues[0]?.message ?? "Check your email and password.");
      return;
    }

    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setError("Supabase is not configured yet. Set the required environment variables first.");
      return;
    }

    setLoading(true);
    try {
      const { error: signInErr } = await sb.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (signInErr) {
        // Account-enumeration safe error message
        setError("Invalid email or password. Please try again.");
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
    <div className="min-h-screen atmosphere-bg bg-[var(--bg-canvas)] flex flex-col">
      <ConfigBanner />
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 p-7 shadow-[var(--shadow-soft)] backdrop-blur-md">
          <Link href="/" className="inline-block mb-6">
            <MeloSaathLogo />
          </Link>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Welcome back
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Sign in to continue your conversations and SAATHWAVE sessions.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]" htmlFor="login-email">
                Email address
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
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--text-secondary)]" htmlFor="login-password">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  Forgot password?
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
            <div className="mt-5 space-y-2 border-t border-[var(--border-subtle)] pt-4">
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

          <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
            New to MeloSaath?{" "}
            <Link href="/register" className="font-medium text-[var(--accent)] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
