import assert from 'node:assert/strict';
import test from 'node:test';
import { machineHarnessLatencySummary, machineNetworkText } from './machine-network.ts';
test('network display keeps HTTP failures, ICMP uncertainty and short bandwidth samples distinct', () => {
  assert.equal(machineNetworkText(undefined), 'network unmeasured');
  const network = { attempts: 10, failures: 2, latencyMedianMs: 10, latencyP95Ms: 40, jitterMs: 8,
    download: { mbps: 120, shortSample: true } };
  const text = machineNetworkText(network);
  assert.match(text, /requests failed 2\/10/);
  assert.match(text, /ICMP loss unknown/);
  assert.match(text, /120.0 Mbps \(short sample\)/);
  assert.match(machineNetworkText({ ...network, packetLoss: { sent: 20, received: 19 } }), /5.0% \(20 ICMP probes\)/);
  const withEndpoints = machineNetworkText({
    ...network, stale: true,
    hub: { attempts: 6, failures: 0, latencyMedianMs: 360, latencyP95Ms: 420 },
    harnesses: { claude: { attempts: 6, failures: 1, latencyMedianMs: 45, latencyP95Ms: 80 } },
  });
  assert.match(withEndpoints, /^stale · Hub HTTPS p50\/p95 360 ms\/420 ms · claude API p50\/p95 45 ms\/80 ms \(1\/6 failed\)/);
});

test('machineHarnessLatencySummary extracts only the target harness latency for compact candidate rows', () => {
  const network = {
    attempts: 10,
    failures: 0,
    latencyMedianMs: 47,
    hub: { attempts: 6, failures: 0, latencyMedianMs: 249, latencyP95Ms: 275 },
    harnesses: {
      antigravity: { attempts: 6, failures: 0, latencyMedianMs: 15, latencyP95Ms: 16 },
      claude: { attempts: 6, failures: 0, latencyMedianMs: 38, latencyP95Ms: 40 },
      codex: { attempts: 6, failures: 6 },
    },
  };
  assert.deepEqual(machineHarnessLatencySummary(network, 'antigravity'), { label: '15ms', stale: false, failed: false });
  assert.deepEqual(machineHarnessLatencySummary(network, 'codex'), { label: 'API failed', stale: false, failed: true });
  assert.deepEqual(machineHarnessLatencySummary({ ...network, stale: true }, 'antigravity'), { label: 'stale · 15ms', stale: true, failed: false });
  assert.equal(machineHarnessLatencySummary(undefined, 'antigravity'), null);
});
