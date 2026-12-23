import { MessagesWorkspace } from "@/components/chat/messages-workspace";

export default async function ConversationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MessagesWorkspace initialConversationId={id} />;
}
