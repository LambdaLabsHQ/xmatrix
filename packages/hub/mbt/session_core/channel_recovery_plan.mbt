///|
/// Effect-as-Data planners for Channel Block Session recovery-op excision,
/// structural/attribute/text/format restoration, and recovery-op liveness classification.

///|
priv struct RevokedRestoreContext {
  has_work : Bool
  has_legacy_anchor : Bool
  explicit_deleted_ranges : Array[DeletedIdTuple]
  explicit_deleted_text_slices : Array[DeletedTextSliceTuple]
  deleted_children_by_id : Map[String, DeletedChildTuple]
  explicit_format_changes : Array[FormatChangeTuple]
  explicit_attr_changes : Array[ElementAttrChangeTuple]
  legacy_identity_ranges : Array[IdentityRange]
  created_identity_ranges : Array[IdentityRange]
  legacy_format_created_ranges : Array[IdentityRange]
  legacy_format_deleted_ranges : Array[DeletedIdTuple]
  legacy_attr_created_ranges : Array[IdentityRange]
  legacy_attr_deleted_ranges : Array[DeletedIdTuple]
}

///|
fn parse_saved_pre_sync_ranges(raw : Json?) -> Array[SavedPreSyncTextRange] {
  let out : Array[SavedPreSyncTextRange] = []
  match raw {
    Some(Array(items)) =>
      for item in items {
        let obj = match j_obj(item) {
          Some(m) => m
          None => continue
        }
        match (
          j_get_i64(obj, "client"),
          j_get_i64(obj, "startClock"),
          j_get_i64(obj, "endClock"),
          j_get_str(obj, "str"),
        ) {
          (Some(client), Some(start_clock), Some(end_clock), Some(str)) =>
            out.push({
              client,
              start_clock,
              end_clock,
              str,
              attrs: j_get_obj(obj, "attrs"),
              attr_mark_ids: parse_attr_mark_id_map(obj.get("attrMarkIds")),
            })
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn parse_identity_ranges(raw : Json?) -> Array[IdentityRange] {
  let out : Array[IdentityRange] = []
  match raw {
    Some(Array(items)) =>
      for item in items {
        let obj = match j_obj(item) {
          Some(m) => m
          None => continue
        }
        match (
          j_get_i64(obj, "client"),
          j_get_i64(obj, "minClock"),
          j_get_i64(obj, "maxClock"),
        ) {
          (Some(client), Some(min_clock), Some(max_clock)) =>
            out.push({ client, min_clock, max_clock })
          _ => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn identity_ranges_to_json(ranges : Array[IdentityRange]) -> Json {
  let out : Array[Json] = []
  for r in ranges {
    let m : Map[String, Json] = Map([])
    m["client"] = j_i64_val(r.client)
    m["minClock"] = j_i64_val(r.min_clock)
    m["maxClock"] = j_i64_val(r.max_clock)
    out.push(Json::object(m))
  }
  Json::array(out)
}

///|
fn build_revoked_restore_context(anchors_arr : Array[Json]) -> RevokedRestoreContext {
  let explicit_deleted_ranges : Array[DeletedIdTuple] = []
  let explicit_deleted_text_slices : Array[DeletedTextSliceTuple] = []
  let deleted_children_by_id : Map[String, DeletedChildTuple] = Map([])
  let explicit_format_changes : Array[FormatChangeTuple] = []
  let explicit_attr_changes : Array[ElementAttrChangeTuple] = []
  let legacy_identity_ranges : Array[IdentityRange] = []
  let created_identity_ranges : Array[IdentityRange] = []
  let legacy_format_created_ranges : Array[IdentityRange] = []
  let legacy_format_deleted_ranges : Array[DeletedIdTuple] = []
  let legacy_attr_created_ranges : Array[IdentityRange] = []
  let legacy_attr_deleted_ranges : Array[DeletedIdTuple] = []
  let mut has_legacy_anchor = false

  for raw_a in anchors_arr {
    let a = match j_obj(raw_a) {
      Some(m) => m
      None => continue
    }
    let anchor_client = j_get_i64(a, "anchorClient").unwrap_or(0L)
    let anchor_clock = j_get_i64(a, "anchorClock").unwrap_or(0L)
    let format_changes = parse_format_change_tuples_opt(a.get("formatChanges"))
    let attr_changes = parse_element_attr_change_tuples_opt(a.get("attrChanges"))
    let has_explicit_format = match format_changes {
      Some(fc) => fc.length() > 0
      None => false
    }
    let has_explicit_attr = match attr_changes {
      Some(ac) => ac.length() > 0
      None => false
    }
    match format_changes {
      Some(fc_arr) =>
        for fc in fc_arr {
          explicit_format_changes.push(fc)
        }
      None => ()
    }
    match attr_changes {
      Some(ac_arr) =>
        for ac in ac_arr {
          explicit_attr_changes.push(ac)
        }
      None => ()
    }
    match parse_deleted_text_slice_tuples_opt(a.get("deletedTextSlices")) {
      Some(sl_arr) =>
        for sl in sl_arr {
          explicit_deleted_text_slices.push(sl)
        }
      None => ()
    }
    match parse_deleted_child_tuples_opt(a.get("deletedChildren")) {
      Some(dc_arr) =>
        for dc in dc_arr {
          deleted_children_by_id[mark_key_i64(dc.item_client, dc.item_clock)] = dc
        }
      None => ()
    }
    let created_range = match a.get("createdRange") {
      Some(v) => parse_single_id_tuple(v)
      None => None
    }
    match created_range {
      Some(cr) => {
        let range : IdentityRange = {
          client: cr.client,
          min_clock: cr.clock,
          max_clock: cr.clock + cr.len - 1L,
        }
        created_identity_ranges.push(range)
        if !has_explicit_format {
          legacy_format_created_ranges.push(range)
        }
        if !has_explicit_attr {
          legacy_attr_created_ranges.push(range)
        }
      }
      None => ()
    }
    let deleted_ids = parse_deleted_id_tuples_opt(a.get("deletedIds"))
    match deleted_ids {
      Some(di_arr) =>
        for d in di_arr {
          explicit_deleted_ranges.push(d)
          if !has_explicit_format {
            legacy_format_deleted_ranges.push(d)
          }
          if !has_explicit_attr {
            legacy_attr_deleted_ranges.push(d)
          }
        }
      None => has_legacy_anchor = true
    }
    let start_item = match a.get("startItem") {
      Some(v) => parse_mark_id_tuple(v)
      None => None
    }
    let end_item = match a.get("endItem") {
      Some(v) => parse_mark_id_tuple(v)
      None => None
    }
    match (start_item, end_item) {
      (Some(si), Some(ei)) =>
        if si.client == ei.client && ei.clock >= si.clock {
          if deleted_ids is None {
            legacy_identity_ranges.push({
              client: si.client,
              min_clock: si.clock,
              max_clock: ei.clock,
            })
          }
          if created_range is None {
            if anchor_client == si.client {
              let upper_clock = if anchor_clock > ei.clock {
                anchor_clock - 1L
              } else {
                ei.clock
              }
              let range : IdentityRange = {
                client: si.client,
                min_clock: si.clock,
                max_clock: upper_clock,
              }
              created_identity_ranges.push(range)
              if !has_explicit_format {
                legacy_format_created_ranges.push(range)
              }
              if !has_explicit_attr {
                legacy_attr_created_ranges.push(range)
              }
            } else if anchor_clock > 0L {
              let range : IdentityRange = {
                client: anchor_client,
                min_clock: 0L,
                max_clock: anchor_clock - 1L,
              }
              created_identity_ranges.push(range)
              if !has_explicit_format {
                legacy_format_created_ranges.push(range)
              }
              if !has_explicit_attr {
                legacy_attr_created_ranges.push(range)
              }
            }
          }
        }
      _ => ()
    }
  }
  let has_work = explicit_deleted_ranges.length() > 0 ||
    explicit_format_changes.length() > 0 ||
    explicit_attr_changes.length() > 0 ||
    has_legacy_anchor ||
    created_identity_ranges.length() > 0
  {
    has_work,
    has_legacy_anchor,
    explicit_deleted_ranges,
    explicit_deleted_text_slices,
    deleted_children_by_id,
    explicit_format_changes,
    explicit_attr_changes,
    legacy_identity_ranges,
    created_identity_ranges,
    legacy_format_created_ranges,
    legacy_format_deleted_ranges,
    legacy_attr_created_ranges,
    legacy_attr_deleted_ranges,
  }
}

///|
fn parse_restore_context_obj(obj : Map[String, Json]) -> RevokedRestoreContext {
  let deleted_children_by_id : Map[String, DeletedChildTuple] = Map([])
  match j_get_obj(obj, "deletedChildrenById") {
    Some(m) =>
      for k, v in m {
        match parse_deleted_child_tuple(v) {
          Some(dc) => deleted_children_by_id[k] = dc
          None => ()
        }
      }
    None => ()
  }
  {
    has_work: j_get_bool(obj, "hasWork").unwrap_or(false),
    has_legacy_anchor: j_get_bool(obj, "hasLegacyAnchor").unwrap_or(false),
    explicit_deleted_ranges: parse_deleted_id_tuples_opt(
      obj.get("explicitDeletedRanges"),
    ).unwrap_or([]),
    explicit_deleted_text_slices: parse_deleted_text_slice_tuples_opt(
      obj.get("explicitDeletedTextSlices"),
    ).unwrap_or([]),
    deleted_children_by_id,
    explicit_format_changes: parse_format_change_tuples_opt(
      obj.get("explicitFormatChanges"),
    ).unwrap_or([]),
    explicit_attr_changes: parse_element_attr_change_tuples_opt(
      obj.get("explicitAttrChanges"),
    ).unwrap_or([]),
    legacy_identity_ranges: parse_identity_ranges(
      obj.get("legacyIdentityRanges"),
    ),
    created_identity_ranges: parse_identity_ranges(
      obj.get("createdIdentityRanges"),
    ),
    legacy_format_created_ranges: parse_identity_ranges(
      obj.get("legacyFormatCreatedRanges"),
    ),
    legacy_format_deleted_ranges: parse_deleted_id_tuples_opt(
      obj.get("legacyFormatDeletedRanges"),
    ).unwrap_or([]),
    legacy_attr_created_ranges: parse_identity_ranges(
      obj.get("legacyAttrCreatedRanges"),
    ),
    legacy_attr_deleted_ranges: parse_deleted_id_tuples_opt(
      obj.get("legacyAttrDeletedRanges"),
    ).unwrap_or([]),
  }
}

///|
/// Build aggregated restore context from decoded revoked anchors.
#export_name("buildRevokedRestoreContextJson")
pub fn build_revoked_restore_context_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"hasWork\":false}"
  }
  let anchors = match j_get_arr(root, "anchors") {
    Some(a) => a
    None => return "{\"hasWork\":false}"
  }
  let ctx = build_revoked_restore_context(anchors)
  let out : Map[String, Json] = Map([])
  out["hasWork"] = Json::boolean(ctx.has_work)
  out["hasLegacyAnchor"] = Json::boolean(ctx.has_legacy_anchor)
  let edr : Array[Json] = []
  for d in ctx.explicit_deleted_ranges {
    edr.push(deleted_id_tuple_to_json(d))
  }
  out["explicitDeletedRanges"] = Json::array(edr)
  let edts : Array[Json] = []
  for sl in ctx.explicit_deleted_text_slices {
    edts.push(deleted_text_slice_tuple_to_json(sl))
  }
  out["explicitDeletedTextSlices"] = Json::array(edts)
  let dcm : Map[String, Json] = Map([])
  for k, v in ctx.deleted_children_by_id {
    dcm[k] = deleted_child_tuple_to_json(v)
  }
  out["deletedChildrenById"] = Json::object(dcm)
  let efc : Array[Json] = []
  for fc in ctx.explicit_format_changes {
    efc.push(format_change_tuple_to_json(fc))
  }
  out["explicitFormatChanges"] = Json::array(efc)
  let eac : Array[Json] = []
  for ac in ctx.explicit_attr_changes {
    eac.push(element_attr_change_tuple_to_json(ac))
  }
  out["explicitAttrChanges"] = Json::array(eac)
  out["legacyIdentityRanges"] = identity_ranges_to_json(
    ctx.legacy_identity_ranges,
  )
  out["createdIdentityRanges"] = identity_ranges_to_json(
    ctx.created_identity_ranges,
  )
  out["legacyFormatCreatedRanges"] = identity_ranges_to_json(
    ctx.legacy_format_created_ranges,
  )
  let lfdr : Array[Json] = []
  for d in ctx.legacy_format_deleted_ranges {
    lfdr.push(deleted_id_tuple_to_json(d))
  }
  out["legacyFormatDeletedRanges"] = Json::array(lfdr)
  out["legacyAttrCreatedRanges"] = identity_ranges_to_json(
    ctx.legacy_attr_created_ranges,
  )
  let ladr : Array[Json] = []
  for d in ctx.legacy_attr_deleted_ranges {
    ladr.push(deleted_id_tuple_to_json(d))
  }
  out["legacyAttrDeletedRanges"] = Json::array(ladr)
  Json::object(out).stringify()
}

///|
/// Effect-as-Data planner for `exciseYjsItemsByRelativeIdentity`.
/// Input JSON: `{ targetClient, minClock, maxClock, nodes: [{ items: [{ client, clock, length, deleted, countable }], preRanges: [...] }] }`
/// Output JSON: `{ excisedCount, nodeDeletes: [{ nodeIndex, spans: [{ offset, length }] }] }` (spans in reverse order).
#export_name("planExciseYjsItemsJson")
pub fn plan_excise_yjs_items_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"excisedCount\":0,\"nodeDeletes\":[]}"
  }
  let target_client = match j_get_i64(root, "targetClient") {
    Some(v) => v
    None => return "{\"excisedCount\":0,\"nodeDeletes\":[]}"
  }
  let min_clock = match j_get_i64(root, "minClock") {
    Some(v) => v
    None => return "{\"excisedCount\":0,\"nodeDeletes\":[]}"
  }
  let max_clock = match j_get_i64(root, "maxClock") {
    Some(v) => v
    None => return "{\"excisedCount\":0,\"nodeDeletes\":[]}"
  }
  let nodes = match j_get_arr(root, "nodes") {
    Some(a) => a
    None => return "{\"excisedCount\":0,\"nodeDeletes\":[]}"
  }
  let mut excised_count = 0
  let node_deletes : Array[Json] = []
  for node_idx = 0; node_idx < nodes.length(); node_idx = node_idx + 1 {
    let node_obj = match j_obj(nodes[node_idx]) {
      Some(m) => m
      None => continue
    }
    let items = match j_get_arr(node_obj, "items") {
      Some(a) => a
      None => continue
    }
    let pre_ranges = parse_saved_pre_sync_ranges(node_obj.get("preRanges"))
    let has_pre = pre_ranges.length() > 0
    let spans : Array[(Int, Int)] = []
    let mut offset = 0
    for raw_it in items {
      let it = match j_obj(raw_it) {
        Some(m) => m
        None => continue
      }
      let deleted = j_get_bool(it, "deleted").unwrap_or(false)
      let countable = j_get_bool(it, "countable").unwrap_or(false)
      let length = j_get_i64(it, "length").unwrap_or(0L)
      if !deleted && countable {
        let client = j_get_i64(it, "client").unwrap_or(0L)
        let clock = j_get_i64(it, "clock").unwrap_or(0L)
        if client == target_client && length > 0L {
          let item_end = clock + length - 1L
          let ov_start = max_i64(clock, min_clock)
          let ov_end = min_i64(item_end, max_clock)
          if ov_start <= ov_end {
            let slice_len = ov_end - ov_start + 1L
            let is_pre_existing = if has_pre {
              lookup_saved_deleted_slice(
                pre_ranges,
                client,
                ov_start,
                slice_len,
              )
              is Some(_)
            } else {
              false
            }
            if !is_pre_existing {
              let span_offset = offset + (ov_start - clock).to_int()
              let span_len = slice_len.to_int()
              spans.push((span_offset, span_len))
              excised_count = excised_count + span_len
            }
          }
        }
        offset = offset + length.to_int()
      }
    }
    if spans.length() > 0 {
      let rev_spans : Array[Json] = []
      for i = spans.length() - 1; i >= 0; i = i - 1 {
        let (so, sl) = spans[i]
        let sm : Map[String, Json] = Map([])
        sm["offset"] = j_int_val(so)
        sm["length"] = j_int_val(sl)
        rev_spans.push(Json::object(sm))
      }
      let nd : Map[String, Json] = Map([])
      nd["nodeIndex"] = j_int_val(node_idx)
      nd["spans"] = Json::array(rev_spans)
      node_deletes.push(Json::object(nd))
    }
  }
  let res : Map[String, Json] = Map([])
  res["excisedCount"] = j_int_val(excised_count)
  res["nodeDeletes"] = Json::array(node_deletes)
  Json::object(res).stringify()
}

///|
/// Evaluate whether a live XML subtree belongs solely to a revoked recovery op.
fn subtree_belongs_solely_to_revoked_op(
  tree_obj : Map[String, Json],
  root_client : Int64,
  root_clock : Int64,
  root_length : Int64,
  created_ranges : Array[IdentityRange],
) -> Bool {
  let saw_revoked = Ref(
    item_matches_identity_ranges(
      root_client,
      root_clock,
      root_length,
      created_ranges,
    ),
  )
  fn check(
    node : Map[String, Json],
    item_c : Int64?,
    item_k : Int64?,
    item_l : Int64?,
  ) -> Bool {
    let kind = j_get_str(node, "kind").unwrap_or("")
    if kind == "text" {
      if j_get_bool(node, "isExcised").unwrap_or(false) {
        saw_revoked.val = true
      }
      return j_get_int(node, "textLen").unwrap_or(1) == 0
    }
    if kind == "el" {
      let children = j_get_arr(node, "children").unwrap_or([])
      if children.length() == 0 {
        let ic = match item_c {
          Some(v) => Some(v)
          None => j_get_i64(node, "itemClient")
        }
        let ik = match item_k {
          Some(v) => Some(v)
          None => j_get_i64(node, "itemClock")
        }
        let il = match item_l {
          Some(v) => v
          None => j_get_i64(node, "itemLength").unwrap_or(1L)
        }
        match (ic, ik) {
          (Some(c), Some(k)) =>
            if item_matches_identity_ranges(c, k, il, created_ranges) {
              saw_revoked.val = true
              return true
            } else {
              return false
            }
          _ => return false
        }
      }
      for raw_c in children {
        let cm = match j_obj(raw_c) {
          Some(m) => m
          None => return false
        }
        if !check(
            cm,
            j_get_i64(cm, "itemClient"),
            j_get_i64(cm, "itemClock"),
            j_get_i64(cm, "itemLength"),
          ) {
          return false
        }
      }
      return true
    }
    false
  }
  check(tree_obj, Some(root_client), Some(root_clock), Some(root_length)) &&
  saw_revoked.val
}

///|
/// Effect-as-Data planner for `restoreDroppedChildrenInContainer`.
/// Input JSON: `{ items: [{ client, clock, length, deleted, countable, childLiveIndex, subtree }], savedChildKeys: [...], savedChildSpecs: { key: node }, context, beforeStateVector, frameDeletedIds }`
/// Output JSON: `{ insertions: [{ index, kind: "clone"|"materialize", savedKey?, spec? }], shellLiveIndices: [...] }`
#export_name("planRestoreDroppedChildrenJson")
pub fn plan_restore_dropped_children_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"insertions\":[],\"shellLiveIndices\":[]}"
  }
  let ctx_obj = match j_get_obj(root, "context") {
    Some(m) => m
    None => return "{\"insertions\":[],\"shellLiveIndices\":[]}"
  }
  let ctx = parse_restore_context_obj(ctx_obj)
  let raw_items = match j_get_arr(root, "items") {
    Some(a) => a
    None => return "{\"insertions\":[],\"shellLiveIndices\":[]}"
  }
  let saved_keys = parse_string_set_opt(root.get("savedChildKeys"))
  let saved_specs : Map[String, SerializedXmlNode] = Map([])
  match j_get_obj(root, "savedChildSpecs") {
    Some(m) =>
      for k, v in m {
        match parse_serialized_xml_node(v, 0) {
          Some(n) => saved_specs[k] = n
          None => ()
        }
      }
    None => ()
  }
  let before_sv = parse_state_vector_map(root.get("beforeStateVector"))
  let frame_deleted_ids = parse_deleted_id_tuples_opt(
    root.get("frameDeletedIds"),
  ).unwrap_or([])

  let item_clients : Array[Int64] = []
  let item_clocks : Array[Int64] = []
  let item_deleted : Array[Bool] = []
  let item_is_shell : Array[Bool] = []
  let live_indices : Array[Int] = []
  let shell_live_indices : Array[Int] = []
  let mut live_idx = 0

  for raw_it in raw_items {
    let it = match j_obj(raw_it) {
      Some(m) => m
      None => continue
    }
    let client = j_get_i64(it, "client").unwrap_or(0L)
    let clock = j_get_i64(it, "clock").unwrap_or(0L)
    let length = j_get_i64(it, "length").unwrap_or(1L)
    let deleted = j_get_bool(it, "deleted").unwrap_or(false)
    let countable = j_get_bool(it, "countable").unwrap_or(false)
    let mut is_shell = false
    item_clients.push(client)
    item_clocks.push(clock)
    item_deleted.push(deleted)
    live_indices.push(live_idx)
    if !deleted && countable {
      let key = mark_key_i64(client, clock)
      match j_get_obj(it, "subtree") {
        Some(sub) =>
          if !saved_keys.contains(key) &&
            subtree_belongs_solely_to_revoked_op(
              sub,
              client,
              clock,
              length,
              ctx.created_identity_ranges,
            ) {
            is_shell = true
            shell_live_indices.push(live_idx)
          }
        None => ()
      }
      live_idx = live_idx + 1
    }
    item_is_shell.push(is_shell)
  }

  let n = item_clients.length()
  let legacy_adj : Array[Bool] = Array::make(n, false)
  if ctx.has_legacy_anchor && shell_live_indices.length() > 0 {
    let mut run_start = 0
    while run_start < n {
      if !item_deleted[run_start] && !item_is_shell[run_start] {
        run_start = run_start + 1
        continue
      }
      let mut run_end = run_start
      let mut touches_shell = false
      while run_end < n && (item_deleted[run_end] || item_is_shell[run_end]) {
        if item_is_shell[run_end] {
          touches_shell = true
        }
        run_end = run_end + 1
      }
      if touches_shell {
        for k = run_start; k < run_end; k = k + 1 {
          legacy_adj[k] = true
        }
      }
      run_start = run_end
    }
  }

  let insertions : Array[Json] = []
  for i = 0; i < n; i = i + 1 {
    if !item_deleted[i] {
      continue
    }
    let client = item_clients[i]
    let clock = item_clocks[i]
    let key = mark_key_i64(client, clock)
    let has_saved = saved_keys.contains(key)
    let saved_spec = saved_specs.get(key)
    let recorded = ctx.deleted_children_by_id.get(key)
    let has_newer_local = match recorded {
      Some(rec) =>
        !has_saved ||
        is_mark_created_in_current_frame(
          Some({ client: rec.max_local_client, clock: rec.max_local_clock }),
          before_sv,
        )
      None => false
    }
    let matched_explicit = ctx.explicit_deleted_ranges.length() > 0 &&
      intersect_deleted_slice_with_explicit_ids(
        client,
        clock,
        1L,
        ctx.explicit_deleted_ranges,
      ).length() >
      0
    let matched_legacy = legacy_adj[i]
    if matched_explicit || matched_legacy {
      if has_newer_local {
        match recorded {
          Some(rec) => {
            let merged_spec = match saved_spec {
              Some(ss) =>
                merge_saved_with_recorded_xml_node(
                  ss,
                  Some(rec.node),
                  before_sv,
                  frame_deleted_ids,
                  ctx.explicit_deleted_ranges,
                )
              None => rec.node
            }
            let ins : Map[String, Json] = Map([])
            ins["index"] = j_int_val(live_indices[i])
            ins["kind"] = Json::string("materialize")
            ins["spec"] = serialized_xml_node_to_json(merged_spec)
            insertions.push(Json::object(ins))
          }
          None => ()
        }
      } else if saved_spec is Some(_) &&
        frame_deleted_ids.length() > 0 &&
        ctx.explicit_deleted_ranges.length() > 0 {
        let merged_spec = merge_saved_with_recorded_xml_node(
          saved_spec.unwrap(),
          None,
          before_sv,
          frame_deleted_ids,
          ctx.explicit_deleted_ranges,
        )
        let ins : Map[String, Json] = Map([])
        ins["index"] = j_int_val(live_indices[i])
        ins["kind"] = Json::string("materialize")
        ins["spec"] = serialized_xml_node_to_json(merged_spec)
        insertions.push(Json::object(ins))
      } else if has_saved {
        let ins : Map[String, Json] = Map([])
        ins["index"] = j_int_val(live_indices[i])
        ins["kind"] = Json::string("clone")
        ins["savedKey"] = Json::string(key)
        insertions.push(Json::object(ins))
      }
    }
  }
  let rev_ins : Array[Json] = []
  for i = insertions.length() - 1; i >= 0; i = i - 1 {
    rev_ins.push(insertions[i])
  }
  let res : Map[String, Json] = Map([])
  res["insertions"] = Json::array(rev_ins)
  res["shellLiveIndices"] = j_int_array(shell_live_indices)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for reverting `Y.XmlElement` attributes owned by revoked ops.
/// Input JSON: `{ elements: [{ hasItem, itemClient, itemClock, hasSavedAttrs, savedAttrs: { [k]: { value, markClient, markClock } }, currentAttrs: { [k]: { present, value, hasHead, headDeleted, headClient, headClock, headLength } } }], context, beforeStateVector, frameDeletedIds }`
/// Output JSON: `{ ops: [{ elementIndex, op: "set"|"remove", key, value? }] }`
#export_name("planRestoreElementAttrsJson")
pub fn plan_restore_element_attrs_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"ops\":[]}"
  }
  let ctx_obj = match j_get_obj(root, "context") {
    Some(m) => m
    None => return "{\"ops\":[]}"
  }
  let ctx = parse_restore_context_obj(ctx_obj)
  if ctx.explicit_attr_changes.length() == 0 &&
    ctx.legacy_attr_created_ranges.length() == 0 &&
    ctx.legacy_attr_deleted_ranges.length() == 0 {
    return "{\"ops\":[]}"
  }
  let elements = match j_get_arr(root, "elements") {
    Some(a) => a
    None => return "{\"ops\":[]}"
  }
  let before_sv = parse_state_vector_map(root.get("beforeStateVector"))
  let frame_deleted_ids = parse_deleted_id_tuples_opt(
    root.get("frameDeletedIds"),
  ).unwrap_or([])

  let ops : Array[Json] = []
  for el_idx = 0; el_idx < elements.length(); el_idx = el_idx + 1 {
    let el = match j_obj(elements[el_idx]) {
      Some(m) => m
      None => continue
    }
    let has_item = j_get_bool(el, "hasItem").unwrap_or(false)
    let item_client = j_get_i64(el, "itemClient").unwrap_or(0L)
    let item_clock = j_get_i64(el, "itemClock").unwrap_or(0L)
    let has_saved = j_get_bool(el, "hasSavedAttrs").unwrap_or(false)
    let saved_map = j_get_obj(el, "savedAttrs").unwrap_or(Map([]))
    let cur_map = j_get_obj(el, "currentAttrs").unwrap_or(Map([]))
    // Track live state mutations across multiple ops on the same element.
    let live_present : Map[String, Bool] = Map([])
    let live_val : Map[String, Json] = Map([])
    for k, v in cur_map {
      match j_obj(v) {
        Some(cm) => {
          live_present[k] = j_get_bool(cm, "present").unwrap_or(false)
          live_val[k] = cm.get("value").unwrap_or(Json::null())
        }
        None => ()
      }
    }
    let reverted_keys : Map[String, Bool] = Map([])
    let apply_target = fn(
      key : String,
      target_present : Bool,
      target_val : Json,
    ) -> Unit {
      let cur_p = live_present.get(key).unwrap_or(false)
      let cur_v = live_val.get(key).unwrap_or(Json::null())
      if target_present {
        if !cur_p || !json_stringify_equal(cur_v, target_val) {
          let op : Map[String, Json] = Map([])
          op["elementIndex"] = j_int_val(el_idx)
          op["op"] = Json::string("set")
          op["key"] = Json::string(key)
          op["value"] = target_val
          ops.push(Json::object(op))
          live_present[key] = true
          live_val[key] = target_val
        }
      } else if cur_p {
        let op : Map[String, Json] = Map([])
        op["elementIndex"] = j_int_val(el_idx)
        op["op"] = Json::string("remove")
        op["key"] = Json::string(key)
        ops.push(Json::object(op))
        live_present[key] = false
        live_val[key] = Json::null()
      }
      reverted_keys[key] = true
    }

    if ctx.explicit_attr_changes.length() > 0 && has_item {
      for ac in ctx.explicit_attr_changes {
        if ac.client != item_client || ac.clock != item_clock {
          continue
        }
        let cur_p = live_present.get(ac.key).unwrap_or(false)
        let cur_v = live_val.get(ac.key).unwrap_or(Json::null())
        if cur_p != ac.after_present || !json_stringify_equal(cur_v, ac.after_val) {
          continue
        }
        let saved_entry = j_get_obj(saved_map, ac.key)
        let saved_mark : MarkIdTuple? = match saved_entry {
          Some(se) =>
            match (j_get_i64(se, "markClient"), j_get_i64(se, "markClock")) {
              (Some(mc), Some(mk)) => Some({ client: mc, clock: mk })
              _ => None
            }
          None => None
        }
        let use_recorded_before = ac.has_before &&
          (
            !has_saved ||
            is_mark_created_in_current_frame(ac.before_mark_id, before_sv) ||
            (
              !ac.before_present &&
              saved_entry is Some(_) &&
              was_mark_deleted_by_non_revoked_frame_tx(
                saved_mark,
                frame_deleted_ids,
                ctx.explicit_deleted_ranges,
              )
            )
          )
        if use_recorded_before {
          apply_target(ac.key, ac.before_present, ac.before_val)
        } else {
          match saved_entry {
            Some(se) =>
              apply_target(
                ac.key,
                true,
                se.get("value").unwrap_or(Json::null()),
              )
            None => apply_target(ac.key, false, Json::null())
          }
        }
      }
    }

    if has_saved &&
      (
        ctx.legacy_attr_created_ranges.length() > 0 ||
        ctx.legacy_attr_deleted_ranges.length() > 0
      ) {
      let cand_set : Map[String, Bool] = Map([])
      let cand_keys : Array[String] = []
      for k, _ in saved_map {
        if !cand_set.contains(k) {
          cand_set[k] = true
          cand_keys.push(k)
        }
      }
      for k, _ in cur_map {
        if !cand_set.contains(k) {
          cand_set[k] = true
          cand_keys.push(k)
        }
      }
      for key in cand_keys {
        if reverted_keys.contains(key) {
          continue
        }
        let cur_obj = j_get_obj(cur_map, key)
        let cur_p = live_present.get(key).unwrap_or(false)
        let saved_entry = j_get_obj(saved_map, key)
        let mut head_matched = false
        match cur_obj {
          Some(co) =>
            if j_get_bool(co, "hasHead").unwrap_or(false) &&
              !j_get_bool(co, "headDeleted").unwrap_or(false) {
              let hc = j_get_i64(co, "headClient").unwrap_or(0L)
              let hk = j_get_i64(co, "headClock").unwrap_or(0L)
              let hl = j_get_i64(co, "headLength").unwrap_or(1L)
              if item_matches_identity_ranges(
                  hc,
                  hk,
                  hl,
                  ctx.legacy_attr_created_ranges,
                ) {
                head_matched = true
                match saved_entry {
                  Some(se) =>
                    apply_target(
                      key,
                      true,
                      se.get("value").unwrap_or(Json::null()),
                    )
                  None => apply_target(key, false, Json::null())
                }
              }
            }
          None => ()
        }
        if head_matched {
          continue
        }
        if !cur_p && ctx.legacy_attr_deleted_ranges.length() > 0 {
          match saved_entry {
            Some(se) =>
              match (j_get_i64(se, "markClient"), j_get_i64(se, "markClock")) {
                (Some(mc), Some(mk)) =>
                  if intersect_deleted_slice_with_explicit_ids(
                      mc,
                      mk,
                      1L,
                      ctx.legacy_attr_deleted_ranges,
                    ).length() >
                    0 {
                    apply_target(
                      key,
                      true,
                      se.get("value").unwrap_or(Json::null()),
                    )
                  }
                _ => ()
              }
            None => ()
          }
        }
      }
    }
  }

  let res : Map[String, Json] = Map([])
  res["ops"] = Json::array(ops)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for restoring deleted text slices inside one `Y.XmlText` node.
/// Input JSON: `{ items: [{ client, clock, length, deleted, countable, fmtKey?, fmtVal? }], savedRanges: [...], context }`
/// Output JSON: `{ insertions: [{ offset, str, attrs }] }` (in reverse order ready for `node.insert`).
#export_name("planRestoreTextInsertionsJson")
pub fn plan_restore_text_insertions_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"insertions\":[]}"
  }
  let ctx_obj = match j_get_obj(root, "context") {
    Some(m) => m
    None => return "{\"insertions\":[]}"
  }
  let ctx = parse_restore_context_obj(ctx_obj)
  let raw_items = match j_get_arr(root, "items") {
    Some(a) => a
    None => return "{\"insertions\":[]}"
  }
  let saved_ranges = parse_saved_pre_sync_ranges(root.get("savedRanges"))
  let has_pre = saved_ranges.length() > 0
  if !has_pre && ctx.explicit_deleted_text_slices.length() == 0 {
    return "{\"insertions\":[]}"
  }

  let n = raw_items.length()
  let clients : Array[Int64] = []
  let clocks : Array[Int64] = []
  let lengths : Array[Int64] = []
  let deleted_arr : Array[Bool] = []
  let offsets : Array[Int] = []
  let attrs_at_item : Array[Map[String, Json]] = []
  let live_active : Map[String, Json] = Map([])
  let mut offset = 0

  for raw_it in raw_items {
    let it = match j_obj(raw_it) {
      Some(m) => m
      None => continue
    }
    let client = j_get_i64(it, "client").unwrap_or(0L)
    let clock = j_get_i64(it, "clock").unwrap_or(0L)
    let length = j_get_i64(it, "length").unwrap_or(0L)
    let deleted = j_get_bool(it, "deleted").unwrap_or(false)
    let countable = j_get_bool(it, "countable").unwrap_or(false)
    if !deleted && !countable {
      match j_get_str(it, "fmtKey") {
        Some(fk) => {
          let fv = it.get("fmtVal").unwrap_or(Json::null())
          match fv {
            Null => live_active.remove(fk)
            _ => live_active[fk] = fv
          }
        }
        None => ()
      }
    }
    clients.push(client)
    clocks.push(clock)
    lengths.push(length)
    deleted_arr.push(deleted)
    offsets.push(offset)
    attrs_at_item.push(j_copy_obj(live_active))
    if !deleted && countable {
      offset = offset + length.to_int()
    }
  }

  let count = clients.length()
  let legacy_adj : Array[Bool] = Array::make(count, false)
  if has_pre && ctx.legacy_identity_ranges.length() > 0 {
    let mut run_start = 0
    while run_start < count {
      if !deleted_arr[run_start] {
        run_start = run_start + 1
        continue
      }
      let mut run_end = run_start
      let mut touches_excised = false
      while run_end < count && deleted_arr[run_end] {
        if item_matches_identity_ranges(
            clients[run_end],
            clocks[run_end],
            lengths[run_end],
            ctx.legacy_identity_ranges,
          ) {
          touches_excised = true
        }
        run_end = run_end + 1
      }
      if touches_excised {
        for k = run_start; k < run_end; k = k + 1 {
          legacy_adj[k] = true
        }
      }
      run_start = run_end
    }
  }

  let insertions : Array[Json] = []
  for i = 0; i < count; i = i + 1 {
    if !deleted_arr[i] {
      continue
    }
    if ctx.explicit_deleted_ranges.length() > 0 {
      let overlaps = intersect_deleted_slice_with_explicit_ids(
        clients[i],
        clocks[i],
        lengths[i],
        ctx.explicit_deleted_ranges,
      )
      for ov in overlaps {
        let hit = match (
          if has_pre {
            lookup_saved_deleted_slice(
              saved_ranges,
              clients[i],
              ov.clock,
              ov.length,
            )
          } else {
            None
          }
        ) {
          Some(s) => Some(s)
          None =>
            if ctx.explicit_deleted_text_slices.length() > 0 {
              lookup_anchor_deleted_text_slice(
                ctx.explicit_deleted_text_slices,
                clients[i],
                ov.clock,
                ov.length,
              )
            } else {
              None
            }
        }
        match hit {
          Some(sl) =>
            if sl.str.length() > 0 {
              let merged_attrs = merge_restore_attributes(
                sl.attrs,
                attrs_at_item[i],
              )
              let ins : Map[String, Json] = Map([])
              ins["offset"] = j_int_val(offsets[i])
              ins["str"] = Json::string(sl.str)
              match merged_attrs {
                Some(m) => ins["attrs"] = Json::object(m)
                None => ()
              }
              insertions.push(Json::object(ins))
            }
          None => ()
        }
      }
    } else if legacy_adj[i] {
      match lookup_saved_deleted_slice(
        saved_ranges,
        clients[i],
        clocks[i],
        lengths[i],
      ) {
        Some(sl) =>
          if sl.str.length() > 0 {
            let merged_attrs = merge_restore_attributes(
              sl.attrs,
              attrs_at_item[i],
            )
            let ins : Map[String, Json] = Map([])
            ins["offset"] = j_int_val(offsets[i])
            ins["str"] = Json::string(sl.str)
            match merged_attrs {
              Some(m) => ins["attrs"] = Json::object(m)
              None => ()
            }
            insertions.push(Json::object(ins))
          }
        None => ()
      }
    }
  }
  let _ = n
  let rev_ins : Array[Json] = []
  for i = insertions.length() - 1; i >= 0; i = i - 1 {
    rev_ins.push(insertions[i])
  }
  let res : Map[String, Json] = Map([])
  res["insertions"] = Json::array(rev_ins)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for per-character format rollback on one `Y.XmlText` node.
/// Input JSON: `{ items: [{ client, clock, length, deleted, countable, fmtKey?, fmtVal? }], savedRanges: [...], context, beforeStateVector, frameDeletedIds }`
/// Output JSON: `{ formatReverts: [{ offset, length, attrs }] }`
#export_name("planRestoreTextFormatsJson")
pub fn plan_restore_text_formats_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"formatReverts\":[]}"
  }
  let ctx_obj = match j_get_obj(root, "context") {
    Some(m) => m
    None => return "{\"formatReverts\":[]}"
  }
  let ctx = parse_restore_context_obj(ctx_obj)
  let saved_ranges = parse_saved_pre_sync_ranges(root.get("savedRanges"))
  let has_pre = saved_ranges.length() > 0
  if ctx.explicit_format_changes.length() == 0 &&
    !(
      has_pre &&
      (
        ctx.legacy_format_created_ranges.length() > 0 ||
        ctx.legacy_format_deleted_ranges.length() > 0
      )
    ) {
    return "{\"formatReverts\":[]}"
  }
  let raw_items = match j_get_arr(root, "items") {
    Some(a) => a
    None => return "{\"formatReverts\":[]}"
  }
  let before_sv = parse_state_vector_map(root.get("beforeStateVector"))
  let frame_deleted_ids = parse_deleted_id_tuples_opt(
    root.get("frameDeletedIds"),
  ).unwrap_or([])

  let format_reverts : Array[Json] = []
  let post_active_attrs : Map[String, Json] = Map([])
  let active_format_from_revoked : Map[String, Bool] = Map([])
  let mut post_offset = 0

  for raw_it in raw_items {
    let it = match j_obj(raw_it) {
      Some(m) => m
      None => continue
    }
    let client = j_get_i64(it, "client").unwrap_or(0L)
    let clock = j_get_i64(it, "clock").unwrap_or(0L)
    let length = j_get_i64(it, "length").unwrap_or(0L)
    let deleted = j_get_bool(it, "deleted").unwrap_or(false)
    let countable = j_get_bool(it, "countable").unwrap_or(false)

    if !deleted && !countable {
      match j_get_str(it, "fmtKey") {
        Some(key) => {
          let is_revoked_mark = item_matches_identity_ranges(
            client,
            clock,
            length,
            ctx.legacy_format_created_ranges,
          )
          let fv = it.get("fmtVal").unwrap_or(Json::null())
          match fv {
            Null => post_active_attrs.remove(key)
            _ => post_active_attrs[key] = fv
          }
          active_format_from_revoked[key] = is_revoked_mark
        }
        None => ()
      }
    } else if deleted && !countable {
      let is_revoked_boundary = item_matches_identity_ranges(
          client,
          clock,
          length,
          ctx.legacy_format_created_ranges,
        ) ||
        (
          ctx.legacy_format_deleted_ranges.length() > 0 &&
          intersect_deleted_slice_with_explicit_ids(
            client,
            clock,
            1L,
            ctx.legacy_format_deleted_ranges,
          ).length() >
          0
        )
      if is_revoked_boundary {
        active_format_from_revoked.clear()
      }
    } else if !deleted && countable {
      if ctx.explicit_format_changes.length() > 0 {
        let item_end = clock + length - 1L
        for fc in ctx.explicit_format_changes {
          if fc.client != client {
            continue
          }
          let ov_start = max_i64(clock, fc.clock)
          let ov_end = min_i64(item_end, fc.clock + fc.len - 1L)
          if ov_start > ov_end {
            continue
          }
          let sub_len = ov_end - ov_start + 1L
          let pre_slice = if has_pre {
            lookup_saved_deleted_slice(saved_ranges, client, ov_start, sub_len)
          } else {
            None
          }
          let pre_mark : MarkIdTuple? = match pre_slice {
            Some(ps) =>
              match ps.attr_mark_ids {
                Some(m) => m.get(fc.key)
                None => None
              }
            None => None
          }
          let is_recorded_null = match fc.before_val {
            Null => true
            _ => false
          }
          let target_before_opt : Json? = if fc.has_before &&
            (
              pre_slice is None ||
              is_mark_created_in_current_frame(fc.before_mark_id, before_sv) ||
              (
                is_recorded_null &&
                was_mark_deleted_by_non_revoked_frame_tx(
                  pre_mark,
                  frame_deleted_ids,
                  ctx.explicit_deleted_ranges,
                )
              )
            ) {
            Some(fc.before_val)
          } else {
            match pre_slice {
              Some(ps) =>
                Some(
                  match ps.attrs {
                    Some(am) => am.get(fc.key).unwrap_or(Json::null())
                    None => Json::null()
                  },
                )
              None => None
            }
          }
          match target_before_opt {
            Some(target_before) => {
              let current_val = post_active_attrs
                .get(fc.key)
                .unwrap_or(Json::null())
              if json_stringify_equal(current_val, fc.after_val) &&
                !json_stringify_equal(target_before, current_val) {
                let am : Map[String, Json] = Map([])
                am[fc.key] = target_before
                let rev : Map[String, Json] = Map([])
                rev["offset"] = j_int_val(
                  post_offset + (ov_start - clock).to_int(),
                )
                rev["length"] = j_int_val(sub_len.to_int())
                rev["attrs"] = Json::object(am)
                format_reverts.push(Json::object(rev))
              }
            }
            None => ()
          }
        }
      }
      if has_pre &&
        (
          ctx.legacy_format_created_ranges.length() > 0 ||
          ctx.legacy_format_deleted_ranges.length() > 0
        ) {
        match lookup_saved_deleted_slice(saved_ranges, client, clock, length) {
          Some(pre_slice) => {
            let patch_attrs : Map[String, Json] = Map([])
            let mut needs_revert = false
            for key, owned_by_revoked in active_format_from_revoked {
              if !owned_by_revoked {
                continue
              }
              let before_val = match pre_slice.attrs {
                Some(am) => am.get(key).unwrap_or(Json::null())
                None => Json::null()
              }
              let after_val = post_active_attrs
                .get(key)
                .unwrap_or(Json::null())
              if !json_stringify_equal(before_val, after_val) {
                patch_attrs[key] = before_val
                needs_revert = true
              }
            }
            if ctx.legacy_format_deleted_ranges.length() > 0 {
              match pre_slice.attr_mark_ids {
                Some(mark_ids) =>
                  for key, mid in mark_ids {
                    if patch_attrs.contains(key) {
                      continue
                    }
                    if intersect_deleted_slice_with_explicit_ids(
                        mid.client,
                        mid.clock,
                        1L,
                        ctx.legacy_format_deleted_ranges,
                      ).length() ==
                      0 {
                      continue
                    }
                    let before_val = match pre_slice.attrs {
                      Some(am) => am.get(key).unwrap_or(Json::null())
                      None => Json::null()
                    }
                    let after_val = post_active_attrs
                      .get(key)
                      .unwrap_or(Json::null())
                    if !json_stringify_equal(before_val, after_val) {
                      patch_attrs[key] = before_val
                      needs_revert = true
                    }
                  }
                None => ()
              }
            }
            if needs_revert {
              let rev : Map[String, Json] = Map([])
              rev["offset"] = j_int_val(post_offset)
              rev["length"] = j_int_val(length.to_int())
              rev["attrs"] = Json::object(patch_attrs)
              format_reverts.push(Json::object(rev))
            }
          }
          None => ()
        }
      }
      post_offset = post_offset + length.to_int()
    }
  }

  let res : Map[String, Json] = Map([])
  res["formatReverts"] = Json::array(format_reverts)
  Json::object(res).stringify()
}

