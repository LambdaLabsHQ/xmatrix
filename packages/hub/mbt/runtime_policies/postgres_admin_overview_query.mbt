///|
#export_name("postgresAdminOverviewRolledFactsSql")
pub fn postgres_admin_overview_rolled_facts_sql(
  activityGroupsSql : String,
) -> String {
  "rollup_state AS (\n" +
  "  SELECT settled_through FROM data.admin_activity_rollup WHERE singleton AND settled_through IS NOT NULL\n" +
  "),\n" +
  "facts AS MATERIALIZED (\n" +
  "  SELECT space_id, day, author_kind, user_id, messages, own_messages, last_sent_at\n" +
  "    FROM data.admin_activity_days WHERE day <= (SELECT settled_through FROM rollup_state)\n" +
  "  UNION ALL\n" +
  "  " +
  activityGroupsSql +
  "\n)"
}

///|
#export_name("postgresAdminOverviewUnrolledFactsSql")
pub fn postgres_admin_overview_unrolled_facts_sql(
  activityGroupsSql : String,
) -> String {
  "rollup_state AS (SELECT NULL::date AS settled_through),\n" +
  "facts AS MATERIALIZED (" +
  activityGroupsSql +
  ")"
}

///|
#export_name("buildPostgresAdminOverviewQuery")
pub fn build_postgres_admin_overview_query(facts : String) -> String {
  "WITH " +
  facts +
  ",\n" +
  "totals AS (\n" +
  "WITH space_totals AS (\n" +
  "          SELECT COUNT(*) AS spaces FROM data.spaces\n" +
  "        ), channel_totals AS (\n" +
  "          SELECT COUNT(*) AS channels,\n" +
  "            COUNT(*) AS active_channels FROM data.channels\n" +
  "        ), message_totals AS (\n" +
  "          SELECT COALESCE(SUM(messages), 0) AS messages,\n" +
  "            COALESCE(SUM(messages) FILTER (WHERE day >= $2::date - 6), 0) AS messages_last_7d,\n" +
  "            COALESCE(SUM(messages) FILTER (WHERE author_kind = 'user'), 0) AS human_messages,\n" +
  "            COALESCE(SUM(messages) FILTER (WHERE author_kind = 'agent'), 0) AS agent_messages\n" +
  "           FROM facts\n" +
  "        ), run_totals AS (\n" +
  "          SELECT COUNT(*) AS runs,\n" +
  "            COUNT(*) FILTER (WHERE status IN ('starting', 'running')) AS active_runs FROM data.runs\n" +
  "        )\n" +
  "        SELECT space_totals.*, channel_totals.*, message_totals.*,\n" +
  "          (SELECT COUNT(*) FROM data.messages WHERE container_kind = 'channel' AND deleted_at IS NULL AND sent_at >= $1) AS messages_last_24h,\n" +
  "          (SELECT COUNT(*) FROM data.space_agent_registrations) AS agent_registrations,\n" +
  "          run_totals.*, (SELECT COUNT(*) FROM data.instances) AS agent_instances,\n" +
  "          (SELECT COALESCE(SUM(logical_bytes), 0) FROM data.space_storage_usage) AS storage_logical_bytes\n" +
  "        FROM space_totals CROSS JOIN channel_totals CROSS JOIN message_totals\n" +
  "        CROSS JOIN run_totals\n" +
  "),\n" +
  "spaces AS (\n" +
  "WITH member_counts AS (\n" +
  "          SELECT space_id, COUNT(*) AS members FROM data.space_members GROUP BY space_id\n" +
  "        ), channel_counts AS (\n" +
  "          SELECT space_id, COUNT(*) AS channels,\n" +
  "            COUNT(*) AS active_channels\n" +
  "           FROM data.channels GROUP BY space_id\n" +
  "        ), agent_counts AS (\n" +
  "          SELECT space_id, COUNT(*) AS agent_registrations FROM data.space_agent_registrations GROUP BY space_id\n" +
  "        ), message_counts AS (\n" +
  "          SELECT space_id, SUM(messages) AS messages,\n" +
  "            SUM(messages) FILTER (WHERE day >= $2::date - 6) AS messages_last_7d,\n" +
  "            MAX(last_sent_at) AS last_message_at\n" +
  "           FROM facts GROUP BY space_id\n" +
  "        )\n" +
  "       SELECT s.space_id AS id, s.name, s.owner_user_id,\n" +
  "        COALESCE(member_counts.members, 0) AS members,\n" +
  "        COALESCE(channel_counts.channels, 0) AS channels,\n" +
  "        COALESCE(channel_counts.active_channels, 0) AS active_channels,\n" +
  "        COALESCE(agent_counts.agent_registrations, 0) AS agent_registrations,\n" +
  "        COALESCE(message_counts.messages, 0) AS messages,\n" +
  "        COALESCE(message_counts.messages_last_7d, 0) AS messages_last_7d,\n" +
  "        s.created_at, message_counts.last_message_at\n" +
  "       FROM data.spaces s LEFT JOIN member_counts USING (space_id)\n" +
  "       LEFT JOIN channel_counts USING (space_id) LEFT JOIN agent_counts USING (space_id)\n" +
  "       LEFT JOIN message_counts USING (space_id)\n" +
  "       ORDER BY s.created_at DESC, s.space_id LIMIT $3\n" +
  "),\n" +
  "users AS (\n" +
  "WITH membership_users AS (\n" +
  "          SELECT user_id, MIN(email) AS email, COUNT(*) AS spaces,\n" +
  "            COUNT(*) FILTER (WHERE role = 'owner') AS owned_spaces,\n" +
  "            MIN(created_at) AS first_seen_at FROM data.space_members GROUP BY user_id\n" +
  "        ), agent_counts AS (\n" +
  "          SELECT owner_user_id AS user_id, COUNT(*) AS agent_registrations\n" +
  "           FROM data.space_agent_registrations GROUP BY owner_user_id\n" +
  "        ), message_counts AS (\n" +
  "          SELECT user_id, COALESCE(SUM(messages) FILTER (WHERE author_kind = 'user'), 0) AS messages,\n" +
  "            MAX(last_sent_at) AS last_message_at\n" +
  "           FROM facts WHERE author_kind IN ('user', 'agent') AND user_id <> '' GROUP BY user_id\n" +
  "        )\n" +
  "       SELECT membership_users.*, COALESCE(agent_counts.agent_registrations, 0) AS agent_registrations,\n" +
  "        COALESCE(message_counts.messages, 0) AS messages, message_counts.last_message_at,\n" +
  "        COUNT(*) OVER () AS total_count\n" +
  "       FROM membership_users LEFT JOIN agent_counts USING (user_id)\n" +
  "       LEFT JOIN message_counts USING (user_id)\n" +
  "       ORDER BY spaces DESC, first_seen_at, user_id\n" +
  "       LIMIT 10000\n" +
  "),\n" +
  "user_days AS (\n" +
  "SELECT user_id,\n" +
  "        array_agg(DISTINCT day - DATE '1970-01-01' ORDER BY day - DATE '1970-01-01') AS days,\n" +
  "        COUNT(*) OVER () AS total_count\n" +
  "       FROM facts WHERE own_messages > 0 AND day >= $4::date - 29 AND day <= $5::date\n" +
  "       GROUP BY user_id ORDER BY user_id\n" +
  "       LIMIT 10000\n" +
  "),\n" +
  "activity AS (\n" +
  "WITH daily_counts AS (\n" +
  "        SELECT day, SUM(messages) AS messages,\n" +
  "          SUM(messages) FILTER (WHERE author_kind = 'user') AS human_messages,\n" +
  "          SUM(messages) FILTER (WHERE author_kind = 'agent') AS agent_messages,\n" +
  "          SUM(own_messages) AS own_messages,\n" +
  "          COUNT(DISTINCT space_id) FILTER (WHERE own_messages > 0) AS active_spaces\n" +
  "         FROM facts WHERE day >= $4::date AND day <= $5::date\n" +
  "         GROUP BY day\n" +
  "       ), daily_runs AS (\n" +
  "        SELECT (created_at AT TIME ZONE 'UTC')::date AS day, COUNT(*) AS runs_started\n" +
  "         FROM data.runs\n" +
  "         WHERE created_at >= $4::date::timestamp AT TIME ZONE 'UTC'\n" +
  "           AND created_at < ($5::date + 1)::timestamp AT TIME ZONE 'UTC'\n" +
  "         GROUP BY 1\n" +
  "       )\n" +
  "       SELECT to_char(days.day, 'YYYY-MM-DD') AS day,\n" +
  "         COALESCE(daily_counts.messages, 0) AS messages,\n" +
  "         COALESCE(daily_counts.human_messages, 0) AS human_messages,\n" +
  "         COALESCE(daily_counts.agent_messages, 0) AS agent_messages,\n" +
  "         COALESCE(daily_counts.own_messages, 0) AS own_messages,\n" +
  "         COALESCE(daily_counts.active_spaces, 0) AS active_spaces,\n" +
  "         COALESCE(daily_runs.runs_started, 0) AS runs_started\n" +
  "        FROM (SELECT series::date AS day\n" +
  "          FROM generate_series($4::date::timestamp, $5::date::timestamp, interval '1 day') AS series) AS days\n" +
  "        LEFT JOIN daily_counts USING (day) LEFT JOIN daily_runs USING (day) ORDER BY days.day\n" +
  "),\n" +
  "storage AS (\n" +
  "SELECT category, SUM(logical_rows) AS rows, SUM(logical_bytes) AS logical_bytes,\n" +
  "        MAX(updated_at) AS updated_at FROM data.space_storage_usage\n" +
  "       GROUP BY category ORDER BY logical_bytes DESC, category\n" +
  "       LIMIT 1001\n" +
  "),\n" +
  "machines AS (\n" +
  "SELECT owner_user_id, MIN(owner_email) AS email, COUNT(*) AS machines,\n" +
  "        COUNT(*) FILTER (WHERE status = 'online') AS online_machines,\n" +
  "        COUNT(*) OVER () AS total_count\n" +
  "       FROM data.machine_daemons WHERE $6::boolean GROUP BY owner_user_id ORDER BY owner_user_id\n" +
  "       LIMIT 10000\n" +
  ")\n" +
  "SELECT\n" +
  "  (SELECT settled_through FROM rollup_state) AS settled_through,\n" +
  "  COALESCE((SELECT json_agg(totals) FROM totals), '[]'::json) AS totals,\n" +
  "  COALESCE((SELECT json_agg(spaces ORDER BY created_at DESC, id) FROM spaces), '[]'::json) AS spaces,\n" +
  "  COALESCE((SELECT json_agg(users ORDER BY spaces DESC, first_seen_at, user_id) FROM users), '[]'::json) AS users,\n" +
  "  COALESCE((SELECT json_agg(user_days ORDER BY user_id) FROM user_days), '[]'::json) AS user_days,\n" +
  "  COALESCE((SELECT json_agg(activity ORDER BY day) FROM activity), '[]'::json) AS activity,\n" +
  "  COALESCE((SELECT json_agg(storage ORDER BY logical_bytes DESC, category) FROM storage), '[]'::json) AS storage,\n" +
  "  COALESCE((SELECT json_agg(machine_row ORDER BY owner_user_id) FROM machines machine_row), '[]'::json) AS machines"
}

///|
#export_name("postgresAdminOverviewStateQuery")
pub fn postgres_admin_overview_state_query() -> String {
  "SELECT settled_through\n  FROM data.admin_activity_rollup WHERE singleton"
}
