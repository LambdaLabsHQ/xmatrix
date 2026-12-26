import { redirectInsecureRequest } from "./https-redirect";
import { getLocatedDurableObjectStub } from "./relay-authority-locator";
/**
 * Test Worker entrypoint: the production Worker plus test-only fixture routes.
 */
import production, {
  RelayPageSession as ProductionRelayPageSession,
  RelayPostgresAgentLaunchChannel as ProductionRelayPostgresAgentLaunchChannel,
  RelayRuntimeLive as ProductionRelayRuntimeLive,
} from "./index";
import type { Env } from "./types";
import { syncHumanProfile } from "./human-profile-sync";

export * from "./index";

const OVERRIDABLE_TEST_ENV_KEYS = new Set<string>([
  "XMATRIX_MOCK_AUTH_TOKEN",
  "XMATRIX_MOCK_AUTH_USER_ID",
  "XMATRIX_MOCK_AUTH_EMAIL",
  "XMATRIX_MOCK_AUTH_NAME",
  "XMATRIX_MOCK_AUTH_AVATAR_URL",
  "XMATRIX_MOCK_AUTH_USERS",
  "BETTER_AUTH_JWKS_URL",
  "PLATFORM_ADMIN_EMAILS",
  "PLATFORM_ADMIN_SPACE_ID",
  "SUPPORT_SPACE_ID",
  "XMATRIX_TEST_TURN_RETRY_DELAY_MS",
  "GITHUB_API_BASE_URL",
  "GITHUB_APP_ID",
  "GITHUB_APP_PRIVATE_KEY",
  "GITHUB_WEBHOOK_SECRET",
  "XMATRIX_SECRET_CATALOG_KEY",
]);

let testEnvOverrides: Record<string, string | undefined> | null = null;

function wrapTestEnv(env: Env): Env {
  return new Proxy(env, {
    get(target, prop) {
      if (testEnvOverrides && typeof prop === "string" && OVERRIDABLE_TEST_ENV_KEYS.has(prop)) {
        return testEnvOverrides[prop];
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export class RelayRuntimeLive extends ProductionRelayRuntimeLive {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, wrapTestEnv(env));
  }
}

export class RelayPageSession extends ProductionRelayPageSession {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, wrapTestEnv(env));
  }
}

export class RelayPostgresAgentLaunchChannel extends ProductionRelayPostgresAgentLaunchChannel {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, wrapTestEnv(env));
  }
}

export default {
  async fetch(request: Request, env: Env, executionCtx: ExecutionContext): Promise<Response> {
    const redirect = redirectInsecureRequest(request);
    if (redirect) return redirect;
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/__test/mock-auth-identity") {
      const value = await request.json() as {
        token?: unknown;
        id?: unknown;
        email?: unknown;
        name?: unknown;
        users?: unknown;
        vars?: unknown;
      } | null;
      if (!value) {
        testEnvOverrides = null;
        return Response.json({ cleared: true });
      }
      if (value.vars && typeof value.vars === "object" && !Array.isArray(value.vars)) {
        const next: Record<string, string | undefined> = {};
        for (const [key, raw] of Object.entries(value.vars as Record<string, unknown>)) {
          if (!OVERRIDABLE_TEST_ENV_KEYS.has(key)) {
            return Response.json({ code: "unsupported_test_env_key", key }, { status: 400 });
          }
          if (raw === undefined || raw === null) continue;
          if (typeof raw !== "string") {
            return Response.json({ code: "invalid_test_env_value", key }, { status: 400 });
          }
          next[key] = raw;
        }
        testEnvOverrides = next;
        return Response.json({ ok: true });
      }
      if (typeof value.users === "string" && value.users) {
        testEnvOverrides = { XMATRIX_MOCK_AUTH_USERS: value.users };
        return Response.json({ ok: true });
      }
      if (
        typeof value.token !== "string" || !value.token
        || typeof value.id !== "string" || !value.id
        || typeof value.email !== "string" || !value.email
        || typeof value.name !== "string" || !value.name
      ) {
        return Response.json({ code: "invalid_test_mock_auth" }, { status: 400 });
      }
      testEnvOverrides = {
        XMATRIX_MOCK_AUTH_TOKEN: value.token,
        XMATRIX_MOCK_AUTH_USER_ID: value.id,
        XMATRIX_MOCK_AUTH_EMAIL: value.email,
        XMATRIX_MOCK_AUTH_NAME: value.name,
      };
      return Response.json({ ok: true });
    }
    if (request.method === "POST" && url.pathname === "/__test/postgres-channel-coordinator-rpc") {
      const input = await request.json() as {
        channelId: string;
        commandId: string;
        observedPostgresHead: number;
      };
      const stub = getLocatedDurableObjectStub(
        env.RELAY_POSTGRES_CHANNEL_COORDINATOR,
        input.channelId,
        env,
      ) as unknown as {
        reserve(value: typeof input): Promise<{
          channelId: string;
          commandId: string;
          sequence: number;
          state: "reserved" | "committed";
        }>;
        status(value: { channelId: string }): Promise<{
          channelId: string;
          allocatedSequence: number;
          confirmedSequence: number;
          reservationCount: number;
        }>;
      };
      const reservation = await stub.reserve(input);
      return Response.json({ reservation, status: await stub.status({ channelId: input.channelId }) });
    }
    if (request.method === "POST" && url.pathname === "/__test/human-profile") {
      try {
        const value = await request.json() as Record<string, unknown>;
        const userId = typeof value.userId === "string" ? value.userId.trim() : "";
        const displayName = typeof value.displayName === "string" ? value.displayName.trim() : "";
        const handle = typeof value.handle === "string" ? value.handle.trim() : "";
        const profileVersion = Number(value.profileVersion);
        if (!userId || userId.length > 200 || !displayName || displayName.length > 200 ||
            !/^[a-z0-9][a-z0-9-]{0,62}$/u.test(handle) ||
            !Number.isSafeInteger(profileVersion) || profileVersion < 1) {
          return Response.json({ code: "invalid_test_profile" }, { status: 400 });
        }
        const synced = await syncHumanProfile(env, {
          identityId: `user:${userId}`,
          userId,
          displayName,
          handle,
          profileVersion,
        }, new Date().toISOString());
        return Response.json({ synced }, { status: synced ? 200 : 503 });
      } catch (error) {
        return Response.json({ code: "test_profile_sync_failed", message: (error as Error).message }, {
          status: 400,
        });
      }
    }
    const effectiveEnv = testEnvOverrides ? wrapTestEnv(env) : env;
    return production.fetch(request, effectiveEnv, executionCtx);
  },
  queue: production.queue,
} satisfies ExportedHandler<Env>;
