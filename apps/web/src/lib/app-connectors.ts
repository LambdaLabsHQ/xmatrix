import {
  APP_CONNECTOR_PROVIDER_MANIFESTS,
  type AppConnectorProviderManifest,
} from "@xmatrix/protocol";

export type AppConnectorManifest = AppConnectorProviderManifest & {
  agentUseCases: string[];
};

const AGENT_USE_CASES: Record<AppConnectorProviderManifest["id"], string[]> = {
  space: ["Follow open Flow activity in this Space."],
  x: [
    "Connect company and personal accounts through separate authorizations.",
    "Read posts and timelines with results visible in the calling Channel.",
    "Publish from an explicitly selected account under the app permission; quote posts require X Enterprise API access.",
  ],
  github: [
    "Dispatch issue triage to a channel-local agent instance.",
    "Keep PR review comments and CI failures attached to the same work session.",
    "Preserve GitHub tokens in secret stores instead of channel text.",
  ],
  webhook: [
    "Route deploy, CI, and monitor notifications into the channel where agents work.",
    "Start a program on a page when an internal system reports an event.",
  ],
  sentry: [
    "Hand a new or regressed error to an agent in the channel that owns the service.",
    "Keep the alert, the fix, and the pull request in one conversation.",
  ],
  linear: [
    "Read a Linear issue's context, then create an issue or comment with the result.",
    "See status changes without leaving the conversation.",
  ],
  pagerduty: [
    "Open the incident conversation the moment PagerDuty triggers.",
    "Let agents gather context while humans acknowledge and resolve.",
  ],
  gitlab: [
    "Read a GitLab issue or merge request's context, then comment with the result.",
    "Hand a failed pipeline to an agent in the same channel.",
  ],
  slack: [
    "Let people stay in Slack while their messages reach the agents' channel.",
    "Bring a Slack thread's context to an agent without copy and paste.",
  ],
  jira: [
    "Pick up Jira issues and comments in the channel where agents work on them.",
  ],
  vercel: [
    "See failed and finished deployments where agents can act on them.",
  ],
  cloudflare: [
    "Wake agents when Cloudflare alerts fire, with Workers logs, deployments, and rollback at hand.",
  ],
  gcp: [
    "Read project cost reports and analyze exported credits/net spend by month, service or SKU.",
    "Investigate Google Cloud alerts using project resources, Cloud Run status, logs and metrics.",
    "Keep GCP credentials in the Space while IAM and the app permission control access.",
  ],
  feishu: [
    "Let people stay in Feishu while their messages reach the agents' channel.",
  ],
  discord: [
    "Post agent results and release notes into a Discord community channel.",
  ],
  notion: [
    "Read an authorized requirements page before writing a plan or results back.",
    "Let agents write findings and plans into Notion pages your team already reads.",
  ],
  google: [
    "Read table ranges and write structured results back as explicit RAW values.",
    "Read app-authorized Google Docs as task context.",
    "Create documents and append plans or results where your team works.",
    "Keep file access limited to documents created by or explicitly opened with xMatrix.",
  ],
  googlesearchconsole: [
    "Pull clicks, impressions, CTR and ranking for every site the connected Google account manages.",
    "Verify site ownership, manage properties and sitemaps, and inspect search performance.",
    "Run a program on a schedule that reports search traffic changes into the channel.",
  ],
  bingwebmaster: [
    "Read Bing clicks, impressions, top queries, top pages and crawl errors next to Search Console.",
    "Submit changed URLs or a sitemap to Bing, or push them to every IndexNow engine at once.",
  ],
  googleadsense: [
    "Read daily AdSense earnings, page views, RPM and viewability by site, ad format, ad unit, country or page.",
    "Check ad units, payments, alerts and policy issues without opening AdSense.",
    "Let a program on a schedule track each site's revenue next to its search traffic.",
  ],
  googleadmob: [
    "Read daily AdMob network and mediation earnings, impressions, eCPM, match rate and show rate by app, ad unit, format, platform or country.",
    "Inspect apps, approval state, ad units and mediation setup without opening AdMob.",
    "Let a program on a schedule track each mobile app's ad revenue next to Play Console and App Store Connect installs.",
  ],
  googleanalytics: [
    "Read sessions, users, key events, and linked Search Console organic clicks/impressions/CTR by landing page, country or device.",
    "Inspect live GA4 Data API metadata and run custom reports alongside Search Console Generative AI metrics.",
  ],
  googleads: [
    "Create paused advertising campaigns, budgets, creatives and targeting, then enable or pause them under the app permission.",
    "Read spend and conversions for the selected advertiser and use them to adjust future campaigns.",
  ],
  googlebusinessprofile: [
    "Read each location's search and Maps views, website clicks, calls and direction requests.",
    "Read new reviews and post a reply once a Space admin allows it in the channel.",
  ],
  googleplay: [
    "Release an Android build from a channel: upload the app bundle, roll it out to internal, closed or production testing and commit.",
    "Manage testers, store listings, subscriptions and base plans, and read reviews and purchases without opening Play Console.",
  ],
  pagespeed: [
    "Run a Lighthouse audit on a page and list its scores, lab metrics and failing SEO and performance checks.",
    "Read real-user Core Web Vitals for a page or origin from the Chrome UX Report.",
  ],
  yandexwebmaster: [
    "Read a site's Yandex quality index, indexed pages, site problems and top queries.",
    "Queue a changed page for Yandex recrawl.",
  ],
  googlecalendar: [
    "Check who is free and find a time before an agent proposes a meeting.",
    "Read today's and this week's events as context for planning and follow-ups.",
    "Add, move or cancel an event once a Space admin allows it in the channel.",
  ],
  gmail: [
    "Find a sign-up or login verification email and open its link without leaving the agent.",
    "Read receipts, alerts and replies from the connected mailbox as task context.",
    "Send an email or reply in a thread, once a Space admin allows it in the channel.",
  ],
  mail: [
    "Connect NetEase, Tencent, Ali enterprise mail, iCloud, Fastmail or other IMAP/SMTP mailboxes with an app password.",
    "Search and read folders as task context; keep Gmail on the Gmail app for OAuth and thread search.",
    "Send or reply from that mailbox once a Space admin allows it in the channel.",
  ],
  appstoreconnect: [
    "Let an agent take an uploaded build to App Review: create the version, write the listing, attach the build and submit.",
    "Hear in the channel when App Review starts, rejects or approves, or when a build finishes processing.",
    "Receive TestFlight tester feedback and crash reports in real time, read crash logs, and drive automated fixes.",
    "Read new App Store reviews and publish replies.",
  ],
  bitbucket: [
    "Follow Bitbucket pull requests and builds alongside agents.",
  ],
  circleci: [
    "Hand a failed CircleCI workflow to an agent in the same channel.",
  ],
  buildkite: [
    "Hand a failed Buildkite build to an agent in the same channel.",
  ],
  stripe: [
    "Route failed payments and disputes to the channel that handles them.",
  ],
  grafana: [
    "Open the conversation when a Grafana alert fires, and close the loop when it resolves.",
  ],
  opsgenie: [
    "Open the incident conversation when Opsgenie creates an alert.",
  ],
  netlify: [
    "See failed and finished Netlify deploys where agents can act on them.",
  ],
  telegram: [
    "Let people stay in Telegram while their messages reach the agents' channel.",
  ],
  teams: [
    "Post agent results into the Microsoft Teams channel people already watch.",
  ],
  googlechat: [
    "Post agent results into a Google Chat space.",
  ],
  dingtalk: [
    "Post agent results into a DingTalk group.",
  ],
  openconnector: [
    "Reach the long tail of SaaS actions through your own OpenConnector runtime.",
    "Give agents one policy-governed tool for thousands of provider actions.",
  ],
  wecom: [
    "Post agent results into a WeCom group.",
  ],
};

