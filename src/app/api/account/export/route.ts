import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/adapters/supabase/server";
import { checkRateLimit, getRequestClientKey } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const rl = checkRateLimit(getRequestClientKey(request, "account_export"), 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many export requests. Try again shortly." }, { status: 429 });
  }

  const sb = await getSupabaseServerClient();
  if (!sb) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const { data: userData, error: authError } = await sb.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const uid = userData.user.id;
  const [profile, settings, devices, saved, tracks, playlists, memories, notifications] =
    await Promise.all([
      sb.from("profiles").select("*").eq("id", uid).maybeSingle(),
      sb.from("account_settings").select("*").eq("user_id", uid).maybeSingle(),
      sb.from("user_devices").select("*").eq("user_id", uid),
      sb.from("saved_messages").select("message_id,note,created_at").eq("user_id", uid),
      sb.from("music_tracks").select("*").eq("owner_id", uid),
      sb.from("playlists").select("*").eq("owner_id", uid),
      sb.from("listening_sessions").select("*").eq("created_by", uid),
      sb.from("notifications").select("*").eq("recipient_id", uid).limit(200),
    ]);

  const payload = {
    exported_at: new Date().toISOString(),
    account_id: uid,
    email: userData.user.email,
    note: "Private encryption keys are stored strictly on your device in IndexedDB and are NOT present in this server export.",
    profile: profile.data,
    settings: settings.data,
    devices: devices.data ?? [],
    saved_messages: saved.data ?? [],
    music_tracks: tracks.data ?? [],
    playlists: playlists.data ?? [],
    listening_memories: memories.data ?? [],
    notifications: notifications.data ?? [],
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="melosaath-data-export.json"',
      "Cache-Control": "no-store",
    },
  });
}
