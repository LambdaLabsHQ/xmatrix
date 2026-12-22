import {
  parseAgentChannelLiveDeliveryJson,
  parseHumanChannelLiveDeliveryJson,
} from "#mbt/runtime_policies";
import { plainDeliveryRecord as plainObject } from "./delivery-record";
import { parseChannelUpdateDelivery } from "./channel-update-delivery";
import { isValidMessagePosition, messagePublicationEvidence } from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../mbt-json";
import type { AgentChannelLiveDeliveryInput } from "./agent-instance-port";
import type { HumanChannelLiveDeliveryInput } from "./human-port";

function prepareDeliveryParts(input: Record<string, unknown>) {
  const update = parseChannelUpdateDelivery(input);
  if (update === null) return undefined;
  const valShield = shieldJson(input);
  const updShield = shieldJson(update);
  const pubShield = shieldJson(messagePublicationEvidence(input));
  return {
    valJson: valShield.json,
    updJson: updShield.json,
    pubJson: pubShield.json,
    positionValid: isValidMessagePosition(input.position),
    shielded: valShield.shielded || updShield.shielded || pubShield.shielded,
  };
}

function parseDeliveryWith<T>(
  value: unknown,
  parser: (valJson: string, updJson: string, positionValid: boolean, pubJson: string) => string | undefined,
): T | undefined {
  const input = plainObject(value);
  if (!input) return undefined;
  const parts = prepareDeliveryParts(input);
  if (!parts) return undefined;
  const res = parser(parts.valJson, parts.updJson, parts.positionValid, parts.pubJson);
  return res ? unshieldValue(JSON.parse(res) as T, parts.shielded) : undefined;
}

export function parseAgentChannelLiveDelivery(value: unknown): AgentChannelLiveDeliveryInput | undefined {
  return parseDeliveryWith<AgentChannelLiveDeliveryInput>(value, parseAgentChannelLiveDeliveryJson);
}

export function parseHumanChannelLiveDelivery(value: unknown): HumanChannelLiveDeliveryInput | undefined {
  return parseDeliveryWith<HumanChannelLiveDeliveryInput>(value, parseHumanChannelLiveDeliveryJson);
}
