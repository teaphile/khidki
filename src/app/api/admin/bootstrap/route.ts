import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/adapters/supabase/server";
import { getServerSecrets } from "@/lib/env";
import { checkRateLimit, getRequestClientKey } from "@/lib/rate-limit";

/**
 * One-time owner admin bootstrap endpoint.
 * Requires BOTH:
 *  1. An authenticated session.
 *  2. Exact match of `x-bootstrap-token` header with server-only `ADMIN_BOOTSTRAP_TOKEN` (>= 32 chars).
 * Rejects if an owner admin already exists.
 */
export async function POST(request: Request) {
  const rl = checkRateLimit(getRequestClientKey(request, "admin_bootstrap"), 3, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limited." }, { status: 429 });
  }

  const secrets = getServerSecrets();
  if (!secrets.adminBootstrapToken || secrets.adminBootstrapToken.length < 32) {
    return NextResponse.json(
      { error: "ADMIN_BOOTSTRAP_TOKEN is not configured on the server (min 32 chars)." },
      { status: 503 }
    );
  }

  const supplied = request.headers.get("x-bootstrap-token") ?? "";
  const a = Buffer.from(supplied);
  const b = Buffer.from(secrets.adminBootstrapToken);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Invalid bootstrap token." }, { status: 403 });
  }

  const sb = await getSupabaseServerClient();
  const admin = getSupabaseAdminClient();
  if (!sb || !admin) {
    return NextResponse.json({ error: "Supabase admin client not configured." }, { status: 503 });
  }

  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { count } = await admin
    .from("platform_admins")
    .select("user_id", { count: "exact", head: true })
    .eq("role", "owner");

  if ((count ?? 0) > 0) {
    return NextResponse.json({ error: "Owner admin already initialized." }, { status: 409 });
  }

  const { error } = await admin.from("platform_admins").insert({
    user_id: userData.user.id,
    role: "owner",
    granted_by: userData.user.id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await admin.from("administrative_audit_logs").insert({
    actor_id: userData.user.id,
    action: "bootstrap_owner_admin",
    target_type: "user",
    target_id: userData.user.id,
    details: { method: "server_bootstrap_token" },
  });

  return NextResponse.json({ initialized: true, role: "owner" });
}
