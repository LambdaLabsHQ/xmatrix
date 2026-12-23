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

/** Whether a choice is still authorized: before its `xmatrix-summon:<id>`
 * declaration is appended, the first message must still match the evaluated
 * version/hash; once the live declaration is committed, live-typing edits to
 * the first message keep the committed declaration valid while both messages
 * remain live (not deleted, recalled, or fenced by a Channel stop). */
export function messageChoiceSourceActiveSql(choice: string): string {
  return `(${choice}.failure_code IS NULL AND ${choice}.source_input_version IS NOT NULL
    AND EXISTS (SELECT 1 FROM data.messages original
      WHERE original.space_id=${choice}.space_id AND original.channel_id=${choice}.channel_id
        AND original.message_id=${choice}.message_id
        AND original.deleted_at IS NULL AND original.recalled_at IS NULL
        AND ((COALESCE(original.invocation_input_version,original.entity_version)=${choice}.source_input_version
            AND original.body_hash=${choice}.source_body_hash
            AND NOT EXISTS (SELECT 1 FROM data.messages tombstone
              WHERE tombstone.space_id=${choice}.space_id AND tombstone.channel_id=${choice}.channel_id
                AND tombstone.message_id='xmatrix-summon:'||${choice}.message_id
                AND (tombstone.deleted_at IS NOT NULL OR tombstone.recalled_at IS NOT NULL)))
          OR (${choice}.choice='start' AND EXISTS (SELECT 1 FROM data.messages declaration
            WHERE declaration.space_id=${choice}.space_id AND declaration.channel_id=${choice}.channel_id
              AND declaration.message_id='xmatrix-summon:'||${choice}.message_id
              AND declaration.deleted_at IS NULL AND declaration.recalled_at IS NULL)))
        AND ((original.author_kind='user' AND original.author_id=${choice}.author_user_id)
          OR (original.author_kind='agent' AND EXISTS (
            SELECT 1 FROM data.instances i JOIN data.run_agent_registrations binding ON binding.run_id=i.run_id
            WHERE i.instance_id=original.author_id AND binding.space_id=original.space_id
              AND binding.owner_user_id=${choice}.author_user_id)))))`;
}

/** Legacy system summons and collaborative Human declarations share one origin. */
export const CURRENT_SUMMON_SQL = `EXISTS (SELECT 1 FROM data.first_message_launch_choices choice
  WHERE choice.space_id=$1 AND choice.channel_id=$2 AND $3='xmatrix-summon:'||choice.message_id
    AND choice.author_user_id=$4 AND choice.choice='start' AND ${messageChoiceSourceActiveSql("choice")})`;
