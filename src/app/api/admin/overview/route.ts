import { NextResponse } from "next/server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/adapters/supabase/server";

export async function GET() {
  const sb = await getSupabaseServerClient();
  if (!sb) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 503 });
  }

  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  // Strictly verify platform_admins table server-side (never client profile fields)
  const { data: adminRow } = await sb
    .from("platform_admins")
    .select("role")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (!adminRow) {
    return NextResponse.json({ error: "Forbidden: moderator or admin role required." }, { status: 403 });
  }

  const client = getSupabaseAdminClient() ?? sb;

  const [reports, auditLogs, usersCount, roomsCount, convsCount, attachmentsRes] = await Promise.all([
    client.from("user_reports").select("*").order("created_at", { ascending: false }).limit(50),
    client.from("administrative_audit_logs").select("*").order("created_at", { ascending: false }).limit(50),
    client.from("profiles").select("id", { count: "exact", head: true }),
    client.from("music_rooms").select("id", { count: "exact", head: true }),
    client.from("conversations").select("id", { count: "exact", head: true }),
    client.from("attachments").select("size_bytes, bucket"),
  ]);

  const totalStorageBytes = (attachmentsRes.data ?? []).reduce(
    (sum, row) => sum + Number(row.size_bytes ?? 0),
    0
  );

  return NextResponse.json({
    role: adminRow.role,
    telemetry: {
      users: usersCount.count ?? 0,
      conversations: convsCount.count ?? 0,
      musicRooms: roomsCount.count ?? 0,
      uploadedFiles: (attachmentsRes.data ?? []).length,
      totalStorageBytes,
      freeTierStorageCapBytes: 1_073_741_824, // 1 GB Supabase Free
    },
    reports: reports.data ?? [],
    auditLogs: auditLogs.data ?? [],
  });
}
