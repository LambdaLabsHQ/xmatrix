///| Pure cursor placement & reconciliation engine for `apps/web/src/components/dashboard/channel-attention-projection.ts`.

///|
fn cap_resolve_host(
  raw : String,
  alias_to_host : Map[String, String],
  block_aliases : Map[String, String],
) -> String {
  if raw.length() == 0 {
    return ""
  }
  match alias_to_host.get(raw) {
    Some(h) => h
    None =>
      match block_aliases.get(raw) {
        Some(a) =>
          match alias_to_host.get(a) {
            Some(h2) => h2
            None => ""
          }
        None => ""
      }
  }
}

///|
/// Plans all working-cursor placements (human, active/resting agent, live memory,
/// comment threads, and offline-permanence fallback agents) using pre-computed
/// Z3-verified `@xmatrix/core-mbt` slot/fallback decisions.
pub fn cap_plan_cursor_placements(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let viewer_user_id = ce_str(m, "viewerUserId", "")
  let has_older = ce_bool(m, "hasOlderMessages", false)
  let last_host = ce_str(m, "lastHostBlockId", "")
  let roster_auth = ce_bool(m, "rosterAuthoritative", false)

  let host_blocks : Map[String, Bool] = Map([])
  for h in ce_str_arr(m, "hostBlockIds") {
    host_blocks.set(h, true)
  }
  let known_non_host : Map[String, Bool] = Map([])
  for id in ce_str_arr(m, "knownNonHostIds") {
    known_non_host.set(id, true)
  }
  for id in ce_str_arr(m, "loadedMessageIds") {
    known_non_host.set(id, true)
  }
  let online_ids : Map[String, Bool] = Map([])
  for id in ce_str_arr(m, "onlineAgentIds") {
    online_ids.set(id, true)
  }
  let evicted_ids : Map[String, Bool] = Map([])
  for id in ce_str_arr(m, "evictedAgentIds") {
    evicted_ids.set(id, true)
  }
  let member_to_host = ce_str_map(m, "memberToHostBlock")
  let alias_to_host = ce_str_map(m, "aliasToHostBlock")
  let block_aliases = ce_str_map(m, "blockAliases")
  let comment_targets = ce_obj(m, "commentTargets")

  let is_online = fn(id : String) -> Bool {
    if roster_auth { online_ids.contains(id) } else { true }
  }

  let human_block_placements : Array[Json] = []
  let comment_placements : Array[Json] = []
  let comment_user_ids : Array[String] = []
  let agent_block_placements : Array[Json] = []
  let tail_agent_placements : Array[Json] = []
  let live_memory_placements : Array[Json] = []
  let effective_cursor_ops : Array[Json] = []
  let seen_agents : Map[String, Bool] = Map([])

  let cursors = ce_arr(m, "workingCursors")
  for idx = 0; idx < cursors.length(); idx = idx + 1 {
    let rec = match cursors[idx] {
      Object(o) => o
      _ => continue
    }
    let actor_kind = ce_str(rec, "actorKind", "")
    let actor_id = ce_str(rec, "actorId", "")
    let verb = ce_str(rec, "verb", "")
    let is_active = ce_bool(rec, "isActive", false)
    let block_id = ce_str(rec, "blockId", "")
    let target_page_id = ce_str(rec, "targetPageId", "")

    if actor_kind == "user" {
      if viewer_user_id.length() > 0 && actor_id == viewer_user_id {
        continue
      }
      let ct = if block_id.length() > 0 {
        match comment_targets.get(block_id) {
          Some(Object(o)) => Some(o)
          _ => None
        }
      } else {
        None
      }
      let ct_visible = match ct {
        Some(c) => {
          let cb = ce_str(c, "blockId", "")
          let mapped = match alias_to_host.get(cb) {
            Some(h) => h
            None => cb
          }
          host_blocks.contains(mapped)
        }
        None => false
      }
      if ct_visible && is_active {
        let c = match ct {
          Some(v) => v
          None => Map([])
        }
        comment_user_ids.push(actor_id)
        let cp : Map[String, Json] = Map([])
        cp.set("kind", Json::string("user"))
        cp.set("cursorIndex", Json::number(idx.to_double()))
        cp.set("threadId", Json::string(ce_str(c, "threadId", "")))
        cp.set("entryId", Json::string(ce_str(c, "entryId", "")))
        cp.set("resting", Json::boolean(false))
        cp.set("remapped", Json::boolean(false))
        cp.set("resolvedBlockId", Json::string(block_id))
        comment_placements.push(Json::object(cp))

        let ef : Map[String, Json] = Map([])
        ef.set("cursorIndex", Json::number(idx.to_double()))
        ef.set("remapped", Json::boolean(false))
        ef.set("resolvedBlockId", Json::string(block_id))
        effective_cursor_ops.push(Json::object(ef))
        continue
      }
      let member_host = if block_id.length() > 0 {
        match member_to_host.get(block_id) {
          Some(h) => h
          None => ""
        }
      } else {
        ""
      }
      let unloaded_older = block_id.length() > 0 && member_host.length() == 0 && has_older && !known_non_host.contains(block_id)
      let resolved_block = if member_host.length() > 0 {
        member_host
      } else if unloaded_older {
        block_id
      } else {
        ""
      }
      let remapped = resolved_block != block_id
      if resolved_block.length() > 0 {
        let ef : Map[String, Json] = Map([])
        ef.set("cursorIndex", Json::number(idx.to_double()))
        ef.set("remapped", Json::boolean(remapped))
        ef.set("resolvedBlockId", Json::string(resolved_block))
        effective_cursor_ops.push(Json::object(ef))
      }
      if is_active && member_host.length() > 0 && host_blocks.contains(member_host) {
        let hp : Map[String, Json] = Map([])
        hp.set("hostBlockId", Json::string(member_host))
        hp.set("cursorIndex", Json::number(idx.to_double()))
        hp.set("remapped", Json::boolean(remapped))
        hp.set("resolvedBlockId", Json::string(resolved_block))
        human_block_placements.push(Json::object(hp))
      }
      continue
    }

    if !is_online(actor_id) || seen_agents.contains(actor_id) {
      continue
    }
    seen_agents.set(actor_id, true)
    let has_live_mem = target_page_id.length() > 0 && (verb == "editing" || verb == "writing")
    let raw_block = if target_page_id.length() > 0 && !has_live_mem { "" } else { block_id }
    let direct_host = cap_resolve_host(raw_block, alias_to_host, block_aliases)
    let slot = ce_str(rec, "slot", "none")
    if slot == "none" {
      continue
    }
    if slot == "live_memory" && target_page_id.length() > 0 {
      let lp : Map[String, Json] = Map([])
      lp.set("cursorIndex", Json::number(idx.to_double()))
      lp.set("instanceId", Json::string(actor_id))
      lp.set("pageId", Json::string(target_page_id))
      lp.set("blockId", Json::string(if block_id.length() > 0 && block_id != target_page_id { block_id } else { "" }))
      live_memory_placements.push(Json::object(lp))
      continue
    }
    let resolved_block = if slot == "comment_thread" {
      raw_block
    } else if slot == "host_block" {
      direct_host
    } else if slot == "unloaded_older_offscreen" {
      raw_block
    } else if slot == "fallback_last_host" {
      last_host
    } else {
      ""
    }
    let remapped = resolved_block != block_id
    if resolved_block.length() > 0 {
      let ef : Map[String, Json] = Map([])
      ef.set("cursorIndex", Json::number(idx.to_double()))
      ef.set("remapped", Json::boolean(remapped))
      ef.set("resolvedBlockId", Json::string(resolved_block))
      effective_cursor_ops.push(Json::object(ef))
    }
    let show_caret = is_active && verb != "reading"
    if slot == "comment_thread" {
      match comment_targets.get(raw_block) {
        Some(Object(c)) => {
          let cp : Map[String, Json] = Map([])
          cp.set("kind", Json::string("agent"))
          cp.set("cursorIndex", Json::number(idx.to_double()))
          cp.set("instanceId", Json::string(actor_id))
          cp.set("threadId", Json::string(ce_str(c, "threadId", "")))
          cp.set("entryId", Json::string(ce_str(c, "entryId", "")))
          cp.set("resting", Json::boolean(!is_active))
          cp.set("remapped", Json::boolean(remapped))
          cp.set("resolvedBlockId", Json::string(resolved_block))
          cp.set("showCaret", Json::boolean(show_caret))
          comment_placements.push(Json::object(cp))
        }
        _ => ()
      }
      continue
    }
    let ap : Map[String, Json] = Map([])
    ap.set("source", Json::string("cursor"))
    ap.set("cursorIndex", Json::number(idx.to_double()))
    ap.set("instanceId", Json::string(actor_id))
    ap.set("resolvedBlockId", Json::string(resolved_block))
    ap.set("remapped", Json::boolean(remapped))
    ap.set("resting", Json::boolean(!is_active))
    ap.set("showCaret", Json::boolean(show_caret))
    if (slot == "host_block" || slot == "fallback_last_host") && resolved_block.length() > 0 && host_blocks.contains(resolved_block) {
      agent_block_placements.push(Json::object(ap))
    } else if slot == "tail_slot" {
      tail_agent_placements.push(Json::object(ap))
    }
  }

  let online_agents = ce_arr(m, "onlineFallbacks")
  for idx = 0; idx < online_agents.length(); idx = idx + 1 {
    let inst = match online_agents[idx] {
      Object(o) => o
      _ => continue
    }
    let inst_id = ce_str(inst, "instanceId", "")
    if inst_id.length() == 0 || seen_agents.contains(inst_id) || evicted_ids.contains(inst_id) {
      continue
    }
    seen_agents.set(inst_id, true)
    let slot = ce_str(inst, "slot", "none")
    if slot == "none" {
      continue
    }
    let preferred = ce_str(inst, "preferredBlockId", "")
    let resolved_block = if slot == "host_block" {
      preferred
    } else if slot == "fallback_last_host" {
      last_host
    } else {
      ""
    }
    let is_running = ce_bool(inst, "isRunning", false)
    let ap : Map[String, Json] = Map([])
    ap.set("source", Json::string("fallback"))
    ap.set("fallbackIndex", Json::number(idx.to_double()))
    ap.set("instanceId", Json::string(inst_id))
    ap.set("resolvedBlockId", Json::string(resolved_block))
    ap.set("resting", Json::boolean(!is_running))
    ap.set("showCaret", Json::boolean(is_running))
    if (slot == "host_block" || slot == "fallback_last_host") && resolved_block.length() > 0 && host_blocks.contains(resolved_block) {
      agent_block_placements.push(Json::object(ap))
    } else if slot == "tail_slot" {
      tail_agent_placements.push(Json::object(ap))
    }
  }

  let out : Map[String, Json] = Map([])
  out.set("humanBlockPlacements", Json::array(human_block_placements))
  out.set("commentPlacements", Json::array(comment_placements))
  out.set("commentUserIds", ce_json_str_arr(comment_user_ids))
  out.set("agentBlockPlacements", Json::array(agent_block_placements))
  out.set("tailAgentPlacements", Json::array(tail_agent_placements))
  out.set("liveMemoryPlacements", Json::array(live_memory_placements))
  out.set("effectiveCursorOps", Json::array(effective_cursor_ops))
  Json::object(out).stringify()
}
