import { APP_STORE_CONNECT_ANALYTICS_ACTIONS } from "./actions/app-store-connect-analytics";
import { APP_STORE_CONNECT_IN_APP_PURCHASE_ACTIONS } from "./actions/app-store-connect-in-app-purchases";
import { APP_STORE_CONNECT_LISTING_ACTIONS } from "./actions/app-store-connect-listing";
import { APP_STORE_CONNECT_MEDIA_ACTIONS } from "./actions/app-store-connect-media";
import { APP_STORE_CONNECT_OPERATION_ACTIONS } from "./actions/app-store-connect-operations";
import { APP_STORE_CONNECT_READ_ACTIONS } from "./actions/app-store-connect";
import { APP_STORE_CONNECT_RELEASE_ACTIONS } from "./actions/app-store-connect-release";
import { APP_STORE_CONNECT_SALES_ACTIONS } from "./actions/app-store-connect-sales";
import { APP_STORE_CONNECT_SIGNING_ACTIONS } from "./actions/app-store-connect-signing";
import { APP_STORE_CONNECT_SUBSCRIPTION_ACTIONS } from "./actions/app-store-connect-subscriptions";
import { APP_STORE_CONNECT_TESTFLIGHT_ACTIONS } from "./actions/app-store-connect-testflight";
import { APP_STORE_CONNECT_UPLOAD_ACTIONS } from "./actions/app-store-connect-uploads";
import { APP_STORE_CONNECT_REVIEW_ACTIONS } from "./app-store-connect-review";
import { APP_STORE_CONNECT_REVIEW_SETUP_ACTIONS } from "./app-store-connect-review-setup";
import { APP_STORE_CONNECT_WEB_ACTIONS, appOnly } from "./app-store-connect-web";
import { APP_STORE_CONNECT_WEB_MANAGEMENT_ACTIONS } from "./app-store-connect-web-management";
import { APP_STORE_CONNECT_WEB_RECORD_ACTIONS } from "./app-store-connect-web-records";
import { ProviderRequestError } from "./http";
import type { ConnectorAction } from "./provider";

export const APP_STORE_CONNECT_COMMERCE_ACTIONS: Record<string, ConnectorAction> = {
  commerce_status: {
    effect: "read",
    requires: [],
    parse: appOnly,
    async execute(context, input) {
      if (!context.appleCommerce) throw new ProviderRequestError(503, "Commerce notification status is unavailable");
      return { summary: await context.appleCommerce.status(input.app!) };
    },
  },
};

export const APP_STORE_CONNECT_ACTIONS: Record<string, ConnectorAction> = {
  ...APP_STORE_CONNECT_REVIEW_SETUP_ACTIONS,
  ...APP_STORE_CONNECT_COMMERCE_ACTIONS,
  ...APP_STORE_CONNECT_READ_ACTIONS,
  ...APP_STORE_CONNECT_LISTING_ACTIONS,
  ...APP_STORE_CONNECT_RELEASE_ACTIONS,
  ...APP_STORE_CONNECT_SUBSCRIPTION_ACTIONS,
  ...APP_STORE_CONNECT_IN_APP_PURCHASE_ACTIONS,
  ...APP_STORE_CONNECT_UPLOAD_ACTIONS,
  ...APP_STORE_CONNECT_MEDIA_ACTIONS,
  ...APP_STORE_CONNECT_SIGNING_ACTIONS,
  ...APP_STORE_CONNECT_TESTFLIGHT_ACTIONS,
  ...APP_STORE_CONNECT_ANALYTICS_ACTIONS,
  ...APP_STORE_CONNECT_SALES_ACTIONS,
  ...APP_STORE_CONNECT_WEB_ACTIONS,
  ...APP_STORE_CONNECT_REVIEW_ACTIONS,
  ...APP_STORE_CONNECT_WEB_RECORD_ACTIONS,
  ...APP_STORE_CONNECT_WEB_MANAGEMENT_ACTIONS,
  ...APP_STORE_CONNECT_OPERATION_ACTIONS,
};
