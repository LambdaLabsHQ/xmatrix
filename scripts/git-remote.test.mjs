import assert from "node:assert/strict";
import test from "node:test";

import {
  formatGitErrorSummary,
  gitRemote,
  gitRemoteSync,
  isGitLeaseConflictError,
  isTransientGitRemoteError,
} from "./git-remote.mjs";

function gitError(stderr, extra = {}) {
  return Object.assign(new Error(`Command failed: git\n${stderr}`), { stderr, ...extra });
}

test("isTransientGitRemoteError classifies transient GitHub/transport errors and rejects permanent failures", () => {
  const transientSamples = [
    gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': Failed to connect to github.com port 443 after 33 ms: Couldn't connect to server\n"),
    gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': Could not resolve host: github.com\n"),
    gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': The requested URL returned error: 502\n"),
    gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': The requested URL returned error: 503\n"),
    gitError("error: RPC failed; curl 56 Recv failure: Connection reset by peer\nfatal: expected flush after ref listing\n"),
    gitError("error: RPC failed; HTTP 500 curl 22 The requested URL returned error: 500\n"),
    gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': OpenSSL SSL_connect: SSL_ERROR_SYSCALL in connection to github.com:443\n"),
    gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': SSL connection timeout\nfatal: could not fetch 2c1e257bcfc51f0e8f377a31ed533e380c9fd88c from promisor remote\n"),
    gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': HTTP/2 stream 1 was not closed cleanly: INTERNAL_ERROR (err 2)\n"),
    gitError("fatal: the remote end hung up unexpectedly\n"),
    gitError("", { code: "ETIMEDOUT" }),
    gitError("", { killed: true, signal: "SIGTERM" }),
  ];
  for (const sample of transientSamples) {
    assert.equal(isTransientGitRemoteError(sample), true, `expected transient: ${formatGitErrorSummary(sample)}`);
    assert.equal(isGitLeaseConflictError(sample), false);
  }

  const permanentSamples = [
    gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': The requested URL returned error: 403\n"),
    gitError("fatal: Authentication failed for 'https://github.com/LambdaLabsHQ/xmatrix/'\n"),
    gitError("fatal: Repository not found.\n"),
    gitError("fatal: couldn't find remote ref refs/heads/missing\n"),
    gitError("To https://github.com/LambdaLabsHQ/xmatrix/\n ! [rejected] abc -> refs/ci-metrics/history (stale info)\nerror: failed to push some refs\n"),
    gitError(" ! [rejected] abc -> refs/heads/beta (non-fast-forward)\n"),
  ];
  for (const sample of permanentSamples) {
    assert.equal(isTransientGitRemoteError(sample), false, `expected permanent: ${formatGitErrorSummary(sample)}`);
  }

  assert.equal(
    isGitLeaseConflictError(
      gitError(" ! [rejected] abc -> refs/ci-metrics/history (stale info)\nerror: failed to push some refs\n"),
    ),
    true,
  );
  assert.equal(
    isGitLeaseConflictError(gitError("fatal: The requested URL returned error: 403\n")),
    false,
  );
});

test("gitRemote retries transient connect failures with linear backoff and returns stdout", async () => {
  let calls = 0;
  const delays = [];
  const logs = [];
  const out = await gitRemote(["ls-remote", "origin", "refs/ci-metrics/history"], {
    attempts: 4,
    delayMs: 100,
    sleep: async (ms) => { delays.push(ms); },
    log: (line) => { logs.push(line); },
    run: async () => {
      calls += 1;
      if (calls < 3) {
        throw gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': Failed to connect to github.com port 443 after 33 ms: Couldn't connect to server\n");
      }
      return { stdout: "abc123\trefs/ci-metrics/history\n", stderr: "" };
    },
  });
  assert.equal(out, "abc123\trefs/ci-metrics/history\n");
  assert.equal(calls, 3);
  assert.deepEqual(delays, [100, 200]);
  assert.equal(logs.length, 2);
  assert.match(logs[0], /Transient git ls-remote failure \(attempt 1\/4\)/u);
});

test("gitRemote fails closed without retrying auth or lease errors and bounds persistent outages", async () => {
  for (const permanent of [
    gitError("fatal: The requested URL returned error: 403\n"),
    gitError(" ! [rejected] abc -> refs/ci-metrics/history (stale info)\nerror: failed to push some refs\n"),
  ]) {
    let calls = 0;
    await assert.rejects(
      gitRemote(["push", "origin", "HEAD:refs/ci-metrics/history"], {
        attempts: 4,
        delayMs: 10,
        sleep: async () => { throw new Error("should not sleep"); },
        log: () => {},
        run: async () => {
          calls += 1;
          throw permanent;
        },
      }),
      (err) => err === permanent,
    );
    assert.equal(calls, 1);
  }

  let transientCalls = 0;
  const delays = [];
  await assert.rejects(
    gitRemote(["fetch", "origin", "refs/ci-metrics/history"], {
      attempts: 3,
      delayMs: 25,
      sleep: async (ms) => { delays.push(ms); },
      log: () => {},
      run: async () => {
        transientCalls += 1;
        throw gitError("fatal: The requested URL returned error: 503\n");
      },
    }),
    /503/u,
  );
  assert.equal(transientCalls, 3);
  assert.deepEqual(delays, [25, 50]);
});

test("gitRemoteSync recovers transient errors synchronously and refuses permanent failures immediately", () => {
  let calls = 0;
  const delays = [];
  const out = gitRemoteSync(["ls-remote", "origin", "refs/ci-ledger/node-checks/abc"], {
    attempts: 4,
    delayMs: 50,
    sleep: (ms) => { delays.push(ms); },
    log: () => {},
    run: () => {
      calls += 1;
      if (calls === 1) throw gitError("fatal: unable to access 'https://github.com/LambdaLabsHQ/xmatrix/': Failed to connect to github.com port 443 after 9 ms: Couldn't connect to server\n");
      return "deadbeef\trefs/ci-ledger/node-checks/abc\n";
    },
  });
  assert.equal(out, "deadbeef\trefs/ci-ledger/node-checks/abc\n");
  assert.equal(calls, 2);
  assert.deepEqual(delays, [50]);

  let authCalls = 0;
  assert.throws(
    () => gitRemoteSync(["ls-remote", "origin", "refs/ci-ledger/node-checks/abc"], {
      attempts: 4,
      delayMs: 50,
      sleep: () => { throw new Error("should not sleep"); },
      log: () => {},
      run: () => {
        authCalls += 1;
        throw gitError("fatal: Authentication failed\n");
      },
    }),
    /Authentication failed/u,
  );
  assert.equal(authCalls, 1);
});
