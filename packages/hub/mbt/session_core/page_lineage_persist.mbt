///|
/// Page Session: Identity/hashing primitives, CRDT lineage verification,
/// persistence sizing/chunking planner, and cold-wake restoration planners.

///|
pub const AGENT_REST_MS : Int = 86400000

///|
pub const AGENT_RENEW_MS : Int = 15000

///|
pub const AGENT_PRESENT_MS : Int = 30000

///|
pub const MAX_SEEN_CO_WRITERS : Int = 64

///|
/// Canonical principal key `"{kind}:{id}"`.
#export_name("pagePrincipalKey")
pub fn page_principal_key(kind : String, id : String) -> String {
  kind + ":" + id
}

///|
/// Identifies one live co-writer Run across socket reconnects (returns `""` when not a trackable agent run).
#export_name("pageCoWriterRunKey")
pub fn page_co_writer_run_key(
  kind : String,
  id : String,
  has_run_proof : Bool,
  run_id : String,
  execution_key : String,
  has_conversation_id : Bool,
  conversation_id : String,
) -> String {
  if kind != "agent" {
    return ""
  }
  if has_run_proof {
    return id + ":" + run_id + ":" + execution_key
  }
  if has_conversation_id && conversation_id.length() > 0 {
    return id + ":" + conversation_id
  }
  ""
}

///|
fn u32_to_lower_hex(v : UInt) -> String {
  if v == 0U {
    return "0"
  }
  let digits = "0123456789abcdef"
  let buf : Array[Int] = []
  let mut n = v
  while n > 0U {
    let d = (n & 0xFU).reinterpret_as_int()
    buf.push(cu_at(digits, d))
    n = n >> 4
  }
  let sb = StringBuilder()
  for i = buf.length() - 1; i >= 0; i = i - 1 {
    sb.write_char(Int::unsafe_to_char(buf[i]))
  }
  sb.to_string()
}

///|
/// Fast synchronous fingerprint of canonical page markdown for reconnect change detection.
/// Matches `page-session.ts` `markdownFingerprint` bit-for-bit.
#export_name("pageMarkdownFingerprint")
pub fn page_markdown_fingerprint(text : String) -> String {
  let mut h1 : UInt = 0x811c9dc5U
  let mut h2 : UInt = 0x01000193U
  let len = text.length()
  for i = 0; i < len; i = i + 1 {
    let code = cu_at(text, i)
    h1 = (h1 ^ code.reinterpret_as_uint()) * 0x01000193U
    h2 = (h2 ^ (code + i).reinterpret_as_uint()) * 0x85ebca6bU
  }
  len.to_string() + ":" + u32_to_lower_hex(h1) + ":" + u32_to_lower_hex(h2)
}

///|
/// Stable 31-bit awareness client id for an Agent (`(hash & 0x3fffffff) | 0x40000000`).
/// Matches `page-session.ts` `agentClientId` bit-for-bit including surrogate pairs.
#export_name("pageAgentClientId")
pub fn page_agent_client_id(key : String) -> Int {
  let mut hash : UInt = 2166136261U
  let len = key.length()
  let mut i = 0
  while i < len {
    let cu = cu_at(key, i)
    hash = (hash ^ cu.reinterpret_as_uint()) * 16777619U
    if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo = cu_at(key, i + 1)
      if lo >= 0xDC00 && lo <= 0xDFFF {
        i = i + 2
        continue
      }
    }
    i = i + 1
  }
  ((hash & 0x3FFFFFFFU) | 0x40000000U).reinterpret_as_int()
}

///|
fn sv_has_positive_clock(sv : Map[Int64, Int64]) -> Bool {
  for _, clock in sv {
    if clock > 0L {
      return true
    }
  }
  false
}

///|
fn sv_shares_client(
  client_sv : Map[Int64, Int64],
  server_sv : Map[Int64, Int64],
) -> Bool {
  for client_id, clock in client_sv {
    if clock > 0L && server_sv.get(client_id).unwrap_or(0L) > 0L {
      return true
    }
  }
  false
}

