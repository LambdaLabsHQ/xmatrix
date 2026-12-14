import type { MachineDaemonClientMessage } from "@xmatrix/protocol/connections/machine-daemon";
import {
  decodeSocketEndpointInput,
  SocketEndpoint,
  type SocketEndpointInput,
  type SocketEndpointPort,
} from "../../transport/socket-endpoint";

const MACHINE_DAEMON_MESSAGE_TYPES = new Set([
  "machine_daemon_connect",
  "ping",
  "refresh_auth",
  "unregister",
  "machine_spawn_auth_required",
  "machine_spawn_result",
  "machine_run_exited",
  "machine_run_snapshot",
  "machine_stop_result",
  "machine_request_resolve_result",
  "machine_request_notice",
  "machine_worktree_cleanup_result",
  "machine_recover_reply_result",
  "machine_quota_probe_result",
  "machine_standby_status",
  "machine_harness_action_result",
  "machine_worktree_action_result",
  "machine_text_task_result",
  "machine_sleep_result",
  "machine_log_excerpt_result",
  "machine_codex_voice_result",
  "machine_command_lease_renew",
  "machine_command_admitted",
  "machine_activation_begin",
  "machine_activation_prepare",
  "machine_activation_advance",
]);

export type MachineDaemonConnectionInput = SocketEndpointInput<MachineDaemonClientMessage>;

type MachineDaemonMessage<Type extends MachineDaemonClientMessage["type"]> = Extract<
  MachineDaemonClientMessage,
  { type: Type }
>;

export type MachineDaemonDispatchedMessage = Exclude<
  MachineDaemonClientMessage,
  | MachineDaemonMessage<"machine_daemon_connect">
  | MachineDaemonMessage<"ping">
  | MachineDaemonMessage<"refresh_auth">
>;

export interface MachineDaemonConnectionPort extends SocketEndpointPort {
  connect(ws: WebSocket, message: MachineDaemonMessage<"machine_daemon_connect">): void;
  ping(ws: WebSocket, requestId: string | undefined): void;
  refreshAuth(ws: WebSocket, message: MachineDaemonMessage<"refresh_auth">): void;
  dispatch(ws: WebSocket, message: MachineDaemonDispatchedMessage): void;
}

export class MachineDaemonConnectionController {
  readonly socket: SocketEndpoint;

  constructor(private readonly port: MachineDaemonConnectionPort) {
    this.socket = new SocketEndpoint(port);
  }

  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): void {
    const input = decodeMachineDaemonConnectionInput(frame, this.socket.isConnected(ws));
    const message = this.socket.consume(
      ws,
      input,
      input.ok && input.message.type !== "machine_daemon_connect"
    );
    if (!message) return;
    switch (message.type) {
      case "machine_daemon_connect": this.port.connect(ws, message); return;
      case "ping": this.port.ping(ws, message.requestId); return;
      case "refresh_auth": this.port.refreshAuth(ws, message); return;
      default: this.port.dispatch(ws, message); return;
    }
  }
}

/** Machine control endpoint state machine. It has no Human or Agent dependency. */
export function decodeMachineDaemonConnectionInput(
  frame: string | ArrayBuffer,
  connected: boolean
): MachineDaemonConnectionInput {
  return decodeSocketEndpointInput<MachineDaemonClientMessage>(frame, connected, {
    messageTypes: MACHINE_DAEMON_MESSAGE_TYPES,
    handshakeType: "machine_daemon_connect",
    unsupportedMessage: "Unsupported Machine Daemon connection message",
    unauthenticatedMessage: "Machine Daemon must authenticate first",
    duplicateHandshakeMessage: "Machine Daemon is already authenticated",
  });
}
