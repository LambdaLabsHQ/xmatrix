import { appStoreConnectEventCard, sha256Hex, type EventCard } from "@xmatrix/protocol";
import { appStoreConnect, appleResource, relatedId } from "./app-store-connect-api";
import { createSignedJsonReceiver } from "./delivery-proof";
import { connectorEvent, excerpt, oneLine, record, text } from "./event-format";
import { isPublicHttpsUrl } from "./http";

/*
 * App Store Connect webhooks: `x-apple-signature: hmacsha256=<hex>` is the
 * HMAC-SHA256 of the body with the webhook's secret. A payload names the
 * version, build upload or feedback that changed and never the app, and Apple
 * keeps one webhook per app, so the app is the `app` query parameter of the
 * URL the webhook was registered with (`id` is its App Store Connect id, for
 * the link). Without it the event reaches Channels subscribed to `*`.
 */

const BUNDLE = /^[a-z0-9][a-z0-9.-]{0,154}$/u;
const STATE = /^[A-Z][A-Z0-9_]{0,63}$/u;
const FEEDBACK_ID = /^[A-Za-z0-9._-]{1,128}$/u;
const FEEDBACK_ENRICH_TIMEOUT_MS = 4_000;

/* What a state means for whoever is waiting on it; unknown states are shown as Apple names them. */
const VERSION_NOTES: Record<string, string> = {
  WAITING_FOR_REVIEW: "submitted; waiting for App Review",
  IN_REVIEW: "App Review started",
  REJECTED: "App Review rejected it; review_messages reads why",
  METADATA_REJECTED: "App Review rejected the listing; the build can stay, and review_messages reads why",
  INVALID_BINARY: "Apple refused the build; upload a new one",
  DEVELOPER_REJECTED: "withdrawn from review",
  PENDING_DEVELOPER_RELEASE: "approved; waiting for you to release it",
  PENDING_APPLE_RELEASE: "approved; Apple releases it on its date",
  PROCESSING_FOR_DISTRIBUTION: "approved; being published",
  READY_FOR_DISTRIBUTION: "live on the App Store",
  READY_FOR_SALE: "live on the App Store",
  WAITING_FOR_EXPORT_COMPLIANCE: "waiting for export compliance answers",
};

const state = (value: unknown) => STATE.test(text(value)) ? text(value) : "";

interface FeedbackContext {
  build: string;
  device: string;
  os: string;
  comment: string;
  screenshots: string[];
}

/**
 * Best-effort, bounded, PII-free enrichment for a TestFlight feedback webhook:
 * fetches build, device, OS, comment and (for screenshots) signed image links
 * without ever requesting tester email or name. Fails open so webhook delivery
 * never stalls or drops if Apple's read API is unavailable.
 */
async function fetchFeedbackContext(
  credentials: Readonly<Record<string, string>>,
  feedbackKind: "crash" | "screenshot",
  feedbackId: string,
): Promise<FeedbackContext | undefined> {
  if (!feedbackId || !credentials.keyId?.trim() || !credentials.privateKey?.trim()) return undefined;
  const resourceType = feedbackKind === "crash" ? "betaFeedbackCrashSubmissions" : "betaFeedbackScreenshotSubmissions";
  const fields = `createdDate,comment,deviceModel,osVersion,appPlatform,build${feedbackKind === "screenshot" ? ",screenshots" : ""}`;
  try {
    const response = await appStoreConnect(credentials).request(`/v1/${resourceType}/${encodeURIComponent(feedbackId)}`, {
      query: { include: "build", [`fields[${resourceType}]`]: fields, "fields[builds]": "version" },
      timeoutMs: FEEDBACK_ENRICH_TIMEOUT_MS,
    });
    const row = appleResource(response.data);
    if (!row) return undefined;
    const included = (Array.isArray(response.included) ? response.included : []).flatMap((item) => appleResource(item) ?? []);
    const buildId = relatedId(row, "build");
    const buildRow = buildId ? included.find((item) => item.type === "builds" && item.id === buildId) : undefined;
    const screenshots = feedbackKind === "screenshot" && Array.isArray(row.attributes.screenshots)
      ? row.attributes.screenshots.map(record).map((image) => text(image.url))
        .filter((raw) => URL.canParse(raw) && isPublicHttpsUrl(new URL(raw)) && !/\s/u.test(raw)).slice(0, 5)
      : [];
    return {
      build: oneLine(text(buildRow?.attributes.version), 64),
      device: oneLine(text(row.attributes.deviceModel), 64),
      os: oneLine([text(row.attributes.appPlatform), text(row.attributes.osVersion)].filter(Boolean).join(" "), 64),
      comment: text(row.attributes.comment),
      screenshots,
    };
  } catch {
    return undefined;
  }
}

