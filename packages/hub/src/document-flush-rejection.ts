/** Issued only by the transaction rejection path, never by publication or
 * receipt reconstruction after COMMIT. */
export class DocumentFlushRejected extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
