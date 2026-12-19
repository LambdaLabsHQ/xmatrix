import type { AgentInstanceClientMessage } from "@xmatrix/protocol/connections/agent-instance";
import {
  decodeSocketEndpointInput,
  SocketEndpoint,
  type SocketEndpointInput,
  type SocketEndpointPort,
} from "../../transport/socket-endpoint";

const AGENT_INSTANCE_MESSAGE_TYPES = new Set([
  "agent_instance_connect",
  "ping",
  "client_network_sample",
  "refresh_auth",
  "unregister",
  "join_channel",
  "replay_channel_history",
  "leave_channel",
  "channel_message",
  "channel_activity",
  "channel_message_ack",
  "agent_inbox_ack",
  "get_channel_history",
  "presence_update",
  "agent_model_switch_result",
  "agent_effort_switch_result",
  "agent_turn_interrupt_result",
  "agent_control_switch_applied",
  "agent_lifecycle",
  "agent_turn_retry",
  "harness_question_closed",
  "agent_parameter_control_result",
  "event_publish",
  "live_output",
  "block_stream_open",
  "block_stream_delta",
  "block_stream_close",
  "block_stream_abort",
  "trace_history_result",
]);

export type AgentInstanceConnectionInput = SocketEndpointInput<AgentInstanceClientMessage>;

type AgentInstanceMessage<Type extends AgentInstanceClientMessage["type"]> = Extract<
  AgentInstanceClientMessage,
  { type: Type }
>;

export type AgentInstanceDispatchedMessage = Exclude<
  AgentInstanceClientMessage,
  | AgentInstanceMessage<"agent_instance_connect">
  | AgentInstanceMessage<"ping">
  | AgentInstanceMessage<"refresh_auth">
  | AgentInstanceMessage<"live_output">
  | AgentInstanceMessage<"trace_history_result">
>;

export interface AgentInstanceConnectionPort extends SocketEndpointPort {
  connect(ws: WebSocket, message: AgentInstanceMessage<"agent_instance_connect">): void;
  ping(ws: WebSocket, requestId: string | undefined): void;
  refreshAuth(ws: WebSocket, message: AgentInstanceMessage<"refresh_auth">): void;
  dispatch(ws: WebSocket, message: AgentInstanceDispatchedMessage): void;
  /** What the Instance writes now. It changes no authority and is never queued behind what does. */
  liveOutput(ws: WebSocket, message: AgentInstanceMessage<"live_output">): void;
  traceHistoryResult(ws: WebSocket, message: AgentInstanceMessage<"trace_history_result">): void;
}

export class AgentInstanceConnectionController {
  readonly socket: SocketEndpoint;

  constructor(private readonly port: AgentInstanceConnectionPort) {
    this.socket = new SocketEndpoint(port);
  }

  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): AgentInstanceClientMessage["type"] | undefined {
    return this.prepareFrame(ws, frame).dispatch();
  }

  /** Classify once for scheduling. A queued handshake or teardown may change
   * the connection phase before execution, so validate again in that case. */
  prepareFrame(ws: WebSocket, frame: string | ArrayBuffer) {
    const connected = this.socket.isConnected(ws);
    const input = decodeAgentInstanceConnectionInput(frame, connected);
    return {
      type: input.ok ? input.message.type : undefined,
      dispatch: () => {
        const current = this.socket.isConnected(ws);
        return this.consumeFrame(ws, current === connected ? input : decodeAgentInstanceConnectionInput(frame, current));
      },
    };
  }

  private consumeFrame(ws: WebSocket, input: AgentInstanceConnectionInput) {
    const message = this.socket.consume(
      ws,
      input,
      input.ok && input.message.type !== "agent_instance_connect"
    );
    if (!message) return undefined;
    switch (message.type) {
      case "agent_instance_connect": this.port.connect(ws, message); break;
      case "ping": this.port.ping(ws, message.requestId); break;
      case "refresh_auth": this.port.refreshAuth(ws, message); break;
      case "live_output": this.port.liveOutput(ws, message); break;
      case "trace_history_result": this.port.traceHistoryResult(ws, message); break;
      default: this.port.dispatch(ws, message); break;
    }
    return message.type;
  }
}

/** Agent runtime endpoint state machine. It has no Human or daemon dependency. */
export function decodeAgentInstanceConnectionInput(
  frame: string | ArrayBuffer,
  connected: boolean
): AgentInstanceConnectionInput {
  return decodeSocketEndpointInput<AgentInstanceClientMessage>(frame, connected, {
    messageTypes: AGENT_INSTANCE_MESSAGE_TYPES,
    handshakeType: "agent_instance_connect",
    unsupportedMessage: "Unsupported Agent Instance connection message",
    unauthenticatedMessage: "Agent Instance must authenticate first",
    duplicateHandshakeMessage: "Agent Instance is already authenticated",
  });
}