export const receiveAppStoreConnectDelivery = createSignedJsonReceiver({
  name: "App Store Connect", secretField: "webhookSecret", proof: { header: "x-apple-signature", prefix: "hmacsha256=" },
}, async (delivery, payload) => {
  const data = record(payload.data);
  const type = text(data.type);
  const attributes = record(data.attributes);
  const relationships = record(data.relationships);
  const named = (delivery.url.searchParams.get("app") ?? "").trim().toLowerCase();
  const app = BUNDLE.test(named) ? named : "";
  const appId = delivery.url.searchParams.get("id") ?? "";
  const hasAppId = /^\d{1,20}$/u.test(appId);
  const url = hasAppId ? `https://appstoreconnect.apple.com/apps/${appId}/distribution` : undefined;
  const id = /^[A-Za-z0-9._:-]{1,120}$/u.test(text(data.id)) ? text(data.id)
    : `sha256:${(await sha256Hex(`${app}\0${delivery.rawBody}`)).slice(0, 40)}`;
  const event = (
    feature: string,
    title: string,
    details: (string | undefined)[] = [],
    card?: EventCard,
    options?: { url?: string; summary?: string; data?: Record<string, unknown> },
  ) => {
    const eventUrl = options?.url !== undefined ? options.url : url;
    const summary = options?.summary ?? `${app || "App Store Connect"}: ${title}`;
    return {
      ok: true as const,
      events: [connectorEvent({
        eventId: `appstoreconnect:${id}`,
        sourceRef: `appstoreconnect:${app || "*"}`,
        feature,
        summary,
        provider: `App Store Connect · ${app || "app"}`,
        title,
        url: eventUrl,
        details,
        ...(options?.data ? { data: options.data } : {}),
        ...(card ? { card } : {}),
      })],
    };
  };
  if (type === "appStoreVersionAppVersionStateUpdated") {
    const next = state(attributes.newValue), previous = state(attributes.oldValue);
    if (!next) return { ok: true, events: [] };
    const title = `Version state ${previous ? `${previous} → ` : ""}${next}`;
    const summary = `${app || "App Store Connect"}: ${title}`;
    return event("version", title, [VERSION_NOTES[next]],
      appStoreConnectEventCard({ kind: "version", ...(app ? { app } : {}), ...(previous ? { previous } : {}), next, ...(url ? { url } : {}) }),
      { data: { summary, ...(url ? { url } : {}), app, previous, next } });
  }
  if (type === "buildUploadStateUpdated") {
    const next = state(attributes.newState);
    if (!next) return { ok: true, events: [] };
    const title = `Build upload ${next}`;
    const summary = `${app || "App Store Connect"}: ${title}`;
    return event("build", title, [next === "COMPLETE" ? "The build is processed and can be attached to a version."
      : next === "FAILED" ? "Apple could not process the upload; read the reason in App Store Connect." : undefined],
      appStoreConnectEventCard({ kind: "build", ...(app ? { app } : {}), next, ...(url ? { url } : {}) }),
      { data: { summary, ...(url ? { url } : {}), app, next } });
  }
  if (type === "buildBetaDetailExternalBuildStateUpdated") {
    const next = state(attributes.newExternalBuildState), previous = state(attributes.oldExternalBuildState);
    if (!next) return { ok: true, events: [] };
    const title = `TestFlight external build state ${previous ? `${previous} → ` : ""}${next}`;
    const summary = `${app || "App Store Connect"}: ${title}`;
    return event("beta", title, [],
      appStoreConnectEventCard({ kind: "beta", ...(app ? { app } : {}), ...(previous ? { previous } : {}), next, ...(url ? { url } : {}) }),
      { data: { summary, ...(url ? { url } : {}), app, previous, next } });
  }
  if (type === "betaFeedbackScreenshotSubmissionCreated" || type === "betaFeedbackCrashSubmissionCreated") {
    const feedbackKind = type === "betaFeedbackCrashSubmissionCreated" ? "crash" : "screenshot";
    const instanceId = text(record(record(relationships.instance).data).id);
    const feedbackId = FEEDBACK_ID.test(instanceId) ? instanceId : "";
    const feedbackUrl = hasAppId
      ? `https://appstoreconnect.apple.com/apps/${appId}/testflight/${feedbackKind === "crash" ? "crashes" : "screenshots"}`
      : undefined;
    const context = await fetchFeedbackContext(delivery.credentials, feedbackKind, feedbackId);
    const title = feedbackKind === "crash" ? "TestFlight crash report" : "TestFlight screenshot feedback received";
    const contextTags = [
      context?.build ? `build ${context.build}` : "",
      context?.device ?? "",
      context?.os ?? "",
    ].filter(Boolean);
    const shortComment = context?.comment ? oneLine(context.comment, 280) : "";
    const summary = oneLine(
      `${app || "App Store Connect"}: ${title}`
        + (contextTags.length ? ` (${contextTags.join(", ")})` : feedbackId ? ` (${feedbackId})` : "")
        + (shortComment ? ` — ${shortComment}` : ""),
      200,
    );
    const metaLine = [
      feedbackId ? `Feedback ID: \`${feedbackId}\`` : "",
      context?.build ? `Build: ${context.build}` : "",
      context?.device ? `Device: ${context.device}` : "",
      context?.os ? `OS: ${context.os}` : "",
    ].filter(Boolean).join(" · ");
    const details = [
      metaLine || undefined,
      context?.comment ? excerpt(context.comment, 600) : undefined,
      ...(context?.screenshots ?? []).map((imageUrl) => `Screenshot: ${imageUrl}`),
      feedbackKind === "crash" && feedbackId ? `Crash log action: appstoreconnect crash_log ${feedbackId}` : undefined,
    ];
    return event(
      "feedback",
      title,
      details,
      appStoreConnectEventCard({
        kind: "feedback",
        ...(app ? { app } : {}),
        feedbackKind,
        ...(feedbackId ? { feedbackId } : {}),
        ...(context?.build ? { build: context.build } : {}),
        ...(context?.device ? { device: context.device } : {}),
        ...(context?.os ? { os: context.os } : {}),
        ...(shortComment ? { comment: shortComment } : {}),
        ...(context?.screenshots.length ? { screenshotCount: context.screenshots.length } : {}),
        ...(feedbackUrl ? { url: feedbackUrl } : {}),
      }),
      {
        ...(feedbackUrl ? { url: feedbackUrl } : { url: undefined }),
        summary,
        data: {
          summary,
          ...(feedbackUrl ? { url: feedbackUrl } : {}),
          feedbackKind,
          feedbackId,
          app,
          build: context?.build ?? "",
          device: context?.device ?? "",
          os: context?.os ?? "",
          comment: context?.comment ? oneLine(context.comment, 500) : "",
        },
      },
    );
  }
  /* Pings and event types no Channel can subscribe to are acknowledged and dropped. */
  return { ok: true, events: [] };
});
