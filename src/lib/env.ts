export interface PublicEnvConfig {
  appName: string;
  appUrl: string;
  supabaseUrl: string;
  supabasePublishableKey: string;
  isSupabaseConfigured: boolean;
  oauthProviders: string[];
  maxUserStorageBytes: number;
  iceServers: RTCIceServer[];
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

export function getPublicEnv(): PublicEnvConfig {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const supabasePublishableKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    ""
  ).trim();

  let validUrl = false;
  try {
    if (supabaseUrl) {
      const u = new URL(supabaseUrl);
      validUrl = (u.protocol === "https:" || u.protocol === "http:") && !supabaseUrl.includes("YOUR_PROJECT_REF");
    }
  } catch {
    validUrl = false;
  }

  const validKey =
    supabasePublishableKey.length > 20 && !supabasePublishableKey.includes("YOUR_KEY");

  const oauthProviders = (process.env.NEXT_PUBLIC_OAUTH_PROVIDERS ?? "")
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p === "github" || p === "google" || p === "discord");

  let iceServers = DEFAULT_ICE_SERVERS;
  const rawIce = process.env.NEXT_PUBLIC_ICE_SERVERS;
  if (rawIce) {
    try {
      const parsed = JSON.parse(rawIce) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        iceServers = parsed as RTCIceServer[];
      }
    } catch {
      iceServers = DEFAULT_ICE_SERVERS;
    }
  }

  const rawMax = Number(process.env.NEXT_PUBLIC_MAX_USER_STORAGE_BYTES);
  const maxUserStorageBytes =
    Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 52_428_800; // 50 MB

  return {
    appName: process.env.NEXT_PUBLIC_APP_NAME ?? "MeloSaath",
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    supabaseUrl,
    supabasePublishableKey,
    isSupabaseConfigured: validUrl && validKey,
    oauthProviders,
    maxUserStorageBytes,
    iceServers,
  };
}

/**
 * Server-only helper. Never import from Client Components.
 */
export function getServerSecrets() {
  if (typeof window !== "undefined") {
    throw new Error("Server secrets must never be accessed in browser code.");
  }
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    ""
  ).trim();

  return {
    supabaseSecretKey: secretKey,
    isAdminClientConfigured: secretKey.length > 20 && !secretKey.includes("YOUR_KEY"),
    adminBootstrapToken: (process.env.ADMIN_BOOTSTRAP_TOKEN ?? "").trim(),
    infraProvider: process.env.INFRA_PROVIDER ?? "supabase",
  };
}
