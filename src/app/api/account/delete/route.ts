import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/adapters/supabase/server";
import { checkRateLimit, getRequestClientKey } from "@/lib/rate-limit";

const deleteSchema = z.object({
  confirm: z.literal("DELETE MY ACCOUNT"),
});

export async function POST(request: Request) {
  const rl = checkRateLimit(getRequestClientKey(request, "account_delete"), 3, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const sb = await getSupabaseServerClient();
  const admin = getSupabaseAdminClient();
  if (!sb || !admin) {
    return NextResponse.json(
      { error: "Server admin credentials are not configured for automated deletion." },
      { status: 503 }
    );
  }

  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Type DELETE MY ACCOUNT exactly to confirm." }, { status: 400 });
  }

  const uid = userData.user.id;
  // Clean up user's storage objects metadata references first; ON DELETE CASCADE clears DB rows
  const { data: userAttachments } = await admin
    .from("attachments")
    .select("bucket, storage_path")
    .eq("owner_id", uid);

  for (const att of userAttachments ?? []) {
    await admin.storage.from(att.bucket).remove([att.storage_path]).catch(() => undefined);
  }

  const { error } = await admin.auth.admin.deleteUser(uid);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
