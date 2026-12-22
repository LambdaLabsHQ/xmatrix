import * as mbt from "#mbt/connectors_and_product_core";
import { text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionStatement } from "../provider";
import { shieldJson, shieldText, unshieldValue } from "../../mbt-json";
import { appStoreConnect, appleResource, optional404, relatedId, relation, type AppleResource, type AppStoreConnectApi } from "../app-store-connect-api";
import {
  appAction, appVersion, appVersions, compareVersions, EDITABLE_STATES, namedBuild,
  openSubmissions, reviewDetail, versionAction, versionState,
} from "./app-store-connect";

const REVIEW_FIELDS = ["contactFirstName", "contactLastName", "contactEmail", "contactPhone", "demoAccountRequired", "demoAccountName", "demoAccountPassword", "notes"];
const versionPath = (version: AppleResource) => `/v1/appStoreVersions/${encodeURIComponent(version.id)}`;

function parseReleaseAction(action: string, s: ConnectorActionStatement): Record<string, string> | string {
  const sT = shieldText(s.target), sX = shieldText(s.text);
  const res = unshieldValue(JSON.parse(mbt.ascParseReleaseActionJson(action, sT.text, sX.text)) as { ok: boolean; value?: Record<string, string>; error?: string }, sT.shielded || sX.shielded);
  return res.ok ? res.value! : res.error!;
}

const phasedRelease = async (api: AppStoreConnectApi, version: AppleResource) =>
  appleResource((await optional404(api.request(`${versionPath(version)}/appStoreVersionPhasedRelease`)))?.data);

const phasedDay = (row: AppleResource) => (/^[1-7]$/u.test(text(row.attributes.currentDayNumber)) ? `, day ${text(row.attributes.currentDayNumber)} of 7` : "");

async function movePhasedRelease(api: AppStoreConnectApi, input: Record<string, string>, version: AppleResource, target: string): Promise<string> {
  const current = await phasedRelease(api, version);
  const plan = JSON.parse(mbt.ascPlanPhasedMoveJson(
    input.app!, input.version!, Boolean(current), current ? text(current.attributes.phasedReleaseState) : "", current ? text(current.attributes.currentDayNumber) : "", target,
  )) as { ok: boolean; action?: string; summary?: string; doneVerb?: string; ending?: string; status?: number; error?: string };
  if (!plan.ok) throw new ProviderRequestError(plan.status ?? 409, plan.error ?? "Phased release error");
  if (plan.action === "noop") return plan.summary!;
  const updated = appleResource((await api.request(`/v1/appStoreVersionPhasedReleases/${encodeURIComponent(current!.id)}`, {
    method: "PATCH", data: { type: "appStoreVersionPhasedReleases", id: current!.id, attributes: { phasedReleaseState: target } },
  })).data) ?? current!;
  return `${plan.doneVerb} the phased release of ${input.app} ${input.version}; it is ${text(updated.attributes.phasedReleaseState) || target}${phasedDay(updated)}.${plan.ending ?? ""}`;
}

async function inheritReviewDetail(api: AppStoreConnectApi, version: AppleResource, earlier: AppleResource[]): Promise<string> {
  if (await reviewDetail(api, version)) return "";
  const sources = earlier.filter(r => r.id !== version.id).sort((a, b) => compareVersions(text(b.attributes.versionString), text(a.attributes.versionString))).slice(0, 5);
  for (const source of sources) {
    const detail = await reviewDetail(api, source);
    if (!detail || !text(detail.attributes.contactEmail)) continue;
    const attributes = Object.fromEntries(REVIEW_FIELDS.flatMap(f => detail.attributes[f] == null ? [] : [[f, detail.attributes[f]]]));
    try {
      await api.request("/v1/appStoreReviewDetails", { method: "POST", quiet: true, data: { type: "appStoreReviewDetails", attributes, relationships: { appStoreVersion: relation("appStoreVersions", version.id) } } });
    } catch (e) {
      if (!(e instanceof ProviderRequestError)) throw e;
      return " Its App Review contact details could not be copied; configure private reviewSetup Credentials and run set_review_setup before submitting.";
    }
    return ` App Review contact and sign-in details were copied from ${text(source.attributes.versionString)}.`;
  }
  return " No earlier version has App Review contact details; configure private reviewSetup Credentials and run set_review_setup before submitting.";
}