///|
fn has_live_item_in_range(
  live_item_ranges : Array[DeletedIdTuple],
  range : DeletedIdTuple,
) -> Bool {
  let min_clock = range.clock
  let max_clock = range.clock + range.len - 1L
  for item in live_item_ranges {
    let item_end = item.clock + item.len - 1L
    if item.client == range.client &&
      item.clock <= max_clock &&
      item_end >= min_clock {
      return true
    }
  }
  false
}

///|
fn has_live_format_changes_in_nodes(
  text_nodes : Array[Array[Json]],
  format_changes : Array[FormatChangeTuple],
) -> Bool {
  if format_changes.length() == 0 {
    return false
  }
  for fc in format_changes {
    let target_json = fc.after_val.stringify()
    let fc_end = fc.clock + fc.len - 1L
    let mut matched_chars = 0L
    for items in text_nodes {
      let active_attrs : Map[String, Json] = Map([])
      for raw_it in items {
        let it = match j_obj(raw_it) {
          Some(m) => m
          None => continue
        }
        let deleted = j_get_bool(it, "deleted").unwrap_or(false)
        let countable = j_get_bool(it, "countable").unwrap_or(false)
        if !deleted && !countable {
          match j_get_str(it, "fmtKey") {
            Some(fk) => {
              let fv = it.get("fmtVal").unwrap_or(Json::null())
              match fv {
                Null => active_attrs.remove(fk)
                _ => active_attrs[fk] = fv
              }
            }
            None => ()
          }
        }
        if !deleted && countable {
          let client = j_get_i64(it, "client").unwrap_or(0L)
          let clock = j_get_i64(it, "clock").unwrap_or(0L)
          let length = j_get_i64(it, "length").unwrap_or(0L)
          if client == fc.client && length > 0L {
            let ov_start = max_i64(clock, fc.clock)
            let ov_end = min_i64(clock + length - 1L, fc_end)
            if ov_start <= ov_end {
              let cur_val = active_attrs.get(fc.key).unwrap_or(Json::null())
              if cur_val.stringify() != target_json {
                return false
              }
              matched_chars = matched_chars + (ov_end - ov_start + 1L)
            }
          }
        }
      }
    }
    if matched_chars < fc.len {
      return false
    }
  }
  true
}

