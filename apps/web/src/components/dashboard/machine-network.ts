import type { EndpointNetworkObservation, MachineNetworkObservation } from "@xmatrix/protocol";

const ms = (value: number | undefined) => value === undefined ? "unknown" : `${value.toFixed(0)} ms`;

function endpointSummary(label: string, endpoint: EndpointNetworkObservation): string {
  const failures = endpoint.failures > 0 ? ` (${endpoint.failures}/${endpoint.attempts} failed)` : "";
  return `${label} p50/p95 ${ms(endpoint.latencyMedianMs)}/${ms(endpoint.latencyP95Ms)}${failures}`;
}

export function machineHarnessLatencySummary(
  network: MachineNetworkObservation | undefined,
  harness?: string,
): { label: string; stale: boolean; failed: boolean } | null {
  if (!network) return null;
  const normalized = harness?.trim().toLowerCase();
  const harnessReading = normalized && network.harnesses
    ? Object.entries(network.harnesses).find(([key]) => key.toLowerCase() === normalized)?.[1]
    : undefined;
  const endpoint = harnessReading ?? network.hub;
  const allFailed = endpoint
    ? endpoint.attempts > 0 && endpoint.failures >= endpoint.attempts && endpoint.latencyMedianMs === undefined
    : network.attempts > 0 && network.failures >= network.attempts && network.latencyMedianMs === undefined;
  const median = endpoint?.latencyMedianMs ?? network.latencyMedianMs;
  if (network.stale) {
    return {
      label: median !== undefined ? `stale · ${median.toFixed(0)}ms` : "stale",
      stale: true,
      failed: allFailed,
    };
  }
  if (allFailed) return { label: "API failed", stale: false, failed: true };
  if (median === undefined) return null;
  return { label: `${median.toFixed(0)}ms`, stale: false, failed: false };
}

export function machineNetworkText(network: MachineNetworkObservation | undefined): string {
  if (!network) return "network unmeasured";
  const speed = (value: MachineNetworkObservation["download"]) => value
    ? `${value.mbps.toFixed(1)} Mbps${value.shortSample ? " (short sample)" : ""}` : "unknown";
  const loss = network.packetLoss;
  const packetLoss = loss ? `${((1 - loss.received / loss.sent) * 100).toFixed(1)}% (${loss.sent} ICMP probes)` : "unknown (ICMP unavailable)";
  const harnesses = network.harnesses ? Object.entries(network.harnesses).sort(([a], [b]) => a.localeCompare(b)) : [];
  return [
    ...(network.stale ? ["stale"] : []),
    ...(network.hub ? [endpointSummary("Hub HTTPS", network.hub)] : []),
    ...harnesses.map(([harness, reading]) => endpointSummary(`${harness} API`, reading)),
    `Cloudflare HTTPS p50/p95 ${ms(network.latencyMedianMs)}/${ms(network.latencyP95Ms)}`,
    `jitter ${ms(network.jitterMs)}`, `requests failed ${network.failures}/${network.attempts}`,
    `ICMP loss ${packetLoss} to 1.1.1.1`, `↓ ${speed(network.download)}`, `↑ ${speed(network.upload)}`,
    ...(network.download?.loadedLatencyMs !== undefined || network.upload?.loadedLatencyMs !== undefined
      ? [`loaded RTT ↓ ${ms(network.download?.loadedLatencyMs)} / ↑ ${ms(network.upload?.loadedLatencyMs)}`] : []),
  ].join(" · ");
}
