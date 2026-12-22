import { AsyncLocalStorage } from "node:async_hooks";
import { relayRuntimeCellNamed } from "../relay-authority-locator";
import { LiveDeliveryRejectedError, publishWithLiveDeliveryRetry } from "../relay-authority-live-delivery-retry";
import type { Env } from "../types";
import { runtimeDeliveryFailureDiagnostic, type RuntimePresenceReason } from "./runtime-delivery-diagnostics";
import { relayRuntimeOwnerCellName, type RelayRuntimeOwnerCell } from "./runtime-cell-locator";

export const RUNTIME_CHANNEL_MESSAGE_URL = "https://relay-runtime/internal/product/channel-message";
export const RUNTIME_BLOCK_VIEW_FRAME_URL = "https://relay-runtime/internal/product/block-view-frame";
export const RUNTIME_COMMITTED_EVENT_URL = "https://relay-runtime/internal/committed-event";
export const RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL = "https://relay-runtime/internal/product/channel-observable-event";
export const RUNTIME_CHANNEL_AGENT_PRESENCE_URL = "https://relay-runtime/internal/product/channel-agent-presence";

export const RUNTIME_DELIVERY_CONCURRENCY = 32;
export const RUNTIME_DELIVERY_INVOCATION_BUDGET = 5_000;

export type RuntimeDeliveryEnv = Pick<Env, "RELAY_RUNTIME" | "XMATRIX_RUNTIME_LOCATION_HINT">;

export interface RuntimeAudience {
  humans: readonly string[];
  instanceOwners?: readonly string[];
}

export interface RuntimeCellShare {
  owner: string;
  human: boolean;
  instances: boolean;
}

export type RuntimeLiveDeliverySelf = {
  cellName: string;
  fetch(request: Request): Promise<Response>;
};

interface PublishingContext {
  self?: RuntimeLiveDeliverySelf;
  budget: { remaining: number };
}

const publishing = new AsyncLocalStorage<PublishingContext>();
const freshBudget = () => ({ remaining: RUNTIME_DELIVERY_INVOCATION_BUDGET });

export function runAsRuntimeCell<T>(self: RuntimeLiveDeliverySelf, operation: () => T): T {
  return publishing.run({ self, budget: publishing.getStore()?.budget ?? freshBudget() }, operation);
}

export function runAsDeliveryInvocation<T>(operation: () => T): T {
  return publishing.run({ budget: publishing.getStore()?.budget ?? freshBudget() }, operation);
}

interface RuntimeCellFailure {
  cellName: string;
  error: unknown;
  diagnostic?: string;
}

export class RuntimeDeliveryError extends Error {
  constructor(readonly failures: readonly RuntimeCellFailure[]) {
    super(
      `RelayRuntime delivery failed in ${failures.length} cell(s)${failures[0]?.diagnostic ? ` [${failures[0].diagnostic}]` : ""}`,
      {
        cause: new AggregateError(
          failures.map((failure) => failure.error),
          "Runtime delivery failures" + failures.slice(0, 4).map((f) => f.diagnostic ? ` [${f.diagnostic}]` : "").join(""),
        ),
      },
    );
    this.name = "RuntimeDeliveryError";
  }
}

export function runtimeDeliveryPlan(audience: RuntimeAudience): Map<RelayRuntimeOwnerCell, RuntimeCellShare> {
  const plan = new Map<RelayRuntimeOwnerCell, RuntimeCellShare>();
  const share = (owner: string) => {
    const cell = relayRuntimeOwnerCellName(owner);
    if (!cell) return undefined;
    let held = plan.get(cell);
    if (!held) plan.set(cell, held = { owner, human: false, instances: false });
    return held;
  };
  for (const owner of audience.humans) { const held = share(owner); if (held) held.human = true; }
  for (const owner of audience.instanceOwners ?? []) { const held = share(owner); if (held) held.instances = true; }
  return plan;
}

export async function deliverToAudience(input: {
  env: RuntimeDeliveryEnv;
  audience: RuntimeAudience;
  request: (share: RuntimeCellShare) => Request;
  onResponse?: (share: RuntimeCellShare, response: Response) => void | Promise<void>;
  label: string;
  self?: RuntimeLiveDeliverySelf;
  skipSelf?: boolean;
  reason?: RuntimePresenceReason;
  concurrency?: number;
}): Promise<number> {
  const context = publishing.getStore();
  const self = input.self ?? context?.self;
  const budget = context?.budget ?? freshBudget();
  const cells = [...runtimeDeliveryPlan(input.audience)]
    .filter(([cellName]) => !(input.skipSelf && self?.cellName === cellName));
  const delivery = { ...input, ...(self ? { self } : {}), budget };
  const failures: RuntimeCellFailure[] = [];
  let unspent = 0;
  let next = 0;
  const worker = async () => {
    while (next < cells.length) {
      const [cellName, share] = cells[next++]!;
      const outcome = await deliverToCell(delivery, cellName, share);
      if (outcome === "over_budget") unspent += 1;
      else if (outcome) failures.push(outcome);
    }
  };
  const width = Math.max(1, Math.min(input.concurrency ?? RUNTIME_DELIVERY_CONCURRENCY, cells.length));
  await Promise.all(Array.from({ length: width }, worker));
  if (unspent > 0) {
    failures.push({
      cellName: `${unspent} cell(s)`,
      error: new Error("Runtime delivery budget exhausted"),
      diagnostic: `budget=${RUNTIME_DELIVERY_INVOCATION_BUDGET} unreached=${unspent} of=${cells.length} delivery=${input.label}`,
    });
  }
  if (failures.length > 0) throw new RuntimeDeliveryError(failures);
  return cells.length;
}

class RuntimeDeliveryOverBudget extends Error {}

async function deliverToCell(
  input: Parameters<typeof deliverToAudience>[0] & { budget: { remaining: number } },
  cellName: RelayRuntimeOwnerCell,
  share: RuntimeCellShare,
): Promise<RuntimeCellFailure | "over_budget" | undefined> {
  let attempts = 0;
  let phase: "fetch" | "response" = "fetch";
  let url = "https://relay-runtime/unknown";
  const local = input.self?.cellName === cellName;
  try {
    const response = await publishWithLiveDeliveryRetry(async () => {
      if (!local) {
        if (input.budget.remaining <= 0) throw new RuntimeDeliveryOverBudget();
        input.budget.remaining -= 1;
      }
      attempts += 1;
      phase = "fetch";
      const request = input.request(share);
      url = request.url;
      const res = local
        ? await input.self!.fetch(request)
        : await relayRuntimeCellNamed(input.env, cellName).fetch(request);
      phase = "response";
      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        throw new LiveDeliveryRejectedError(
          res.status,
          `RelayRuntime rejected ${input.label} delivery (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`,
        );
      }
      return res;
    });
    if (input.onResponse) await input.onResponse(share, response);
    return undefined;
  } catch (error) {
    if (error instanceof RuntimeDeliveryOverBudget && attempts === 0) return "over_budget";
    return {
      cellName,
      error,
      diagnostic: runtimeDeliveryFailureDiagnostic({
        url, route: "principal", sourceCell: input.self?.cellName, targetCell: cellName,
        reason: input.reason, phase, attempts,
      }),
    };
  }
}

export function runtimeJsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
