import { SPACE_CONNECTOR } from "@xmatrix/protocol";
import { SPACE_SUBSCRIPTIONS } from "../space-flow-subscription";
import type { ConnectorAction, ConnectorDelivery, ConnectorDeliveryResult, ConnectorProvider } from "./provider";
import { DINGTALK_ACTIONS, GOOGLE_CHAT_ACTIONS, TEAMS_ACTIONS, TELEGRAM_ACTIONS, WECOM_ACTIONS, verifyTelegram } from "./actions/chat-webhooks";
import { APP_STORE_CONNECT_REVIEW_SETUP_ACTIONS } from "./app-store-connect-review-setup";
import { APP_STORE_CONNECT_COMMERCE_ACTIONS } from "./app-store-connect-commerce";
import { APP_STORE_CONNECT_READ_ACTIONS } from "./actions/app-store-connect";
import { APP_STORE_CONNECT_OPERATION_ACTIONS } from "./actions/app-store-connect-operations";
import { APP_STORE_CONNECT_LISTING_ACTIONS } from "./actions/app-store-connect-listing";
import { APP_STORE_CONNECT_MEDIA_ACTIONS } from "./actions/app-store-connect-media";
import { APP_STORE_CONNECT_RELEASE_ACTIONS } from "./actions/app-store-connect-release";
import { APP_STORE_CONNECT_ANALYTICS_ACTIONS } from "./actions/app-store-connect-analytics";
import { APP_STORE_CONNECT_SALES_ACTIONS } from "./actions/app-store-connect-sales";
import { APP_STORE_CONNECT_IN_APP_PURCHASE_ACTIONS } from "./actions/app-store-connect-in-app-purchases";
import { APP_STORE_CONNECT_SUBSCRIPTION_ACTIONS } from "./actions/app-store-connect-subscriptions";
import { APP_STORE_CONNECT_SIGNING_ACTIONS } from "./actions/app-store-connect-signing";
import { APP_STORE_CONNECT_TESTFLIGHT_ACTIONS } from "./actions/app-store-connect-testflight";
import { APP_STORE_CONNECT_UPLOAD_ACTIONS } from "./actions/app-store-connect-uploads";
import { APP_STORE_CONNECT_SUBSCRIPTIONS, verifyAppStoreConnect } from "./app-store-connect-api";
import { receiveAppStoreConnectDelivery } from "./app-store-connect-events";
import { APP_STORE_CONNECT_WEB_ACTIONS } from "./app-store-connect-web";
import { APP_STORE_CONNECT_WEB_MANAGEMENT_ACTIONS } from "./app-store-connect-web-management";
import { APP_STORE_CONNECT_REVIEW_ACTIONS } from "./app-store-connect-review";
import { APP_STORE_CONNECT_WEB_RECORD_ACTIONS } from "./app-store-connect-web-records";
import { BITBUCKET_ACTIONS, verifyBitbucket } from "./actions/bitbucket";
import { DISCORD_ACTIONS, verifyDiscord } from "./actions/discord";
import { FEISHU_ACTIONS } from "./actions/feishu";
import { GITLAB_ACTIONS, verifyGitLab } from "./actions/gitlab";
import { JIRA_ACTIONS, verifyJira } from "./actions/jira";
import { LINEAR_ACTIONS, verifyLinear } from "./actions/linear";
import { NOTION_ACTIONS, verifyNotion } from "./actions/notion";
import { GOOGLE_CALENDAR_ACTIONS, verifyGoogleCalendar } from "./actions/google-calendar";
import { GOOGLE_ACTIONS, verifyGoogle } from "./actions/google";
import { GOOGLE_SEARCH_CONSOLE_ACTIONS, verifyGoogleSearchConsole } from "./actions/google-search-console";
import { BING_WEBMASTER_ACTIONS, verifyBingWebmaster } from "./actions/bing-webmaster";
import { GOOGLE_ADSENSE_ACTIONS, verifyGoogleAdsense } from "./actions/google-adsense";
import { GOOGLE_ADMOB_ACTIONS, verifyGoogleAdmob } from "./actions/google-admob";
import { GOOGLE_ANALYTICS_ACTIONS, verifyGoogleAnalytics } from "./actions/google-analytics";
import { GOOGLE_ADS_ACTIONS, verifyGoogleAds } from "./actions/google-ads";
import { GOOGLE_BUSINESS_PROFILE_ACTIONS, verifyGoogleBusinessProfile } from "./actions/google-business-profile";
import { GOOGLE_PLAY_ACTIONS } from "./actions/google-play";
import { verifyGooglePlay } from "./google-play-api";
import { PAGESPEED_ACTIONS, verifyPageSpeed } from "./actions/pagespeed";
import { GMAIL_ACTIONS, verifyGmail } from "./actions/gmail";
import { GMAIL_SUBSCRIPTIONS } from "./gmail-mailboxes";
import { MAIL_ACTIONS, verifyMail } from "./actions/mail";
import { X_ACTIONS } from "./actions/x";
import { STRIPE_ACTIONS } from "./actions/stripe";
import { OPENCONNECTOR_ACTIONS, verifyOpenConnector } from "./actions/openconnector";
import { YANDEX_WEBMASTER_ACTIONS, verifyYandexWebmaster } from "./actions/yandex-webmaster";
import { PAGERDUTY_ACTIONS, verifyPagerDuty } from "./actions/pagerduty";
import { SENTRY_ACTIONS, verifySentry } from "./actions/sentry";
import { SLACK_ACTIONS, verifySlack } from "./actions/slack";
import { VERCEL_ACTIONS } from "./actions/vercel";
import { CLOUDFLARE_ACTIONS, CLOUDFLARE_SUBSCRIPTIONS, verifyCloudflare } from "./cloudflare-api";
import { receiveCloudflareDelivery } from "./cloudflare-events";
import { GCP_ACTIONS, verifyGcp } from "./gcp-api";
import { receiveGcpDelivery } from "./gcp-events";
import { connectorCommands } from "./connector-commands";
import { verifyFeishu } from "./feishu-api";
import { receiveFeishuDelivery } from "./feishu-events";
import { receiveGitLabDelivery } from "./gitlab-events";
import { receiveJiraDelivery } from "./jira-events";
import { receiveLinearDelivery } from "./linear-events";
import { NETLIFY_ACTIONS, verifyNetlify } from "./netlify-api";
import { receivePagerDutyDelivery } from "./pagerduty-events";
import { receiveSentryDelivery } from "./sentry-events";
import { receiveSlackDelivery } from "./slack-events";
import { receiveVercelDelivery } from "./vercel-events";
import { verifyVercel } from "./vercel-api";
import { verifyStripe } from "./stripe-oauth";
import {
  receiveBitbucketDelivery, receiveBuildkiteDelivery, receiveCircleCiDelivery, receiveGrafanaDelivery,
  receiveNetlifyDelivery, receiveOpsgenieDelivery, receiveStripeDelivery, receiveTelegramDelivery,
} from "./wave2-events";
import { receiveWebhookDelivery } from "./webhook-events";