///|
fn has_live_element_attr_changes_in_map(
  elements_by_id : Map[String, Map[String, Json]],
  attr_changes : Array[ElementAttrChangeTuple],
) -> Bool {
  if attr_changes.length() == 0 {
    return false
  }
  for ac in attr_changes {
    let el_attrs = match elements_by_id.get(mark_key_i64(ac.client, ac.clock)) {
      Some(m) => m
      None => return false
    }
    let cur = match j_get_obj(el_attrs, ac.key) {
      Some(m) => m
      None => {
        if ac.after_present {
          return false
        }
        if !json_stringify_equal(Json::null(), ac.after_val) {
          return false
        }
        continue
      }
    }
    let cur_present = j_get_bool(cur, "present").unwrap_or(false)
    let cur_val = cur.get("value").unwrap_or(Json::null())
    if cur_present != ac.after_present || !json_stringify_equal(cur_val, ac.after_val) {
      return false
    }
  }
  true
}

///|
/// Effect-as-Data classifier for `classifyYjsRecoveryOps`.
/// Input JSON: `{ entries: [{ opId, revoked, text, hasAnchors, liveText, createdRange, formatChanges, attrChanges }], liveContainerItems: [[c, k, l], ...], liveTextNodes: [[{ client, clock, length, deleted, countable, fmtKey?, fmtVal? }]], liveElementAttrs: { "c:k": { [attr]: { present, value } } } }`
/// Output JSON: `{ live: [...], invalidated: [...] }`
#export_name("classifyYjsRecoveryOpsJson")
pub fn classify_yjs_recovery_ops_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"live\":[],\"invalidated\":[]}"
  }
  let entries = match j_get_arr(root, "entries") {
    Some(a) => a
    None => return "{\"live\":[],\"invalidated\":[]}"
  }
  let live_container_items = parse_deleted_id_tuples_opt(
    root.get("liveContainerItems"),
  ).unwrap_or([])
  let live_text_nodes : Array[Array[Json]] = []
  match j_get_arr(root, "liveTextNodes") {
    Some(nodes) =>
      for n in nodes {
        match j_arr(n) {
          Some(items) => live_text_nodes.push(items)
          None => ()
        }
      }
    None => ()
  }
  let live_elements : Map[String, Map[String, Json]] = Map([])
  match j_get_obj(root, "liveElementAttrs") {
    Some(m) =>
      for k, v in m {
        match j_obj(v) {
          Some(attrs) => live_elements[k] = attrs
          None => ()
        }
      }
    None => ()
  }

  let live : Array[String] = []
  let invalidated : Array[String] = []
  for raw_e in entries {
    let e = match j_obj(raw_e) {
      Some(m) => m
      None => continue
    }
    let op_id = match j_get_str(e, "opId") {
      Some(s) => if s.length() > 0 { s } else { continue }
      None => continue
    }
    if j_get_bool(e, "revoked").unwrap_or(false) {
      invalidated.push(op_id)
      continue
    }
    let created_range = match e.get("createdRange") {
      Some(v) => parse_single_id_tuple(v)
      None => None
    }
    let format_changes = parse_format_change_tuples_opt(e.get("formatChanges"))
    let attr_changes = parse_element_attr_change_tuples_opt(
      e.get("attrChanges"),
    )
    let text = j_get_str(e, "text").unwrap_or("")
    if text.length() == 0 {
      let ok_created = match created_range {
        Some(cr) => has_live_item_in_range(live_container_items, cr)
        None => false
      }
      let ok_fmt = match format_changes {
        Some(fc) =>
          fc.length() > 0 && has_live_format_changes_in_nodes(live_text_nodes, fc)
        None => false
      }
      let ok_attr = match attr_changes {
        Some(ac) =>
          ac.length() > 0 &&
          has_live_element_attr_changes_in_map(live_elements, ac)
        None => false
      }
      if ok_created || ok_fmt || ok_attr {
        live.push(op_id)
      } else {
        invalidated.push(op_id)
      }
      continue
    }
    if !j_get_bool(e, "hasAnchors").unwrap_or(false) {
      invalidated.push(op_id)
      continue
    }
    match j_get_str(e, "liveText") {
      Some(live_text) => {
        let fmt_ok = match format_changes {
          Some(fc) =>
            fc.length() == 0 ||
            has_live_format_changes_in_nodes(live_text_nodes, fc)
          None => true
        }
        let attr_ok = match attr_changes {
          Some(ac) =>
            ac.length() == 0 ||
            has_live_element_attr_changes_in_map(live_elements, ac)
          None => true
        }
        if live_text == text && fmt_ok && attr_ok {
          live.push(op_id)
        } else {
          invalidated.push(op_id)
        }
      }
      None => invalidated.push(op_id)
    }
  }
  let res : Map[String, Json] = Map([])
  res["live"] = j_str_array(live)
  res["invalidated"] = j_str_array(invalidated)
  Json::object(res).stringify()
}

