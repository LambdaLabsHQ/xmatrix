import { createHash } from "node:crypto";

/** Derive the expected document reference from the selected bytes, independently of the upload response. */
export function channelMediaFixture(name: string, bytes: Buffer) {
  const contentHash = createHash("sha256").update(bytes).digest("hex");
  const markdown = `![${name}](xmatrix:channel-media/${contentHash}.${name.split(".").at(-1)})`;
  return { contentHash, markdown };
}
