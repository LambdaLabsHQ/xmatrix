import { createInMemoryGitHubFactStore } from "./github-fact-harness.mjs";

export const GITHUB_WEBHOOK_BASE = {
  installation: { id: 42 },
  repository: {
    name: "app",
    owner: { login: "acme" },
    private: true,
    default_branch: "main",
  },
};

export function makeGitHubRoute(overrides = {}) {
  return {
    relationId: "rel-pr-7",
    installationId: "42",
    sourceRef: "github:issue:acme/app#7",
    sourceKind: "issue",
    createdAt: "2026-10-08T22:00:00.000Z",
    spaceId: "space-1",
    channelId: "channel-1",
    connectionId: "connection-1",
    authorityRootUserId: "user-1",
    features: ["pulls", "comments", "reviews", "checks"],
    ...overrides,
  };
}

export function createGitHubWebhookHarness({
  routes = [],
  wokenLiveInstanceIds = [],
  verdict = { state: "passed", failed: [], settledAt: "2026-10-08T22:00:00Z" },
  features,
  repositoryFeatures,
  delegatedSpaces = ["space-1"],
  exposure = {
    channel: async () => ({ id: "channel-1", spaceId: "space-1", mode: "closed" }),
    openParticipation: async () => false,
  },
  checkVerdict,
  successor,
} = {}) {
  const store = createInMemoryGitHubFactStore({ wokenLiveInstanceIds });
  const state = { verdict };
  const commands = [];
  const verdicts = [];
  const delegations = [];
  const dependencies = {
    delegated: async (_env, input) => {
      delegations.push(input);
      return delegatedSpaces.includes(input.spaceId);
    },
    exposure,
    resolveRoutes: async (_env, installationId, sourceRefs, feature) =>
      routes.filter((route) => {
        if (installationId !== "42" || !sourceRefs.includes(route.sourceRef)) return false;
        const routeFeatures = route.sourceKind === "issue"
          ? (features ?? route.features ?? [])
          : (repositoryFeatures ?? route.features ?? []);
        return routeFeatures.includes(feature);
      }),
    append: store.append,
    upsertFact: store.upsertFact,
    checkVerdict: checkVerdict ?? (async (...args) => {
      verdicts.push(args.slice(1));
      return state.verdict;
    }),
    command: async (_env, kind, input) => {
      commands.push({ kind, input });
    },
    successor: successor ?? (async () => undefined),
  };
  return {
    ...store,
    commands,
    verdicts,
    delegations,
    setVerdict(next) {
      state.verdict = next;
    },
    dependencies,
  };
}
