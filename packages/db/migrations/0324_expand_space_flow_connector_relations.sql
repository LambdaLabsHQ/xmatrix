-- Adopt existing Space Flow subscriptions as ordinary connector sources.
-- Only the legacy Hub writes the old field. The new Hub never consults it,
-- including after unsubscribe. Preserve it for rollback during the rollout.
SET LOCAL lock_timeout = '5s';

DO $$
DECLARE
  source RECORD;
  connection TEXT;
  subscribed TIMESTAMPTZ;
  actor TEXT;
  n INTEGER := 0;
BEGIN
  FOR source IN
    SELECT c.space_id, c.channel_id, c.metadata_json->'spaceFlowSubscription' AS sub
    FROM data.channels c
    WHERE c.mode IN ('open','closed')
      AND c.metadata_json->'spaceFlowSubscription' @> '{"enabled":true,"scope":"open"}'::jsonb
      AND jsonb_typeof(c.metadata_json->'spaceFlowSubscription'->'subscribedByUserId')='string'
      AND jsonb_typeof(c.metadata_json->'spaceFlowSubscription'->'subscribedAt')='string'
    LIMIT 100001
  LOOP
    n := n + 1;
    IF n > 100000 THEN RAISE EXCEPTION 'Space Flow subscription migration exceeds 100000'; END IF;
    actor := source.sub->>'subscribedByUserId';
    IF btrim(actor)='' OR NOT pg_input_is_valid(source.sub->>'subscribedAt', 'timestamptz') THEN
      CONTINUE;
    END IF;
    subscribed := (source.sub->>'subscribedAt')::timestamptz;
    connection := source.space_id || ':space';
    INSERT INTO data.app_connector_connections
      (connection_id,space_id,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,
       capabilities_json,channel_ids_json,created_by,search_rank_sequence,version,created_at,updated_at)
      VALUES (connection,source.space_id,'space','Space','configured','api-token','[]','[]','[]','[]',
        actor,'builtin:'||connection,1,subscribed,subscribed)
      ON CONFLICT (connection_id) DO NOTHING;
    INSERT INTO data.app_source_relations
      (relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,
       version,created_by,created_at,updated_at)
      VALUES (connection||':'||source.channel_id||':repository:space:flows',connection,
        source.space_id,source.channel_id,'repository','space:flows','["updates"]',1,actor,subscribed,subscribed)
      ON CONFLICT (connection_id,channel_id,source_kind,source_ref) DO NOTHING;
  END LOOP;
END $$;
