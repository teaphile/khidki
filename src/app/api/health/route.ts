import { NextResponse } from "next/server";
import { getPublicEnv, getServerSecrets } from "@/lib/env";

export async function GET() {
  const pub = getPublicEnv();
  const secrets = getServerSecrets();

  return NextResponse.json({
    status: "ok",
    app: pub.appName,
    timestamp: new Date().toISOString(),
    provider: secrets.infraProvider,
    checks: {
      supabasePublicConfigured: pub.isSupabaseConfigured,
      supabaseAdminConfigured: secrets.isAdminClientConfigured,
      oauthProviders: pub.oauthProviders,
      e2eeMode: "experimental-webcrypto-ecdh-p256-v1",
      callingMode: "best-effort-webrtc-stun",
    },
  });
}