async function patchSubmission(api: AppStoreConnectApi, submission: AppleResource, attributes: { submitted: true } | { canceled: true }): Promise<string> {
  return text(appleResource((await api.request(`/v1/reviewSubmissions/${encodeURIComponent(submission.id)}`, {
    method: "PATCH", data: { type: "reviewSubmissions", id: submission.id, attributes },
  })).data)?.attributes.state);
}

export const APP_STORE_CONNECT_RELEASE_ACTIONS: Record<string, ConnectorAction> = {
  create_version: appAction("write", s => parseReleaseAction("create_version", s), async ({ api, app, input }) => {
    const { rows } = await appVersions(api, app.id, input.platform);
    const plan = JSON.parse(mbt.ascPlanCreateVersionJson(input.app!, input.version!, shieldJson(rows).json)) as {
      ok: boolean; action?: string; summary?: string; openId?: string; fromVersion?: string; openState?: string; status?: number; error?: string;
    };
    if (!plan.ok) throw new ProviderRequestError(plan.status ?? 409, plan.error ?? "Cannot create version");
    if (plan.action === "exists") return plan.summary!;
    if (plan.action === "patch_open") {
      const open = rows.find(r => r.id === plan.openId)!;
      await api.request(versionPath(open), { method: "PATCH", data: { type: "appStoreVersions", id: open.id, attributes: { versionString: input.version, releaseType: input.release } } });
      return `Version ${plan.fromVersion} of ${input.app} was still open (${plan.openState}); it is now ${input.version}, release ${input.release}.` + await inheritReviewDetail(api, open, rows);
    }
    const created = appleResource((await api.request("/v1/appStoreVersions", {
      method: "POST", data: { type: "appStoreVersions", attributes: { platform: input.platform, versionString: input.version, releaseType: input.release }, relationships: { app: relation("apps", app.id) } },
    })).data);
    if (!created) throw new ProviderRequestError(502, "App Store Connect did not return the new version");
    return `Created version ${input.version} of ${input.app} (${input.platform}), release ${input.release}.` + await inheritReviewDetail(api, created, rows);
  }),
  set_metadata: versionAction("write", s => parseReleaseAction("set_metadata", s), async ({ api, input, version }) => {
    const { copyright, ...attributes } = JSON.parse(input.fields!) as Record<string, string>;
    const changed = Object.keys(attributes);
    if (changed.length) {
      const { rows } = await api.listComplete(`${versionPath(version)}/appStoreVersionLocalizations`, { "fields[appStoreVersionLocalizations]": "locale", limit: "200" });
      const existing = rows.find(r => text(r.attributes.locale).toLowerCase() === input.locale!.toLowerCase());
      if (existing) {
        await api.request(`/v1/appStoreVersionLocalizations/${encodeURIComponent(existing.id)}`, { method: "PATCH", data: { type: "appStoreVersionLocalizations", id: existing.id, attributes } });
      } else {
        await api.request("/v1/appStoreVersionLocalizations", { method: "POST", data: { type: "appStoreVersionLocalizations", attributes: { locale: input.locale, ...attributes }, relationships: { appStoreVersion: relation("appStoreVersions", version.id) } } });
      }
    }
    if (copyright) await api.request(versionPath(version), { method: "PATCH", data: { type: "appStoreVersions", id: version.id, attributes: { copyright } } });
    return mbt.ascFormatMetadataSummary(input.app!, input.version!, input.locale!, JSON.stringify(changed), Boolean(copyright));
  }),
  set_build: versionAction("write", s => parseReleaseAction("set_build", s), async ({ api, app, input, version }) => {
    const vState = versionState(version);
    if (!EDITABLE_STATES.has(vState)) throw new ProviderRequestError(409, `Version ${input.version} is ${vState}; its build can no longer change`);
    const build = await namedBuild(api, app.id, input);
    const check = JSON.parse(mbt.ascCheckSetBuildJson(
      input.version!, vState, input.build!, build.attributes.expired === true, text(build.attributes.processingState),
      build.attributes.usesNonExemptEncryption !== null && build.attributes.usesNonExemptEncryption !== undefined,
    )) as { ok: boolean; complianceWarning?: string; status?: number; error?: string };
    if (!check.ok) throw new ProviderRequestError(check.status ?? 409, check.error ?? "Cannot attach build");
    await api.request(versionPath(version), { method: "PATCH", data: { type: "appStoreVersions", id: version.id, relationships: { build: relation("builds", build.id) } } });
    if (appleResource((await api.request(`${versionPath(version)}/relationships/build`)).data)?.id !== build.id) throw new ProviderRequestError(502, "App Store Connect did not attach the build");
    return `Attached build ${input.build} to ${input.app} ${input.version}.${check.complianceWarning ?? ""}`;
  }),
  submit: versionAction("write", appVersion, async ({ api, app, input, version, buildNumber }) => {
    const vState = versionState(version), hasBuild = Boolean(relatedId(version, "build"));
    if (!EDITABLE_STATES.has(vState)) return `Version ${input.version} of ${input.app} is already ${vState}; nothing was submitted.`;
    if (!hasBuild) throw new ProviderRequestError(409, `Version ${input.version} has no build; run set_build first`);
    const open = await openSubmissions(api, app.id, input.platform);
    let submission: AppleResource | undefined = open[0];
    const pre = JSON.parse(mbt.ascPlanSubmitCheckJson(
      input.app!, input.version!, vState, hasBuild, open.length, text(submission?.attributes.state), "[]", version.id,
    )) as { ok: boolean; action?: string; summary?: string; status?: number; error?: string };
    if (!pre.ok) throw new ProviderRequestError(pre.status ?? 409, pre.error ?? "Cannot submit");
    if (pre.action === "noop") return pre.summary!;
    const items = submission ? (await api.listComplete(`/v1/reviewSubmissions/${encodeURIComponent(submission.id)}/items`, { include: "appStoreVersion", limit: "200" })).rows : [];
    const versions = items.flatMap(item => relatedId(item, "appStoreVersion") ?? []);
    const plan = JSON.parse(mbt.ascPlanSubmitCheckJson(
      input.app!, input.version!, vState, hasBuild, open.length, text(submission?.attributes.state), JSON.stringify(versions), version.id,
    )) as { ok: boolean; action?: string; summary?: string; status?: number; error?: string };
    if (!plan.ok) throw new ProviderRequestError(plan.status ?? 409, plan.error ?? "Cannot submit");
    if (plan.action === "resubmit" && submission) {
      const rejected = items.filter(item => text(item.attributes.state) === "REJECTED");
      try {
        for (const item of rejected) await api.request(`/v1/reviewSubmissionItems/${encodeURIComponent(item.id)}`, { method: "PATCH", data: { type: "reviewSubmissionItems", id: item.id, attributes: { resolved: true } } });
        const sent = await patchSubmission(api, submission, { submitted: true });
        return `Resubmitted ${input.app} ${input.version} to App Review with ${rejected.length} rejected item(s) marked resolved; the submission is ${sent || "accepted"}. If App Review asked a question, answer through review_draft and send_review_draft (web session required), or in App Store Connect.`;
      } catch (e) {
        if (!(e instanceof ProviderRequestError)) throw e;
        throw new ProviderRequestError(e.status, `${e.message}. To start over instead, run cancel_submission and then submit`);
      }
    }
    submission ??= appleResource((await api.request("/v1/reviewSubmissions", { method: "POST", data: { type: "reviewSubmissions", attributes: { platform: input.platform }, relationships: { app: relation("apps", app.id) } } })).data);
    if (!submission) throw new ProviderRequestError(502, "App Store Connect did not return the review submission");
    if (!versions.length) {
      await api.request("/v1/reviewSubmissionItems", { method: "POST", data: { type: "reviewSubmissionItems", relationships: { reviewSubmission: relation("reviewSubmissions", submission.id), appStoreVersion: relation("appStoreVersions", version.id) } } });
    }
    const sent = await patchSubmission(api, submission, { submitted: true }), others = items.length - versions.length;
    return `Submitted ${input.app} ${input.version} (build ${buildNumber(version) || "attached"}) for App Review${others > 0 ? ` with ${others} other item(s) of the draft` : ""}; the submission is ${sent || "accepted"}. Approval is Apple's decision; subscribe the channel to the app to hear the outcome.`;
  }),
  cancel_submission: appAction("write", s => parseReleaseAction("cancel_submission", s), async ({ api, app, input }) => {
    const open = await openSubmissions(api, app.id, input.platform);
    if (open.length !== 1) throw new ProviderRequestError(409, open.length ? "More than one review submission is open; cancel the right one in App Store Connect" : `${input.app} has no open review submission`);
    const after = await patchSubmission(api, open[0]!, { canceled: true });
    return `Canceled the ${text(open[0]!.attributes.state)} review submission of ${input.app}; it is now ${after || "canceling"}. The version can be edited and submitted again.`;
  }),
  release: versionAction("write", s => parseReleaseAction("release", s), async ({ api, input, version }) => {
    const state = versionState(version);
    if (state !== "PENDING_DEVELOPER_RELEASE") throw new ProviderRequestError(409, `Version ${input.version} is ${state}; only an approved version waiting for developer release can be released`);
    let rollout = await phasedRelease(api, version);
    if (input.phased) {
      if (!rollout) {
        try {
          rollout = appleResource((await api.request("/v1/appStoreVersionPhasedReleases", { method: "POST", data: { type: "appStoreVersionPhasedReleases", attributes: { phasedReleaseState: "INACTIVE" }, relationships: { appStoreVersion: relation("appStoreVersions", version.id) } } })).data);
        } catch (e) {
          if (!(e instanceof ProviderRequestError)) throw e;
          throw new ProviderRequestError(e.status, /first version/iu.test(e.message) ? `${e.message}. Phased release is only for an update, not the first version of an app` : e.message);
        }
        if (!rollout) throw new ProviderRequestError(502, "App Store Connect did not return the phased release");
      } else if (text(rollout.attributes.phasedReleaseState) !== "INACTIVE") {
        throw new ProviderRequestError(409, `Version ${input.version} already has a phased release (${text(rollout.attributes.phasedReleaseState)}); it cannot be enabled again`);
      }
    }
    await api.request("/v1/appStoreVersionReleaseRequests", { method: "POST", data: { type: "appStoreVersionReleaseRequests", relationships: { appStoreVersion: relation("appStoreVersions", version.id) } } });
    return rollout
      ? `Released ${input.app} ${input.version} to the App Store as a 7-day phased release. Apple publishes it to more users each day. pause_phased_release holds it, resume_phased_release continues it, and complete_phased_release publishes it to everyone. The release itself cannot be undone.`
      : `Released ${input.app} ${input.version} to the App Store; Apple is publishing it. This cannot be undone.`;
  }),
  pause_phased_release: versionAction("write", appVersion, ({ api, input, version }) => movePhasedRelease(api, input, version, "PAUSED")),
  resume_phased_release: versionAction("write", appVersion, ({ api, input, version }) => movePhasedRelease(api, input, version, "ACTIVE")),
  complete_phased_release: versionAction("write", appVersion, ({ api, input, version }) => movePhasedRelease(api, input, version, "COMPLETE")),
  reply_review: {
    effect: "write", requires: ["keyId", "privateKey"], parse: s => parseReleaseAction("reply_review", s),
    async execute({ credentials }, input) {
      await appStoreConnect(credentials).request("/v1/customerReviewResponses", {
        method: "POST", data: { type: "customerReviewResponses", attributes: { responseBody: input.reply }, relationships: { review: relation("customerReviews", input.review!) } },
      });
      return { summary: `Replied to App Store review ${input.review}; Apple publishes the reply after its own check, replacing any earlier one.` };
    },
  },
};