///|
/// Evaluate whether a decoded Yjs update matches the server's CRDT lineage.
/// Input JSON: `{ serverSv: [[client, clock], ...], structCount, dsClients: [client, ...], structRefs: [client, ...] }`
/// Output: `"empty"` | `"shared"` | `"foreign"`
#export_name("classifyPageUpdateLineage")
pub fn classify_page_update_lineage(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "empty"
  }
  let struct_count = j_get_int(root, "structCount").unwrap_or(0)
  let ds_clients = match j_get_arr(root, "dsClients") {
    Some(a) => a
    None => []
  }
  if struct_count == 0 && ds_clients.length() == 0 {
    return "empty"
  }
  let server_sv = parse_state_vector_map(root.get("serverSv")).unwrap_or(
    Map([]),
  )
  for raw_c in ds_clients {
    match j_i64(raw_c) {
      Some(c) =>
        if server_sv.get(c).unwrap_or(0L) > 0L {
          return "shared"
        }
      None => ()
    }
  }
  match j_get_arr(root, "structRefs") {
    Some(refs) =>
      for raw_c in refs {
        match j_i64(raw_c) {
          Some(c) =>
            if server_sv.get(c).unwrap_or(0L) > 0L {
              return "shared"
            }
          None => ()
        }
      }
    None => ()
  }
  "foreign"
}

///|
/// Effect-as-Data planner for `PageSession.receive` SYNC frame lineage & write gate.
/// Input JSON: `{ lineage: "pending"|"verified"|"rejected", canEdit, isSyncStep1, isUpdateOrStep2, fragmentHasContent, clientSv, serverSv, updateStructCount, updateDsClients, updateStructRefs }`
/// Output JSON: `{ action: "ignore"|"reject_foreign"|"apply", nextLineage: "pending"|"verified"|"rejected" }`
#export_name("planPageSyncReceiveJson")
pub fn plan_page_sync_receive_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"action\":\"ignore\",\"nextLineage\":\"pending\"}"
  }
  let lineage = j_get_str(root, "lineage").unwrap_or("pending")
  if lineage == "rejected" {
    return "{\"action\":\"ignore\",\"nextLineage\":\"rejected\"}"
  }
  let can_edit = j_get_bool(root, "canEdit").unwrap_or(false)
  let is_step1 = j_get_bool(root, "isSyncStep1").unwrap_or(false)
  if !can_edit && !is_step1 {
    let res : Map[String, Json] = Map([])
    res["action"] = Json::string("ignore")
    res["nextLineage"] = Json::string(lineage)
    return Json::object(res).stringify()
  }
  let mut next_lineage = lineage
  if lineage == "pending" {
    let frag_non_empty = j_get_bool(root, "fragmentHasContent").unwrap_or(false)
    let is_update = j_get_bool(root, "isUpdateOrStep2").unwrap_or(false)
    if is_step1 {
      let client_sv = parse_state_vector_map(root.get("clientSv")).unwrap_or(
        Map([]),
      )
      if sv_has_positive_clock(client_sv) && frag_non_empty {
        let server_sv = parse_state_vector_map(root.get("serverSv")).unwrap_or(
          Map([]),
        )
        if !sv_shares_client(client_sv, server_sv) {
          return "{\"action\":\"reject_foreign\",\"nextLineage\":\"rejected\"}"
        }
      }
      next_lineage = "verified"
    } else if is_update {
      if frag_non_empty {
        let sub : Map[String, Json] = Map([])
        sub["serverSv"] = root.get("serverSv").unwrap_or(Json::array([]))
        sub["structCount"] = root.get("updateStructCount").unwrap_or(
          j_int_val(0),
        )
        sub["dsClients"] = root.get("updateDsClients").unwrap_or(Json::array([]))
        sub["structRefs"] = root.get("updateStructRefs").unwrap_or(
          Json::array([]),
        )
        let cls = classify_page_update_lineage(Json::object(sub).stringify())
        if cls == "foreign" {
          return "{\"action\":\"reject_foreign\",\"nextLineage\":\"rejected\"}"
        }
        if cls == "shared" {
          next_lineage = "verified"
        }
      } else {
        next_lineage = "verified"
      }
    }
  }
  let res : Map[String, Json] = Map([])
  res["action"] = Json::string("apply")
  res["nextLineage"] = Json::string(next_lineage)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for `PageSession.persistOnce` storage budgeting and chunking.
