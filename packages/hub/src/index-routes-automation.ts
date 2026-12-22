import { ControlError } from "@xmatrix/db";
import { HUB_ROUTES } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { requireLiveAgentRun } from "./index-shared";
import { hubRouter, NO_STORE, withHubRoute, type HubContext } from "./route-helpers";
import type { Env } from "./types";

function retired(c: HubContext): Response {
  return c.json({
    error: "Schedule lines are retired: write the work as a `norn run` program on its page "
      + "(https://xmatrix.page/docs/programs)",
    code: "automations_retired",
  }, 410, NO_STORE);
}

export function registerIndexRoutesAutomation(app: Hono<{ Bindings: Env }>): void {
  const one = `${HUB_ROUTES.automations}/:automationId`;
  const ofPage = "/api/spaces/:spaceId/pages/:pageId/automations";
  const r = hubRouter(app, { headers: NO_STORE });
  const liveCaller = (handler: (c: HubContext) => unknown) => withHubRoute({ auth: "any", headers: NO_STORE }, async ({ c, user }) => {
    if (user.agentRun) await requireLiveAgentRun(c.env, user);
    return handler(c);
  });

  app.get(HUB_ROUTES.automations, liveCaller(() =>
    ({ automations: [], executionEnabled: false, agentManagementEnabled: false })));
  app.post(HUB_ROUTES.automations, retired);

  app.get(one, liveCaller(() => { throw new ControlError("not_found", 404, "Automation not found"); }));
  app.on(["PATCH", "DELETE"], one, liveCaller(retired));
  app.on("POST", [`${one}/pause`, `${one}/resume`], liveCaller(retired));
  r.post(`${one}/cancel-execution`, { auth: "human" }, ({ c }) => retired(c));

  r.get(ofPage, { auth: "any" }, () => ({ automations: [] }));
  app.on(
    "POST",
    [`${ofPage}/:automationId/pause`, `${ofPage}/:automationId/resume`, `${ofPage}/:automationId/run`],
    withHubRoute({ auth: "any" }, ({ c }) => retired(c)),
  );
  r.delete(`${ofPage}/:automationId`, { auth: "any" }, ({ c }) => retired(c));
}
