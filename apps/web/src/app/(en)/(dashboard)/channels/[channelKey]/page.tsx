import { redirect } from "next/navigation";

/**
 * The short address an Agent or the CLI writes for a conversation: `/channels/<channel id>`. Opened outside the app
 * (a browser, another device), it leads into the workspace shell, which opens the Channel by its id.
 */
export default async function ShortChannelRoutePage({
  params,
}: {
  params: Promise<{ channelKey: string }>;
}) {
  const { channelKey } = await params;
  redirect(`/app?channel=${encodeURIComponent(channelKey)}`);
}
