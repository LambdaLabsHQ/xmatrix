/**
 * An update to a committed message: its tombstone (recalled or deleted, body
 * empty), its edit (new body and app metadata, `editedAt`), or its block move
 * (new `position` / `parentMessageId`, `movedAt`). Updates never carry work,
 * notifications, attachments or a sender's client echo id.
 */
type ChannelUpdateDelivery = {
  deliveryKind?: "update"; recalledAt?: string; deletedAt?: string;
  editedAt?: string; movedAt?: string; entityVersion?: number;
};

const instant = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));

export function isChannelMessageUpdate(
  message: { body: string; editedAt?: string; movedAt?: string; recalledAt?: string; deletedAt?: string },
): boolean {
  const tombstone = message.body === "" && Boolean(message.recalledAt || message.deletedAt);
  const editOrMove = Boolean(message.editedAt || message.movedAt) && !message.recalledAt && !message.deletedAt;
  return tombstone || editOrMove;
}

export function parseChannelUpdateDelivery(input: Record<string, unknown>): ChannelUpdateDelivery | null {
  if (input.deliveryKind === undefined) return {};
  if (input.deliveryKind !== "update" || input.attachments !== undefined ||
      input.recipientNotifications !== undefined || input.clientMessageId !== undefined) return null;
  if (!Number.isSafeInteger(input.entityVersion) || Number(input.entityVersion) < 1) return null;
  const entityVersion = Number(input.entityVersion);
  const { recalledAt, deletedAt, editedAt, movedAt } = input;
  if (recalledAt === undefined && deletedAt === undefined) {
    if (typeof input.body !== "string") return null;
    const validEdit = editedAt !== undefined && instant(editedAt);
    const validMove = movedAt !== undefined && instant(movedAt);
    if ((editedAt !== undefined && !validEdit) || (movedAt !== undefined && !validMove)) return null;
    if (!validEdit && !validMove) return null;
    return {
      deliveryKind: "update",
      entityVersion,
      ...(validEdit ? { editedAt } : {}),
      ...(validMove ? { movedAt } : {}),
    };
  }
  if (input.body !== "" || input.metadata !== undefined || editedAt !== undefined || movedAt !== undefined ||
      (recalledAt === undefined) === (deletedAt === undefined)) return null;
  const at = recalledAt ?? deletedAt;
  if (!instant(at)) return null;
  return { deliveryKind: "update", entityVersion, ...(recalledAt === undefined ? { deletedAt: at } : { recalledAt: at }) };
}
