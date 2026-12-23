import { describe, expect, it } from "vitest";
import {
  addTrackSchema,
  createCommunitySchema,
  createPollSchema,
  createRoomSchema,
  registerSchema,
  usernameSchema,
} from "@/core/validation";
import {
  canControlMusicPlayback,
  canDeleteForEveryone,
  canModerateConversation,
  isAnnouncementPostAllowed,
} from "@/core/permissions";

describe("Validation schemas", () => {
  it("enforces safe username rules", () => {
    expect(usernameSchema.safeParse("aarav_01").success).toBe(true);
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("bad name!").success).toBe(false);
  });

  it("validates registration payloads", () => {
    expect(
      registerSchema.safeParse({
        email: "test@example.com",
        password: "strongpassword123",
        username: "melolistener",
        displayName: "Melo Listener",
      }).success
    ).toBe(true);
    expect(
      registerSchema.safeParse({
        email: "invalid",
        password: "short",
        username: "x",
        displayName: "",
      }).success
    ).toBe(false);
  });

  it("requires HTTPS for external audio track URLs", () => {
    expect(
      addTrackSchema.safeParse({
        title: "Demo",
        source_type: "external_url",
        external_url: "http://insecure.example.com/song.mp3",
        license_attestation: "creative_commons",
      }).success
    ).toBe(false);
    expect(
      addTrackSchema.safeParse({
        title: "Demo",
        source_type: "external_url",
        external_url: "https://cdn.example.com/song.mp3",
        license_attestation: "creative_commons",
      }).success
    ).toBe(true);
  });

  it("validates room, community, and poll payloads", () => {
    expect(createRoomSchema.safeParse({ title: "Chai Beats", visibility: "invite_only", mood: "Calm" }).success).toBe(true);
    expect(createCommunitySchema.safeParse({ slug: "indie-heads", name: "Indie Heads" }).success).toBe(true);
    expect(createPollSchema.safeParse({ question: "Next track?", options: ["Song A", "Song B"] }).success).toBe(true);
    expect(createPollSchema.safeParse({ question: "Bad", options: ["Only one"] }).success).toBe(false);
  });
});

describe("Permissions helpers", () => {
  it("restricts moderation and announcement posting properly", () => {
    expect(canModerateConversation("owner")).toBe(true);
    expect(canModerateConversation("admin")).toBe(true);
    expect(canModerateConversation("moderator")).toBe(true);
    expect(canModerateConversation("member")).toBe(false);

    expect(isAnnouncementPostAllowed("announcement", "member")).toBe(false);
    expect(isAnnouncementPostAllowed("announcement", "admin")).toBe(true);
    expect(isAnnouncementPostAllowed("text", "member")).toBe(true);
  });

  it("enforces message deletion and music room control boundaries", () => {
    expect(canDeleteForEveryone(true, "member")).toBe(true);
    expect(canDeleteForEveryone(false, "member")).toBe(false);
    expect(canDeleteForEveryone(false, "moderator")).toBe(true);

    expect(canControlMusicPlayback("u1", "host", "owner", "listener")).toBe(false);
    expect(canControlMusicPlayback("u1", "host", "owner", "dj")).toBe(true);
    expect(canControlMusicPlayback("host", "host", "owner", "listener")).toBe(true);
  });
});
