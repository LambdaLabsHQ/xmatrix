/** Common command rejection fields; domains retain their public error classes. */
export class ControlError extends Error {
  constructor(readonly code: string, readonly status: number, message: string, readonly retryable = false) {
    super(message);
  }
}

/** Rejections that also carry scoped recovery or conflict details. */
export class DetailedControlError extends ControlError {
  constructor(code: string, status: number, message: string, retryable = false,
    readonly details?: Readonly<Record<string, unknown>>) {
    super(code, status, message, retryable);
  }
}

/**
 * Defines a named ControlError subclass while preserving exact `.name`,
 * prototype chain, `instanceof`, and constructor parameters.
 */
export function defineControlError<Base extends abstract new (...args: never[]) => ControlError>(
  errorName: string,
  BaseClass: Base = ControlError as unknown as Base,
): Base {
  const Subclass = {
    [errorName]: class extends (BaseClass as unknown as typeof ControlError) {
      override name = errorName;
    },
  }[errorName]!;
  return Subclass as unknown as Base;
}

/** Returns the first row or throws the caller's domain error. */
export function requireRow<T>(rows: readonly T[], onMissing: () => Error): T {
  const row = rows[0];
  if (row === undefined) throw onMissing();
  return row;
}
