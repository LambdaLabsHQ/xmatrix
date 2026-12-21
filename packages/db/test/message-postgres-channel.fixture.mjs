export const TEST_MESSAGE_HASH = "a".repeat(64);

export function preparedTestMessage(body = "hello", hash = TEST_MESSAGE_HASH) {
  const bundle = Buffer.from(
    JSON.stringify({ body, senderSnapshot: { kind: "user", label: "Ada" } }),
  ).toString("base64url");
  return {
    codecId: "relay-v2-cbor-v1",
    payloadSchemaVersion: 1,
    fieldPresenceBase64: "AQ==",
    payloadBundleBase64: bundle,
    bodyHash: hash,
    senderSnapshotDigest: TEST_MESSAGE_HASH,
    recordDigest: hash,
    recordEncodedBytes: 64,
    document: { body },
    preview: { bodyPreview: body, senderSnapshot: { kind: "user", label: "Ada" } },
  };
}

export async function seedTestMessageChannel(client, { prefix, id, spaceName, includeOtherChannel = false }) {
  const space = `space-${prefix}-${id}`;
  const channel = `channel-${prefix}-${id}`;
  const otherChannel = `channel-other-${id}`;
  const user = `user-${prefix}-${id}`;
  await client.query(`INSERT INTO control.postgres_shards VALUES ('shard-0','active','shard-0',now(),now()) ON CONFLICT DO NOTHING`);
  await client.query(
    `INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
     VALUES ($1,'shard-0',1,'active','standard',now(),now())`,
    [space],
  );
  await client.query(
    `INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$2,$3,$1,1,'{}',now(),now())`,
    [space, user, spaceName],
  );
  await client.query(
    `INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at)
     VALUES ($1,$2,'owner','Ada','ada@example.com',1,now(),now())`,
    [space, user],
  );
  const channels = includeOtherChannel ? [channel, otherChannel] : [channel];
  for (const ch of channels) {
    await client.query(
      `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
       VALUES ($1,$2,$1,$1,'open',$1,1,'{}',now(),now())`,
      [ch, space],
    );
  }
  return { space, channel, otherChannel, user };
}

export async function appendTestBlock(repo, { space, channel, user, messageId, body = "text", afterMessageId, underMessageId }) {
  const commandId = `cmd:${messageId}`;
  const prepared = await repo.prepareAppend({
    requestId: `prep:${messageId}`,
    spaceId: space,
    channelId: channel,
    principal: { kind: "user", id: user },
    senderPrincipal: { kind: "user", id: user },
  });
  const reservation = await repo.reserveAppendSequence({
    requestId: `res:${messageId}`,
    commandId,
    spaceId: space,
    channelId: channel,
    observedPostgresHead: prepared.sequence,
  });
  return repo.append({
    requestId: `app:${messageId}`,
    commandId,
    spaceId: space,
    channelId: channel,
    messageId,
    sequence: reservation.sequence,
    principal: { kind: "user", id: user },
    senderKind: "user",
    senderId: user,
    messageKind: "xmatrix.message.text",
    sentAt: new Date(Date.UTC(2026, 11, 1, 0, 0, reservation.sequence)).toISOString(),
    requestDigest: TEST_MESSAGE_HASH,
    prepared: preparedTestMessage(body),
    senderSnapshot: { kind: "user", userId: user, label: "Ada" },
    ...(afterMessageId ? { afterMessageId } : {}),
    ...(underMessageId ? { underMessageId } : {}),
  });
}
