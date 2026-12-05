import { createPgSpawnableScenario, createSpace, startMockUserHubWorker, testUserId } from "./agent-launch-postgres.fixture.mjs";
import { assert, MOCK_TOKEN, randomUUID } from "./agent-mention-spawn.fixture.mjs";
import { createFileScopedHubWorker } from "./e2e-utils.mjs";

export const block = (source, tag = "norn run review") => `\`\`\`${tag}\n${source}\n\`\`\``;
export const REVIEW = `type verdict = Sound | Flawed(string)
switch run(@codex, "Review the design")->wait {
| Answered(Sound) => "sound"
| Answered(Flawed(why)) => why
| other => fail(other)
}`;

const sharedPageWorker = createFileScopedHubWorker({}, () =>
  startMockUserHubWorker({
    id: `norn-page-${randomUUID()}`,
    email: "norn-page@example.com",
    name: "Norn Page",
  }));

/** A Hub worker with one person, an isolated Space, a Machine that can start `codex`, and calls to that Space's pages. */
export async function pageScene(name, body, { withDaemon = true } = {}) {
  const worker = await sharedPageWorker.get();
  let daemon;
  try {
    const space = await createSpace(worker, `${name}-${randomUUID()}`);
    const scenario = withDaemon
      ? await createPgSpawnableScenario(worker, { agentName: "codex", spaceId: space.id })
      : null;
    daemon = scenario?.daemon;
    const call = async (path, method = "GET", payload) => {
      const response = await worker.fetch(path, { method, headers: { Authorization: `Bearer ${MOCK_TOKEN}`, "content-type": "application/json" },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }) });
      assert.ok(response.ok, await response.clone().text());
      return response.json();
    };
    const until = async (read, what) => {
      for (const deadline = Date.now() + 30_000; Date.now() < deadline;) {
        const value = await read();
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 15));
      }
      throw new Error(`timed out waiting for ${what}`);
    };
    await body({ worker, scenario, daemon, call, until, userId: await testUserId(worker),
      pages: `/api/spaces/${encodeURIComponent(space.id)}/pages` });
  } finally {
    daemon?.ws.close();
  }
}