/* Providers built on the generic platform (connector-platform.md §4): their
   event receiver, if they deliver events, and their outbound actions. */
const PROVIDERS: Record<string, {
  receive?: (delivery: ConnectorDelivery) => Promise<ConnectorDeliveryResult>;
  actions?: Record<string, ConnectorAction>;
  verify?: ConnectorProvider["verify"];
  subscriptions?: ConnectorProvider["subscriptions"];
}> = {
  [SPACE_CONNECTOR.id]: { subscriptions: SPACE_SUBSCRIPTIONS },
  webhook: { receive: receiveWebhookDelivery },
  sentry: { receive: receiveSentryDelivery, actions: SENTRY_ACTIONS, verify: verifySentry },
  linear: { receive: (delivery) => receiveLinearDelivery(delivery), actions: LINEAR_ACTIONS, verify: verifyLinear },
  pagerduty: { receive: receivePagerDutyDelivery, actions: PAGERDUTY_ACTIONS, verify: verifyPagerDuty },
  gitlab: { receive: receiveGitLabDelivery, actions: GITLAB_ACTIONS, verify: verifyGitLab },
  slack: { receive: (delivery) => receiveSlackDelivery(delivery), actions: SLACK_ACTIONS, verify: verifySlack },
  jira: { receive: receiveJiraDelivery, actions: JIRA_ACTIONS, verify: verifyJira },
  vercel: { receive: receiveVercelDelivery, actions: VERCEL_ACTIONS, verify: verifyVercel },
  cloudflare: { receive: receiveCloudflareDelivery, actions: CLOUDFLARE_ACTIONS, verify: verifyCloudflare,
    subscriptions: CLOUDFLARE_SUBSCRIPTIONS },
  gcp: { receive: receiveGcpDelivery, actions: GCP_ACTIONS, verify: verifyGcp },
  appstoreconnect: { receive: (delivery) => receiveAppStoreConnectDelivery(delivery),
    actions: { ...APP_STORE_CONNECT_REVIEW_SETUP_ACTIONS, ...APP_STORE_CONNECT_COMMERCE_ACTIONS, ...APP_STORE_CONNECT_READ_ACTIONS, ...APP_STORE_CONNECT_LISTING_ACTIONS, ...APP_STORE_CONNECT_RELEASE_ACTIONS, ...APP_STORE_CONNECT_SUBSCRIPTION_ACTIONS, ...APP_STORE_CONNECT_IN_APP_PURCHASE_ACTIONS,
      ...APP_STORE_CONNECT_UPLOAD_ACTIONS, ...APP_STORE_CONNECT_MEDIA_ACTIONS, ...APP_STORE_CONNECT_SIGNING_ACTIONS,
      ...APP_STORE_CONNECT_TESTFLIGHT_ACTIONS, ...APP_STORE_CONNECT_ANALYTICS_ACTIONS, ...APP_STORE_CONNECT_SALES_ACTIONS, ...APP_STORE_CONNECT_WEB_ACTIONS, ...APP_STORE_CONNECT_REVIEW_ACTIONS, ...APP_STORE_CONNECT_WEB_RECORD_ACTIONS,
      ...APP_STORE_CONNECT_WEB_MANAGEMENT_ACTIONS, ...APP_STORE_CONNECT_OPERATION_ACTIONS },
    verify: verifyAppStoreConnect, subscriptions: APP_STORE_CONNECT_SUBSCRIPTIONS },
  feishu: { receive: receiveFeishuDelivery, actions: FEISHU_ACTIONS, verify: verifyFeishu },
  discord: { actions: DISCORD_ACTIONS, verify: verifyDiscord },
  notion: { actions: NOTION_ACTIONS, verify: verifyNotion },
  googlecalendar: { actions: GOOGLE_CALENDAR_ACTIONS, verify: verifyGoogleCalendar },
  google: { actions: GOOGLE_ACTIONS, verify: verifyGoogle },
  googlesearchconsole: { actions: GOOGLE_SEARCH_CONSOLE_ACTIONS, verify: verifyGoogleSearchConsole },
  bingwebmaster: { actions: BING_WEBMASTER_ACTIONS, verify: verifyBingWebmaster },
  googleadsense: { actions: GOOGLE_ADSENSE_ACTIONS, verify: verifyGoogleAdsense },
  googleadmob: { actions: GOOGLE_ADMOB_ACTIONS, verify: verifyGoogleAdmob },
  googleanalytics: { actions: GOOGLE_ANALYTICS_ACTIONS, verify: verifyGoogleAnalytics },
  googleads: { actions: GOOGLE_ADS_ACTIONS, verify: verifyGoogleAds },
  googlebusinessprofile: { actions: GOOGLE_BUSINESS_PROFILE_ACTIONS, verify: verifyGoogleBusinessProfile },
  googleplay: { actions: GOOGLE_PLAY_ACTIONS, verify: verifyGooglePlay },
  pagespeed: { actions: PAGESPEED_ACTIONS, verify: verifyPageSpeed },
  gmail: { actions: GMAIL_ACTIONS, verify: verifyGmail, subscriptions: GMAIL_SUBSCRIPTIONS },
  mail: { actions: MAIL_ACTIONS, verify: verifyMail },
  x: { actions: X_ACTIONS },
  bitbucket: { receive: receiveBitbucketDelivery, actions: BITBUCKET_ACTIONS, verify: verifyBitbucket },
  circleci: { receive: receiveCircleCiDelivery },
  buildkite: { receive: receiveBuildkiteDelivery },
  stripe: { receive: (delivery) => receiveStripeDelivery(delivery), actions: STRIPE_ACTIONS, verify: verifyStripe },
  grafana: { receive: receiveGrafanaDelivery },
  opsgenie: { receive: receiveOpsgenieDelivery },
  netlify: { receive: receiveNetlifyDelivery, actions: NETLIFY_ACTIONS, verify: verifyNetlify },
  telegram: { receive: receiveTelegramDelivery, actions: TELEGRAM_ACTIONS, verify: verifyTelegram },
  teams: { actions: TEAMS_ACTIONS },
  googlechat: { actions: GOOGLE_CHAT_ACTIONS },
  dingtalk: { actions: DINGTALK_ACTIONS },
  wecom: { actions: WECOM_ACTIONS },
  openconnector: { actions: OPENCONNECTOR_ACTIONS, verify: verifyOpenConnector },
  yandexwebmaster: { actions: YANDEX_WEBMASTER_ACTIONS, verify: verifyYandexWebmaster },
};

export const PLATFORM_CONNECTOR_PROVIDERS: readonly ConnectorProvider[] = Object.entries(PROVIDERS)
  .map(([id, { receive, actions, verify, subscriptions }]) => ({
    id,
    commands: connectorCommands(id, actions, subscriptions),
    ...(receive ? { events: { receive } } : {}),
    ...(actions ? { actions } : {}),
    ...(verify ? { verify } : {}),
    ...(subscriptions ? { subscriptions } : {}),
  }));
