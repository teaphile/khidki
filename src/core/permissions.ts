import type { MemberRole, MusicRoomRole } from "./types";

export function canModerateConversation(role: MemberRole | null | undefined): boolean {
  return role === "owner" || role === "admin" || role === "moderator";
}

export function canManageMembers(role: MemberRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function canDeleteForEveryone(
  isAuthor: boolean,
  role: MemberRole | null | undefined
): boolean {
  return isAuthor || canModerateConversation(role);
}

export function canControlMusicPlayback(
  userId: string,
  hostId: string,
  ownerId: string,
  role: MusicRoomRole | null | undefined
): boolean {
  return userId === hostId || userId === ownerId || role === "owner" || role === "dj";
}

export function canManageRoomParticipants(
  userId: string,
  ownerId: string,
  role: MusicRoomRole | null | undefined
): boolean {
  return userId === ownerId || role === "owner";
}

export function isAnnouncementPostAllowed(
  channelType: string | null | undefined,
  role: MemberRole | null | undefined
): boolean {
  if (channelType !== "announcement") return true;
  return canModerateConversation(role);
}
