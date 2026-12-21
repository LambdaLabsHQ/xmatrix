import { plainRecord } from "@xmatrix/protocol";

export function record(value: unknown): Record<string, unknown> {
  return plainRecord(value) ?? {};
}
