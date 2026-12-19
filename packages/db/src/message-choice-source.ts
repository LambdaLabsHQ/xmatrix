/** Every choice references one committed input. Undo creates a new version.
 * Presentation-only changes preserve invocation_input_version. */
export function messageChoiceSourceCurrentSql(choice: string): string {
  return `(${choice}.failure_code IS NULL AND ${choice}.source_input_version IS NOT NULL
    AND EXISTS (SELECT 1 FROM data.messages original
      WHERE original.space_id=${choice}.space_id AND original.channel_id=${choice}.channel_id
        AND original.message_id=${choice}.message_id
        AND COALESCE(original.invocation_input_version,original.entity_version)=${choice}.source_input_version
        AND original.body_hash=${choice}.source_body_hash
        AND original.deleted_at IS NULL AND original.recalled_at IS NULL
        AND ((original.author_kind='user' AND original.author_id=${choice}.author_user_id)
          OR (original.author_kind='agent' AND EXISTS (
            SELECT 1 FROM data.instances i JOIN data.run_agent_registrations binding ON binding.run_id=i.run_id
            WHERE i.instance_id=original.author_id AND binding.space_id=original.space_id
              AND binding.owner_user_id=${choice}.author_user_id)))))`;
}

/** Legacy system summons and collaborative Human declarations share one origin. */
export const CURRENT_SUMMON_SQL = `EXISTS (SELECT 1 FROM data.first_message_launch_choices choice
  WHERE choice.space_id=$1 AND choice.channel_id=$2 AND $3='xmatrix-summon:'||choice.message_id
    AND choice.author_user_id=$4 AND choice.choice='start' AND ${messageChoiceSourceCurrentSql("choice")})`;
