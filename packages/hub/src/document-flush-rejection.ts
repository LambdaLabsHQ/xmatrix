/** Issued only by validation or an aborted transaction, never by publication or
 * receipt reconstruction after COMMIT. */
export class DocumentFlushRejected extends Error {
  constructor(readonly code: string, message: string) { super(message); }
  get staleWindow() { return this.code === "revision_conflict" || this.code === "window_mismatch"; }
}
