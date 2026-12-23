import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/adapters/supabase/server";

const moderateSchema = z.object({
  actionType: z.enum(["resolve_report", "dismiss_report", "suspend_user", "unsuspend_user"]),
  reportId: z.string().uuid().optional(),
  targetUserId: z.string().uuid().optional(),
  reason: z.string().trim().min(3).max(500),
});

export async function POST(request: Request) {
  const sb = await getSupabaseServerClient();
  const admin = getSupabaseAdminClient();
  if (!sb || !admin) {
    return NextResponse.json({ error: "Server admin credentials not configured." }, { status: 503 });
  }

  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: adminRow } = await sb
    .from("platform_admins")
    .select("role")
    .eq("user_id", userData.user.id)
    .maybeSingle();
  if (!adminRow) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = moderateSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid payload." }, { status: 400 });
  }

  const { actionType, reportId, targetUserId, reason } = parsed.data;
  const actorId = userData.user.id;

  if ((actionType === "resolve_report" || actionType === "dismiss_report") && reportId) {
    await admin
      .from("user_reports")
      .update({
        status: actionType === "resolve_report" ? "resolved" : "dismissed",
        reviewed_by: actorId,
        resolution_note: reason,
        updated_at: new Date().toISOString(),
      })
      .eq("id", reportId);
  }

  if ((actionType === "suspend_user" || actionType === "unsuspend_user") && targetUserId) {
    await admin
      .from("profiles")
      .update({ is_suspended: actionType === "suspend_user" })
      .eq("id", targetUserId);
  }

  await admin.from("administrative_audit_logs").insert({
    actor_id: actorId,
    action: actionType,
    target_type: reportId ? "report" : "user",
    target_id: reportId ?? targetUserId ?? null,
    details: { reason },
  });

  return NextResponse.json({ ok: true });
}
