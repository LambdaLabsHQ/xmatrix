import {
  buildPostgresAdminOverviewQuery,
  postgresAdminOverviewRolledFactsSql,
  postgresAdminOverviewStateQuery,
  postgresAdminOverviewUnrolledFactsSql,
} from "#mbt/runtime_policies";
import { adminActivityGroups } from "./postgres-admin-activity-rollup";

const ROLLED_FACTS = postgresAdminOverviewRolledFactsSql(
  adminActivityGroups(
    "message.sent_at >= $7 AND message.sent_at >= " +
      "((SELECT settled_through FROM rollup_state) + 1)::timestamp AT TIME ZONE 'UTC'",
  ),
);

const UNROLLED_FACTS = postgresAdminOverviewUnrolledFactsSql(adminActivityGroups("true"));

/** Settled days plus the messages sent from `$7` on. */
export const POSTGRES_ADMIN_OVERVIEW_QUERY = buildPostgresAdminOverviewQuery(ROLLED_FACTS);

/** Every message; read only until the shard's first roll-up. */
export const POSTGRES_ADMIN_OVERVIEW_UNROLLED_QUERY = buildPostgresAdminOverviewQuery(UNROLLED_FACTS);

export const POSTGRES_ADMIN_OVERVIEW_STATE_QUERY = postgresAdminOverviewStateQuery();
