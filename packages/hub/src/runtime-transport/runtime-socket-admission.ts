import { CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, evaluateClientCompatibility } from "@xmatrix/protocol";
import { RuntimeClientOperationError } from "./runtime-operation-failure";

export function daemonClientCompatibility(clientVersion: unknown, protocolVersion: unknown) {
  return evaluateClientCompatibility({ component: "daemon", version: clientVersion, protocolVersion });
}

export type RuntimeSocketAdmission = "admitted" | "upgrade_required" | "foreign_cell";
export type RuntimeSocketAdmit = (ownerUserId: string) => RuntimeSocketAdmission;

export class RuntimeSocketRefused extends Error {
  constructor(readonly admission: Exclude<RuntimeSocketAdmission, "admitted">) {
    super(admission === "upgrade_required" ? "Client upgrade required" : "Runtime cell is not this account's");
    this.name = "RuntimeSocketRefused";
  }
}

export function admissionGate(admit: RuntimeSocketAdmit | undefined): (ownerUserId: string) => void {
  return (ownerUserId) => {
    const admission = admit?.(ownerUserId) ?? "admitted";
    if (admission !== "admitted") throw new RuntimeSocketRefused(admission);
  };
}

function closeRefusedSocket(socket: WebSocket, admission: Exclude<RuntimeSocketAdmission, "admitted">): void {
  if (admission === "upgrade_required") socket.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
  else socket.close(1008, "Runtime cell is not this account's");
}

export function closedIfRefused(socket: WebSocket, admit: RuntimeSocketAdmit | undefined, ownerUserId: string): boolean {
  const admission = admit?.(ownerUserId) ?? "admitted";
  if (admission === "admitted") return false;
  closeRefusedSocket(socket, admission);
  return true;
}

export function refuseConnect(
  sockets: {
    sendOutput(ws: WebSocket, message: never): boolean;
    sendFailure(ws: WebSocket, requestId: string | undefined, error: unknown, fallback: string): void;
    remove(ws: WebSocket): void;
  },
  ws: WebSocket,
  requestId: string | undefined,
  admission: Exclude<RuntimeSocketAdmission, "admitted">,
  fallback: string,
): void {
  if (admission === "upgrade_required") {
    sockets.sendOutput(ws, { type: "error", requestId, message: "Client upgrade required" } as never);
  } else {
    sockets.sendFailure(ws, requestId, new RuntimeClientOperationError("runtime_cell_foreign"), fallback);
  }
  sockets.remove(ws);
  closeRefusedSocket(ws, admission);
}