///|
/// Pure planner for `collectLiveRecoveryOpIds`.
/// Input JSON: `{ body, liveYjsOpIds, invalidatedYjsOpIds, revokedYjsOpIds, hasExplicit, explicitRecoveryOpIds, pendingFlushRecoveryOps }`
/// Output JSON: `{ opIds, pendingFlushRecoveryOps }`
#export_name("collectLiveRecoveryOpIdsJson")
pub fn collect_live_recovery_op_ids_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"opIds\":[],\"pendingFlushRecoveryOps\":null}"
  }
  let body = j_get_str(root, "body").unwrap_or("")
  let blocked : Map[String, Bool] = Map([])
  for id in parse_string_array_opt(root.get("invalidatedYjsOpIds")) {
    blocked[id] = true
  }
  for id in parse_string_array_opt(root.get("revokedYjsOpIds")) {
    blocked[id] = true
  }
  let merged_seen : Map[String, Bool] = Map([])
  let merged : Array[String] = []
  let add_merged = fn(id : String) {
    if !blocked.contains(id) && !merged_seen.contains(id) {
      merged_seen[id] = true
      merged.push(id)
    }
  }
  for id in parse_string_array_opt(root.get("liveYjsOpIds")) {
    add_merged(id)
  }
  let has_explicit = j_get_bool(root, "hasExplicit").unwrap_or(false)
  let next_pending : Json = if has_explicit {
    let norm_seen : Map[String, Bool] = Map([])
    let norm : Array[String] = []
    for raw_id in parse_string_array_opt(root.get("explicitRecoveryOpIds")) {
      let trimmed = js_trim(raw_id)
      if trimmed.length() > 0 && !blocked.contains(trimmed) {
        add_merged(trimmed)
        if !norm_seen.contains(trimmed) {
          norm_seen[trimmed] = true
          norm.push(trimmed)
        }
      }
    }
    if norm.length() > 0 {
      let m : Map[String, Json] = Map([])
      m["body"] = Json::string(body)
      m["opIds"] = j_str_array(norm)
      Json::object(m)
    } else {
      Json::null()
    }
  } else {
    match j_get_obj(root, "pendingFlushRecoveryOps") {
      Some(po) => {
        if j_get_str(po, "body").unwrap_or("") == body {
          for id in parse_string_array_opt(po.get("opIds")) {
            add_merged(id)
          }
        }
        Json::object(po)
      }
      None => Json::null()
    }
  }
  let res : Map[String, Json] = Map([])
  res["opIds"] = j_str_array(merged)
  res["pendingFlushRecoveryOps"] = next_pending
  Json::object(res).stringify()
}

