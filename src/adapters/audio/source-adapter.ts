/**
 * SAATHWAVE Compliant Audio Source Resolver
 *
 * Supports ONLY three legitimate modes:
 *  A. User-authorized private uploads (signed URL from private bucket)
 *  B. External permitted direct HTTPS audio URLs
 *  C. Local media sync (each listener selects their own local authorized copy, verified via SHA-256)
 *
 * Zero YouTube ripping, zero Spotify scraping, zero DRM circumvention.
 */

import type { MusicTrack } from "@/core/types";
import { isSafeHttpUrl, sha256Hex } from "@/lib/utils";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";

export interface ResolvedAudioSource {
  url: string | null;
  sourceType: MusicTrack["source_type"];
  requiresLocalFile: boolean;
  error?: string;
}

export async function resolveTrackAudioSource(
  track: MusicTrack,
  localObjectUrls: Record<string, { url: string; sha256?: string }>
): Promise<ResolvedAudioSource> {
  if (track.source_type === "local_ref") {
    const local = localObjectUrls[track.id];
    if (!local) {
      return {
        url: null,
        sourceType: "local_ref",
        requiresLocalFile: true,
        error: "Select your own authorized local copy of this audio file to listen in sync.",
      };
    }
    if (track.sha256_hash && local.sha256 && local.sha256 !== track.sha256_hash) {
      return {
        url: null,
        sourceType: "local_ref",
        requiresLocalFile: true,
        error: "Selected local file checksum does not match the host's track fingerprint.",
      };
    }
    return { url: local.url, sourceType: "local_ref", requiresLocalFile: false };
  }

  if (track.source_type === "external_url") {
    if (!track.external_url || !isSafeHttpUrl(track.external_url) || !track.external_url.startsWith("https://")) {
      return {
        url: null,
        sourceType: "external_url",
        requiresLocalFile: false,
        error: "Track URL is missing or not a permitted HTTPS audio link.",
      };
    }
    return { url: track.external_url, sourceType: "external_url", requiresLocalFile: false };
  }

  // Authorized private upload
  if (!track.storage_path) {
    return {
      url: null,
      sourceType: "authorized_upload",
      requiresLocalFile: false,
      error: "Authorized audio storage path is missing.",
    };
  }

  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return {
      url: null,
      sourceType: "authorized_upload",
      requiresLocalFile: false,
      error: "Storage client is not configured.",
    };
  }

  const { data, error } = await supabase.storage
    .from("music-uploads")
    .createSignedUrl(track.storage_path, 3600);

  if (error || !data?.signedUrl) {
    return {
      url: null,
      sourceType: "authorized_upload",
      requiresLocalFile: false,
      error: error?.message ?? "Unable to generate signed playback URL for this private track.",
    };
  }

  return { url: data.signedUrl, sourceType: "authorized_upload", requiresLocalFile: false };
}

export async function prepareLocalAudioFile(file: File): Promise<{
  objectUrl: string;
  sha256: string;
  durationMs: number;
}> {
  const buf = await file.arrayBuffer();
  const sha256 = await sha256Hex(buf);
  const objectUrl = URL.createObjectURL(file);

  const durationMs = await new Promise<number>((resolve) => {
    const audio = new Audio();
    audio.preload = "metadata";
    const cleanup = () => {
      audio.removeAttribute("src");
      audio.load();
    };
    audio.onloadedmetadata = () => {
      const ms = Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : 0;
      cleanup();
      resolve(ms);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = objectUrl;
  });

  return { objectUrl, sha256, durationMs };
}
