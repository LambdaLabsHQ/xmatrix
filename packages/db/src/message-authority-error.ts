import { ControlError } from "./control-error.js";
export class MessageAuthorityError extends ControlError {
  override name = "MessageAuthorityError";
  /** Optional static label naming which authority fence refused the operation. */
  constructor(
    code: string,
    status: number,
    message: string,
    retryable = false,
    readonly reason?: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(code, status, message, retryable);
  }
}
