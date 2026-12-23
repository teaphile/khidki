import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { isSafeHttpUrl } from "@/lib/utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { buildMessageAad, computeSafetyFingerprint } from "@/adapters/crypto/web-crypto-adapter";

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) results.push(full);
  }
  return results;
}

describe("Security verification checks", () => {
  it("never exposes SUPABASE_SECRET_KEY or SERVICE_ROLE_KEY via NEXT_PUBLIC_", () => {
    const files = walkFiles(path.resolve(process.cwd(), "src")).filter(
      (f) => !f.includes(`${path.sep}tests${path.sep}`)
    );
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toMatch(/NEXT_PUBLIC_SUPABASE_SECRET_KEY/);
      expect(content).not.toMatch(/NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
      expect(content).not.toMatch(/dangerouslySetInnerHTML/);
    }
  });

  it("enables Row Level Security on every created public table in migrations", () => {
    const schemaSql = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/migrations/20261223000001_core_schema.sql"),
      "utf8"
    );
    const rlsSql = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/migrations/20261223000002_rls_and_security.sql"),
      "utf8"
    );

    const createdTables = [...schemaSql.matchAll(/create table if not exists public\.([a-z0-9_]+)/gi)].map(
      (m) => m[1]
    );
    expect(createdTables.length).toBeGreaterThan(25);

    for (const tbl of createdTables) {
      expect(rlsSql).toContain(`alter table public.${tbl} enable row level security;`);
    }
  });

  it("blocks dangerous URL protocols", () => {
    expect(isSafeHttpUrl("https://melosaath.app/song.mp3")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:3000")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeHttpUrl("file:///etc/passwd")).toBe(false);
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(false);
  });

  it("computes symmetric safety fingerprints and rejects tampered AES-GCM AAD", async () => {
    const jwkA: JsonWebKey = { kty: "EC", crv: "P-256", x: "aaa", y: "bbb" };
    const jwkB: JsonWebKey = { kty: "EC", crv: "P-256", x: "ccc", y: "ddd" };
    const fp1 = await computeSafetyFingerprint(jwkA, jwkB);
    const fp2 = await computeSafetyFingerprint(jwkB, jwkA);
    expect(fp1).toBe(fp2);

    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const aadGood = buildMessageAad("conv-1", "user-1", "msg-1");
    const aadTampered = buildMessageAad("conv-2", "user-1", "msg-1");

    const cipher = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: aadGood },
      key,
      new TextEncoder().encode("secret lyric")
    );
    const okPlain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: aadGood },
      key,
      cipher
    );
    expect(new TextDecoder().decode(okPlain)).toBe("secret lyric");

    await expect(
      crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: aadTampered }, key, cipher)
    ).rejects.toThrow();
  });
});