/// Input JSON: `{ baseBodyBytes, rawUpdateBytes, limit, hasLoadBaseBodyChunks, hasLoadDocChunks, shardingActive, hasLoadBlockManifestChunks, manifestBytes, maxInlineManifestBytes }`
/// Output JSON: `{ chunkBaseBody, chunkUpdate, clearUpdateForShards, chunkManifest }`
#export_name("planPagePersistChunkingJson")
pub fn plan_page_persist_chunking_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"chunkBaseBody\":false,\"chunkUpdate\":false,\"clearUpdateForShards\":false,\"chunkManifest\":false}"
  }
  let base_bytes = j_get_int(root, "baseBodyBytes").unwrap_or(0)
  let raw_update_bytes = j_get_int(root, "rawUpdateBytes").unwrap_or(0)
  let limit = j_get_int(root, "limit").unwrap_or(65536)
  let has_load_base = j_get_bool(root, "hasLoadBaseBodyChunks").unwrap_or(false)
  let has_load_doc = j_get_bool(root, "hasLoadDocChunks").unwrap_or(false)
  let sharding_active = j_get_bool(root, "shardingActive").unwrap_or(false)
  let has_load_manifest = j_get_bool(root, "hasLoadBlockManifestChunks").unwrap_or(
    false,
  )
  let manifest_bytes = j_get_int(root, "manifestBytes").unwrap_or(0)
  let max_inline_manifest = j_get_int(root, "maxInlineManifestBytes").unwrap_or(
    32768,
  )

  let combined_exceeds = base_bytes + raw_update_bytes > limit
  let chunk_base = has_load_base &&
    (
      base_bytes > limit ||
      (combined_exceeds && base_bytes >= raw_update_bytes)
    )
  let inline_base_bytes = if chunk_base { 0 } else { base_bytes }
  let update_exceeds = raw_update_bytes > limit ||
    inline_base_bytes + raw_update_bytes > limit
  let chunk_update = update_exceeds && has_load_doc
  let clear_update_for_shards = update_exceeds &&
    !has_load_doc &&
    sharding_active
  let chunk_manifest = sharding_active &&
    has_load_manifest &&
    manifest_bytes > max_inline_manifest

  let res : Map[String, Json] = Map([])
  res["chunkBaseBody"] = Json::boolean(chunk_base)
  res["chunkUpdate"] = Json::boolean(chunk_update)
  res["clearUpdateForShards"] = Json::boolean(clear_update_for_shards)
  res["chunkManifest"] = Json::boolean(chunk_manifest)
  Json::object(res).stringify()
}

///|
/// Filter persisted `resting` agents and `seenCoWriters` on cold wake.
/// Input JSON: `{ nowMs, agents: [{ clientId, state, at }], coWriters: [{ key, bodyHash, at }] }`
/// Output JSON: `{ validAgents, validCoWriters, droppedInvalidAgent }`
#export_name("filterPersistedPageAgentsJson")
pub fn filter_persisted_page_agents_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"validAgents\":[],\"validCoWriters\":[],\"droppedInvalidAgent\":false}"
  }
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  let rest_ms = AGENT_REST_MS.to_int64()
  let valid_agents : Array[Json] = []
  let mut dropped_invalid = false
  match j_get_arr(root, "agents") {
    Some(agents) =>
      for raw_a in agents {
        let a = match j_obj(raw_a) {
          Some(m) => m
          None => continue
        }
        let is_agent_kind = match j_get_obj(a, "state") {
          Some(st) =>
            match j_get_obj(st, "user") {
              Some(u) => j_get_str(u, "kind") == Some("agent")
              None => false
            }
          None => false
        }
        if !is_agent_kind {
          dropped_invalid = true
          continue
        }
        let at = j_get_i64(a, "at").unwrap_or(0L)
        if now_ms - at < rest_ms {
          valid_agents.push(raw_a)
        }
      }
    None => ()
  }
  let valid_co_writers : Array[Json] = []
  match j_get_arr(root, "coWriters") {
    Some(cws) =>
      for raw_c in cws {
        let c = match j_obj(raw_c) {
          Some(m) => m
          None => continue
        }
        let at = j_get_i64(c, "at").unwrap_or(0L)
        if now_ms - at < rest_ms {
          valid_co_writers.push(raw_c)
        }
      }
    None => ()
  }
  let res : Map[String, Json] = Map([])
  res["validAgents"] = Json::array(valid_agents)
  res["validCoWriters"] = Json::array(valid_co_writers)
  res["droppedInvalidAgent"] = Json::boolean(dropped_invalid)
  Json::object(res).stringify()
}