export const APP_CONNECTORS: AppConnectorManifest[] = APP_CONNECTOR_PROVIDER_MANIFESTS.map((connector) => ({
  ...connector,
  agentUseCases: AGENT_USE_CASES[connector.id],
}));

/* The Apps list puts what asks for the reader's hand first, then what already
   works, then what could still be connected; names run alphabetically inside
   each group so an app is found where its name says. */
export function orderConnectorsForList<T extends Pick<AppConnectorProviderManifest, "id" | "name" | "status">>(
  connectors: readonly T[],
  connections: readonly { providerId: string; status: string }[],
): T[] {
  const statusByProvider = new Map(connections.map((connection) => [connection.providerId, connection.status]));
  const group = (connector: T) => {
    const status = statusByProvider.get(connector.id);
    if (status === "error") return 0;
    if (status === "configured") return 1;
    if (status) return 2;
    return connector.status === "available" ? 3 : 4;
  };
  return [...connectors].sort((left, right) => group(left) - group(right)
    || left.name.localeCompare(right.name, "en", { sensitivity: "base" }));
}

/* Apps nobody has connected yet are found by what they do, so inside "Not
   connected" the list names their category once as a subheading instead of a
   line under every row. */
const CONNECTOR_CATEGORIES: { title: string; kinds: AppConnectorProviderManifest["kind"][] }[] = [
  { title: "Code & CI", kinds: ["code-host", "ci"] },
  { title: "Chat", kinds: ["chat"] },
  { title: "Issues & incidents", kinds: ["issue-tracker", "incident"] },
  { title: "Ship & deploy", kinds: ["deploy"] },
  { title: "Analytics & monitoring", kinds: ["observability"] },
  { title: "Docs & mail", kinds: ["docs"] },
  { title: "More", kinds: ["billing", "gateway", "webhook"] },
];

export interface ConnectorListGroup<T> {
  title: string;
  connectors: T[];
  /** The same rows split by what the apps do, each under its own subheading. */
  categories?: { title: string; connectors: T[] }[];
}

/**
 * The Apps list's sections, one per connection state in `orderConnectorsForList`
 * order: what needs the reader's hand, what works, what was disconnected, what
 * could still be connected (split by category), then what is not available
 * yet. Empty sections and categories are left out.
 */
export function groupConnectorsForList<T extends Pick<AppConnectorProviderManifest, "id" | "name" | "status" | "kind">>(
  connectors: readonly T[],
  connections: readonly { providerId: string; status: string }[],
): ConnectorListGroup<T>[] {
  const statusByProvider = new Map(connections.map((connection) => [connection.providerId, connection.status]));
  const ordered = orderConnectorsForList(connectors, connections);
  const pick = (test: (connector: T, status: string | undefined) => boolean) =>
    ordered.filter((connector) => test(connector, statusByProvider.get(connector.id)));
  const unconnected = pick((connector, status) => !status && connector.status === "available");
  return [
    { title: "Needs attention", connectors: pick((_, status) => status === "error") },
    { title: "Connected", connectors: pick((_, status) => status === "configured") },
    { title: "Disconnected", connectors: pick((_, status) => Boolean(status) && status !== "error" && status !== "configured") },
    {
      title: "Not connected", connectors: unconnected,
      categories: CONNECTOR_CATEGORIES.map(({ title, kinds }) => ({
        title, connectors: unconnected.filter((connector) => kinds.includes(connector.kind)),
      })).filter((category) => category.connectors.length > 0),
    },
    { title: "Coming soon", connectors: pick((connector, status) => !status && connector.status !== "available") },
  ].filter((group) => group.connectors.length > 0);
}