///|
/// Pure planner for `clearSettledRecoveryOpIds`.
#export_name("clearSettledRecoveryOpIdsJson")
pub fn clear_settled_recovery_op_ids_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"pendingFlushRecoveryOps\":null}"
  }
  let settled = parse_string_set_opt(root.get("settledIds"))
  let next_pending : Json = match j_get_obj(root, "pendingFlushRecoveryOps") {
    Some(po) => {
      let remaining : Array[String] = []
      for id in parse_string_array_opt(po.get("opIds")) {
        if !settled.contains(id) {
          remaining.push(id)
        }
      }
      if remaining.length() > 0 {
        let m : Map[String, Json] = Map([])
        m["body"] = po.get("body").unwrap_or(Json::string(""))
        m["opIds"] = j_str_array(remaining)
        Json::object(m)
      } else {
        Json::null()
      }
    }
    None => Json::null()
  }
  let res : Map[String, Json] = Map([])
  res["pendingFlushRecoveryOps"] = next_pending
  Json::object(res).stringify()
}

///|
/// Compute exact text slice spanning 1 or more `Y.XmlText` nodes (`readYjsRangeText`).
/// Input JSON: `{ sameNode, startNodeIdx, startIndex, endNodeIdx, endIndex, nodeTexts: [...] }`
/// Output JSON: `{ found: bool, text: string }`
#export_name("readYjsRangeTextJson")
pub fn read_yjs_range_text_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"found\":false,\"text\":\"\"}"
  }
  let texts = parse_string_array_opt(root.get("nodeTexts"))
  let start_node = j_get_int(root, "startNodeIdx").unwrap_or(-1)
  let end_node = j_get_int(root, "endNodeIdx").unwrap_or(-1)
  let start_idx = j_get_int(root, "startIndex").unwrap_or(0)
  let end_idx = j_get_int(root, "endIndex").unwrap_or(0)
  let same_node = j_get_bool(root, "sameNode").unwrap_or(false)
  if same_node {
    if start_node < 0 || start_node >= texts.length() || end_idx < start_idx {
      return "{\"found\":false,\"text\":\"\"}"
    }
    let res : Map[String, Json] = Map([])
    res["found"] = Json::boolean(true)
    res["text"] = Json::string(sub_str(texts[start_node], start_idx, end_idx))
    return Json::object(res).stringify()
  }
  let mut collecting = false
  let parts : Array[String] = []
  for i = 0; i < texts.length(); i = i + 1 {
    let raw = texts[i]
    if i == start_node {
      collecting = true
      parts.push(sub_str(raw, start_idx, raw.length()))
      continue
    }
    if !collecting {
      continue
    }
    if i == end_node {
      parts.push(sub_str(raw, 0, end_idx))
      let res : Map[String, Json] = Map([])
      res["found"] = Json::boolean(true)
      res["text"] = Json::string(join_strings(parts, ""))
      return Json::object(res).stringify()
    }
    parts.push(raw)
  }
  "{\"found\":false,\"text\":\"\"}"
}