///|
/// Decide post-restore recovery action on persisted PageSession state:
/// legacy markdown conversion, stored typing completion, legacy writing merge, or orphan reset.
/// Input JSON: `{ hasLegacyMarkdown, hasTyping, hasWriting, editorsCount, liveEqualsBase }`
/// Output: `"convert_legacy"` | `"finish_typing"` | `"merge_writing"` | `"reset_orphan"` | `"none"`
#export_name("planPageRestoreMigration")
pub fn plan_page_restore_migration(
  has_legacy_markdown : Bool,
  has_typing : Bool,
  has_writing : Bool,
  editors_count : Int,
  live_equals_base : Bool,
) -> String {
  if has_legacy_markdown {
    return "convert_legacy"
  }
  if has_typing {
    return "finish_typing"
  }
  if has_writing {
    return "merge_writing"
  }
  if editors_count == 0 && !live_equals_base {
    return "reset_orphan"
  }
  "none"
}

///|
/// Decide how to reconcile persisted PageSession baseline against authoritative PG head metadata.
/// Input JSON: `{ hasPgMeta, principalId, pgRevision, baseRevision, pgAgentSuggestOnly, baseAgentSuggestOnly }`
/// Output: `"adopt_fresh_head"` | `"update_suggest_only"` | `"noop"`
#export_name("planPagePgHeadReconcile")
pub fn plan_page_pg_head_reconcile(
  has_pg_meta : Bool,
  principal_id : String,
  pg_revision : Int,
  base_revision : Int,
  pg_agent_suggest_only : Bool,
  base_agent_suggest_only : Bool,
) -> String {
  if !has_pg_meta || principal_id == "system:page-session-rehydrate" {
    return "noop"
  }
  if pg_revision > base_revision {
    return "adopt_fresh_head"
  }
  if pg_agent_suggest_only != base_agent_suggest_only {
    return "update_suggest_only"
  }
  "noop"
}

///|
/// Decide shard restoration mode when loading persisted PageSession state.
/// Input JSON: `{ persistedShardModeBlocks, hasBlockManifest, hasPersistedUpdate, restoredFromShards, wantsBlockShards }`
/// Output JSON: `{ docSource: "persisted_update"|"rebuild_shards"|"load_fresh_head", activateSharding, syncShardsFromLive, rollbackStaleShards, seedShardsFromFreshHead, needsPersist }`
#export_name("planPageShardRestoreJson")
pub fn plan_page_shard_restore_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"docSource\":\"load_fresh_head\",\"activateSharding\":false,\"syncShardsFromLive\":false,\"rollbackStaleShards\":false,\"seedShardsFromFreshHead\":false,\"needsPersist\":true}"
  }
  let shard_mode_blocks = j_get_bool(root, "persistedShardModeBlocks").unwrap_or(
    false,
  )
  let has_manifest = j_get_bool(root, "hasBlockManifest").unwrap_or(false)
  let has_update = j_get_bool(root, "hasPersistedUpdate").unwrap_or(false)
  let restored_shards = j_get_bool(root, "restoredFromShards").unwrap_or(false)
  let wants_shards = j_get_bool(root, "wantsBlockShards").unwrap_or(false)

  let mut doc_source = "persisted_update"
  let mut activate_sharding = false
  let mut sync_shards_from_live = false
  let mut rollback_stale = false
  let mut seed_from_fresh = false
  let mut needs_persist = false

  if shard_mode_blocks && has_manifest {
    if has_update {
      doc_source = "persisted_update"
    } else if restored_shards {
      doc_source = "rebuild_shards"
      needs_persist = true
    } else {
      doc_source = "load_fresh_head"
      needs_persist = true
    }
    if wants_shards && (restored_shards || (!has_update && !restored_shards)) {
      // Note: if load_fresh_head runs, TS checks freshHead.storageMode && freshHead.blocks.
      activate_sharding = restored_shards
      if has_update && restored_shards {
        sync_shards_from_live = true
      }
    }
    if !wants_shards || (!restored_shards && has_update) {
      activate_sharding = false
      rollback_stale = true
      needs_persist = true
    }
  } else {
    if has_update {
      doc_source = "persisted_update"
    } else {
      doc_source = "load_fresh_head"
      needs_persist = true
    }
    if wants_shards {
      seed_from_fresh = true
    }
  }

  let res : Map[String, Json] = Map([])
  res["docSource"] = Json::string(doc_source)
  res["activateSharding"] = Json::boolean(activate_sharding)
  res["syncShardsFromLive"] = Json::boolean(sync_shards_from_live)
  res["rollbackStaleShards"] = Json::boolean(rollback_stale)
  res["seedShardsFromFreshHead"] = Json::boolean(seed_from_fresh)
  res["needsPersist"] = Json::boolean(needs_persist)
  Json::object(res).stringify()
}
