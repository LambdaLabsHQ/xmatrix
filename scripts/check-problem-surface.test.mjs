import assert from "node:assert/strict";
import test from "node:test";
import { checkProblemSurfaceSource } from "./check-problem-surface.mjs";

test("rejects transport unboxers, escape casts, raw JSX/tooltip leaks, and non-allowlisted Details unboxing", () => {
  const badWeb = `
    import { rawErrorCodeForTransport, detailsErrorCodeText } from "@xmatrix/protocol";
    export function Bad({ instance, rejection }: any) {
      const a = rawErrorCodeForTransport(rejection.code);
      const b = instance.restReason as unknown as string;
      const c = String(rejection.code);
      const d = detailsErrorCodeText(rejection.code);
      return <p title={instance.restReason}>{instance.restReason}{a}{b}{c}{d}</p>;
    }
  `;
  const rules = checkProblemSurfaceSource("apps/web/src/components/dashboard/bad.tsx", badWeb).map(v => v.rule);
  assert.ok(rules.includes("no-transport-unbox-in-web"));
  assert.ok(rules.includes("no-as-string-escape"));
  assert.ok(rules.includes("no-string-unbox"));
  assert.ok(rules.includes("details-only-allowlist"));
  assert.ok(rules.includes("no-raw-code-in-tooltip"));
  assert.ok(rules.includes("no-raw-code-in-jsx"));
});

test("forbids detailsErrorCodeText inside tooltips even in allowlisted files", () => {
  const badTooltip = `
    import { detailsErrorCodeText } from "@xmatrix/protocol";
    export function Row({ code }: any) {
      return <p title={detailsErrorCodeText(code)}>hello</p>;
    }
  `;
  const rules = checkProblemSurfaceSource("apps/web/src/components/dashboard/channel-details-agents.tsx", badTooltip)
    .map(v => v.rule);
  assert.deepEqual(rules, ["no-details-code-in-tooltip"]);
});

test("forbids Cause (${code}) template interpolation in protocol", () => {
  const badRouting = "export const f = (code: string) => `Cause (${code}): bad`;";
  const rules = checkProblemSurfaceSource("packages/protocol/src/agent-routing.ts", badRouting).map(v => v.rule);
  assert.deepEqual(rules, ["no-cause-parenthesized-code"]);
});

test("allows folded Details unboxing in allowlisted components and clean copy helpers anywhere", () => {
  const good = `
    import { detailsErrorCodeText, failureReasonCopy } from "@xmatrix/protocol";
    export function Row({ instance }: any) {
      const copy = failureReasonCopy(instance.restReason, "zh");
      return (
        <div>
          <p title={copy.primary}>{copy.primary}</p>
          {copy.code && <details><summary>Details</summary><p>{detailsErrorCodeText(copy.code)}</p></details>}
        </div>
      );
    }
  `;
  assert.deepEqual(checkProblemSurfaceSource("apps/web/src/components/dashboard/channel-details-agents.tsx", good), []);
});