///|
/// Plan exact `(nodeIndex, offset, length)` delete operations across `Y.XmlText` nodes (`deleteYjsRange`).
/// Input JSON: `{ sameNode, startNodeIdx, startIndex, endNodeIdx, endIndex, nodeLengths: [...] }`
/// Output JSON: `{ ops: [{ nodeIndex, offset, length }] }`
#export_name("planDeleteYjsRangeJson")
pub fn plan_delete_yjs_range_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"ops\":[]}"
  }
  let lens_raw = j_get_arr(root, "nodeLengths").unwrap_or([])
  let lens : Array[Int] = []
  for v in lens_raw {
    lens.push(j_int(v).unwrap_or(0))
  }
  let start_node = j_get_int(root, "startNodeIdx").unwrap_or(-1)
  let end_node = j_get_int(root, "endNodeIdx").unwrap_or(-1)
  let start_idx = j_get_int(root, "startIndex").unwrap_or(0)
  let end_idx = j_get_int(root, "endIndex").unwrap_or(0)
  let same_node = j_get_bool(root, "sameNode").unwrap_or(false)
  let ops : Array[Json] = []
  let push_op = fn(ni : Int, off : Int, ln : Int) {
    if ln > 0 {
      let m : Map[String, Json] = Map([])
      m["nodeIndex"] = j_int_val(ni)
      m["offset"] = j_int_val(off)
      m["length"] = j_int_val(ln)
      ops.push(Json::object(m))
    }
  }
  if same_node {
    if start_node >= 0 && start_node < lens.length() && end_idx > start_idx {
      push_op(start_node, start_idx, end_idx - start_idx)
    }
  } else {
    let mut deleting = false
    for i = 0; i < lens.length(); i = i + 1 {
      let ln = lens[i]
      if i == start_node {
        deleting = true
        if ln > start_idx {
          push_op(i, start_idx, ln - start_idx)
        }
        continue
      }
      if !deleting {
        continue
      }
      if i == end_node {
        if end_idx > 0 {
          push_op(i, 0, end_idx)
        }
        break
      }
      if ln > 0 {
        push_op(i, 0, ln)
      }
    }
  }
  let res : Map[String, Json] = Map([])
  res["ops"] = Json::array(ops)
  Json::object(res).stringify()
}

///|
/// Evaluate whether legacy text-match excision should execute when CRDT-identity excision matched nothing.
#export_name("shouldDeleteLegacyFallbackAnchor")
pub fn should_delete_legacy_fallback_anchor(
  excised_by_identity : Bool,
  has_created_range : Bool,
  has_pre_existing_on_start : Bool,
  start_item_differs_from_anchor : Bool,
  has_live_text : Bool,
  live_text : String,
  anchor_text : String,
) -> Bool {
  if excised_by_identity || has_created_range || !has_live_text {
    return false
  }
  if has_pre_existing_on_start && start_item_differs_from_anchor {
    return false
  }
  live_text == anchor_text
}
