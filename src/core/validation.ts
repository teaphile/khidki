import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(24, "Username must be at most 24 characters")
  .regex(/^[a-z0-9_]+$/, "Only lowercase letters, numbers, and underscores are allowed");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(160);

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long");

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  username: usernameSchema,
  displayName: z.string().trim().min(1, "Display name is required").max(60),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
});

export const profileUpdateSchema = z.object({
  username: usernameSchema.optional(),
  display_name: z.string().trim().min(1).max(60).optional(),
  bio: z.string().trim().max(400).optional(),
  location: z.string().trim().max(80).optional(),
  status_text: z.string().trim().max(100).optional(),
  interests: z.array(z.string().trim().min(1).max(28)).max(12).optional(),
  profile_theme: z.string().trim().max(32).optional(),
  social_links: z.record(z.string(), z.string().max(180)).optional(),
  is_onboarded: z.boolean().optional(),
});

export const messageBodySchema = z
  .string()
  .trim()
  .min(1, "Message cannot be empty")
  .max(4000, "Message exceeds 4,000 characters");

export const createGroupSchema = z.object({
  title: z.string().trim().min(2, "Group name must be at least 2 characters").max(80),
  description: z.string().trim().max(600).default(""),
  memberIds: z.array(z.string().uuid()).max(100).default([]),
  enableE2ee: z.boolean().default(false),
});

export const createRoomSchema = z.object({
  title: z.string().trim().min(2, "Room title must be at least 2 characters").max(80),
  description: z.string().trim().max(400).default(""),
  visibility: z.enum(["public", "invite_only", "private"]).default("invite_only"),
  mood: z.string().trim().min(1).max(40).default("Late Night"),
});

export const addTrackSchema = z
  .object({
    title: z.string().trim().min(1, "Track title is required").max(120),
    artist: z.string().trim().max(100).default("Unknown Artist"),
    album: z.string().trim().max(100).default(""),
    duration_ms: z.number().int().min(0).max(3_600_000).default(0),
    source_type: z.enum(["authorized_upload", "external_url", "local_ref"]),
    external_url: z.string().url("Enter a valid HTTPS audio URL").optional().or(z.literal("")),
    cover_url: z.string().url().optional().or(z.literal("")),
    license_attestation: z.enum(["user_owned", "creative_commons", "public_domain", "local_copy"]),
    is_public: z.boolean().default(false),
    sha256_hash: z.string().max(128).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.source_type === "external_url") {
      if (!data.external_url || !data.external_url.startsWith("https://")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["external_url"],
          message: "External audio URL must use HTTPS and point to permitted direct audio",
        });
      }
    }
  });

export const createCommunitySchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(40)
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens only"),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(600).default(""),
  visibility: z.enum(["public", "private"]).default("public"),
  category: z.string().trim().min(2).max(32).default("music"),
});

export const createStorySchema = z.object({
  media_type: z.enum(["text", "image", "video"]),
  caption: z.string().trim().min(1, "Add text or a caption").max(300),
  background_style: z.string().max(180).default("linear-gradient(135deg,#1e1b4b,#7c2d12)"),
  audience: z.enum(["everyone", "friends", "close_friends"]).default("friends"),
});

export const createReportSchema = z.object({
  reported_user_id: z.string().uuid().nullable().optional(),
  conversation_id: z.string().uuid().nullable().optional(),
  message_id: z.string().uuid().nullable().optional(),
  category: z.enum(["spam", "harassment", "impersonation", "copyright", "safety", "other"]),
  description: z.string().trim().min(5, "Please describe the issue (min 5 chars)").max(1000),
  evidence_excerpt: z.string().max(1000).nullable().optional(),
});

export const createPollSchema = z.object({
  question: z.string().trim().min(2).max(160),
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(6),
  allowMultiple: z.boolean().default(false),
});

export const MAX_FILE_LIMITS = {
  avatar: 5 * 1024 * 1024, // 5 MB
  attachment: 5 * 1024 * 1024, // 5 MB
  voiceNote: 3 * 1024 * 1024, // 3 MB
  musicUpload: 8 * 1024 * 1024, // 8 MB
  storyVideo: 10 * 1024 * 1024, // 10 MB
} as const;

export const ALLOWED_ATTACHMENT_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
]);

export const ALLOWED_AUDIO_MIMES = new Set([
  "audio/mpeg",
  "audio/mp4",
  "audio/ogg",
  "audio/webm",
  "audio/wav",
  "audio/flac",
  "audio/x-m4a",
]);

export const ALLOWED_AVATAR_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
