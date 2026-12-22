import { commandFields } from "./command-fields.js";
import { ControlError, defineControlError } from "./control-error.js";

export const AppControlError = defineControlError("AppControlError", ControlError);
export type AppControlError = InstanceType<typeof AppControlError>;

/** The App authority's request field readers, shared with the Hub's App policy routes. */
export const appRequestFields = commandFields((field) =>
  new AppControlError("invalid_app_request", 400, `${field} is invalid`));

/** A Slack workspace connected here is already another Space's. */
export const SLACK_WORKSPACE_TAKEN = "workspace_connected_elsewhere";

/**
 * Joins `connection` and `credential` to OAuth binding `binding` while the
 * binding still holds its workspace: its credential version is current and
 * its connection is not disconnected (a failed check keeps the hold).
 */
export const SLACK_WORKSPACE_HELD_SQL = (binding: string, connection: string, credential: string) =>
  `${connection}.connection_id=${binding}.connection_id AND ${connection}.space_id=${binding}.space_id
      AND ${connection}.provider_id=${binding}.provider_id AND ${connection}.status<>'disconnected'
    JOIN data.app_connector_credentials ${credential} ON ${credential}.connection_id=${binding}.connection_id
      AND ${credential}.space_id=${binding}.space_id AND ${credential}.version=${binding}.credential_version`;

/**
 * Binding `binding` speaks for its Slack workspace: its Space holds the
 * workspace's claim (claimSlackWorkspace) and, when `eventAt` is given, held it
 * by then, so content from before an uninstall never reaches a later claimant.
 */
export const SLACK_WORKSPACE_OWNED_SQL = (binding: string, eventAt?: string) => `EXISTS (SELECT 1
    FROM data.app_slack_workspace_claims w WHERE w.app_client_id=${binding}.app_client_id
      AND w.installation_id=${binding}.installation_id AND w.space_id=${binding}.space_id${eventAt
        ? ` AND ${eventAt} IS NOT NULL AND w.claimed_at<=${eventAt}` : ""})`;
