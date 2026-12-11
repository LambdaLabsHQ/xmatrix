import * as encoding from "lib0/encoding";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { editPageMarkdown, pageMarkdown } from "../src/lib/pages/page-markdown-edit";

export { editPageMarkdown, pageMarkdown };

/**
 * A page session's document for a stand-in session, written and read as
 * markdown the way the Hub's page session does it.
 */
export function pageDocument(markdown: string): Y.Doc {
  const doc = new Y.Doc();
  editPageMarkdown(doc, () => markdown, "server");
  return doc;
}

/** Sends initial Yjs sync step1 + step2 + session notice over a Playwright WebSocket route. */
export function sendInitialLivePageSync(
  socket: { send(data: string | Buffer): void },
  markdown: string,
  headRevision: number,
): void {
  const serverDoc = pageDocument(markdown);
  socket.send(Buffer.from(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, serverDoc))));
  socket.send(Buffer.from(encodePageSync((encoder) => syncProtocol.writeSyncStep2(encoder, serverDoc))));
  const notice = encoding.createEncoder();
  encoding.writeVarUint(notice, 2);
  encoding.writeVarString(notice, JSON.stringify({ type: "session", headRevision, canEdit: true }));
  socket.send(Buffer.from(encoding.toUint8Array(notice)));
}
