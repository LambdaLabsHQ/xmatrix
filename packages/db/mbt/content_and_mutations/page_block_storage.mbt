///|
#export_name("mapPageBlockKind")
pub fn map_page_block_kind(node_type : String, has_norn_kind : Bool) -> String {
  if node_type == "heading" {
    "heading"
  } else if has_norn_kind {
    "program"
  } else {
    "prose"
  }
}

///|
#export_name("boundPageHeadingSlug")
pub fn bound_page_heading_slug(slug : String?) -> String? {
  match slug {
    None => None
    Some(s) =>
      if s.length() == 0 {
        None
      } else if s.length() <= 200 {
        Some(s)
      } else {
        Some(slice_str(s, 0, 200))
      }
  }
}

///|
#export_name("checkPageBlocksLimits")
pub fn check_page_blocks_limits(
  block_count : Int32,
  max_blocks : Int32,
  bodies : FixedArray[String],
  max_bytes : Int32,
) -> String? {
  if block_count > max_blocks {
    return Some("page_block_count_exceeds_" + max_blocks.to_string())
  }
  let cap = max_bytes.to_int()
  for body in bodies {
    if utf8_byte_len(body) > cap {
      return Some("block_body_exceeds_safety_limit")
    }
  }
  None
}

///|
fn lcs_match_hashes(
  old_hashes : Array[String],
  new_hashes : Array[String],
) -> Array[(Int, Int)] {
  let n = old_hashes.length()
  let m = new_hashes.length()
  if n == 0 || m == 0 {
    return []
  }
  let mut prefix = 0
  while prefix < n && prefix < m && old_hashes[prefix] == new_hashes[prefix] {
    prefix = prefix + 1
  }
  let mut suffix = 0
  while suffix < n - prefix &&
    suffix < m - prefix &&
    old_hashes[n - 1 - suffix] == new_hashes[m - 1 - suffix] {
    suffix = suffix + 1
  }
  let pairs : Array[(Int, Int)] = []
  for i = 0; i < prefix; i = i + 1 {
    pairs.push((i, i))
  }
  let mid_n = n - prefix - suffix
  let mid_m = m - prefix - suffix
  if mid_n > 0 && mid_m > 0 {
    if mid_n * mid_m <= 250_000 {
      let stride = mid_m + 1
      let dp = Array::make((mid_n + 1) * stride, 0)
      for i = mid_n - 1; i >= 0; i = i - 1 {
        let old_h = old_hashes[prefix + i]
        for j = mid_m - 1; j >= 0; j = j - 1 {
          if old_h == new_hashes[prefix + j] {
            dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1
          } else {
            let down = dp[(i + 1) * stride + j]
            let right = dp[i * stride + (j + 1)]
            dp[i * stride + j] = if down >= right { down } else { right }
          }
        }
      }
      let mut i = 0
      let mut j = 0
      while i < mid_n && j < mid_m {
        if old_hashes[prefix + i] == new_hashes[prefix + j] {
          pairs.push((prefix + i, prefix + j))
          i = i + 1
          j = j + 1
        } else if dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)] {
          i = i + 1
        } else {
          j = j + 1
        }
      }
    } else {
      let queues : Map[String, Array[Int]] = Map([])
      let heads : Map[String, Int] = Map([])
      for i = 0; i < mid_n; i = i + 1 {
        let h = old_hashes[prefix + i]
        match queues.get(h) {
          Some(q) => q.push(prefix + i)
          None => {
            queues[h] = [prefix + i]
            heads[h] = 0
          }
        }
      }
      let mut last_old = prefix - 1
      for j = 0; j < mid_m; j = j + 1 {
        let h = new_hashes[prefix + j]
        match queues.get(h) {
          None => continue
          Some(q) => {
            let mut head = heads.get(h).unwrap_or(0)
            while head < q.length() && q[head] <= last_old {
              head = head + 1
            }
            if head < q.length() {
              let matched_old = q[head]
              heads[h] = head + 1
              pairs.push((matched_old, prefix + j))
              last_old = matched_old
            } else {
              heads[h] = head
            }
          }
        }
      }
    }
  }
  for k = 0; k < suffix; k = k + 1 {
    pairs.push((n - suffix + k, m - suffix + k))
  }
  pairs
}

///|
fn pair_gap_indices(
  old_slugs : Array[String],
  old_kinds : Array[String],
  new_slugs : Array[String],
  new_kinds : Array[String],
  old_start : Int,
  old_end : Int,
  new_start : Int,
  new_end : Int,
) -> Array[(Int, Int)] {
  if old_start >= old_end || new_start >= new_end {
    return []
  }
  let paired_old : Map[Int, Bool] = Map([])
  let paired_new : Map[Int, Bool] = Map([])
  let pairs : Array[(Int, Int)] = []
  // Pass 1: exact heading slug match.
  for j = new_start; j < new_end; j = j + 1 {
    let slug = new_slugs[j]
    if slug.length() == 0 {
      continue
    }
    for i = old_start; i < old_end; i = i + 1 {
      if !paired_old.contains(i) && old_slugs[i] == slug {
        paired_old[i] = true
        paired_new[j] = true
        pairs.push((i, j))
        break
      }
    }
  }
  // Pass 2: same blockKind in order.
  for j = new_start; j < new_end; j = j + 1 {
    if paired_new.contains(j) {
      continue
    }
    let kind = new_kinds[j]
    for i = old_start; i < old_end; i = i + 1 {
      if !paired_old.contains(i) && old_kinds[i] == kind {
        paired_old[i] = true
        paired_new[j] = true
        pairs.push((i, j))
        break
      }
    }
  }
  // Pass 3: remaining unmatched blocks 1-to-1 in positional order.
  let rem_old : Array[Int] = []
  for i = old_start; i < old_end; i = i + 1 {
    if !paired_old.contains(i) {
      rem_old.push(i)
    }
  }
  let rem_new : Array[Int] = []
  for j = new_start; j < new_end; j = j + 1 {
    if !paired_new.contains(j) {
      rem_new.push(j)
    }
  }
  let count = if rem_old.length() < rem_new.length() {
    rem_old.length()
  } else {
    rem_new.length()
  }
  for k = 0; k < count; k = k + 1 {
    pairs.push((rem_old[k], rem_new[k]))
  }
  pairs
}

///|
#export_name("planPageBlockMatchingJson")
pub fn plan_page_block_matching_json(
  existing_json : String,
  incoming_json : String,
) -> String {
  let existing = parse_json_arr(existing_json).unwrap_or([])
  let incoming = parse_json_arr(incoming_json).unwrap_or([])
  let old_hashes : Array[String] = []
  let old_slugs : Array[String] = []
  let old_kinds : Array[String] = []
  let old_positions : Array[String] = []
  for item in existing {
    let m = match item {
      Object(o) => o
      _ => Map([])
    }
    old_hashes.push(json_as_str(m.get("contentHash")))
    old_slugs.push(json_as_str(m.get("headingSlug")))
    old_kinds.push(json_as_str(m.get("blockKind")))
    old_positions.push(json_as_str(m.get("position")))
  }
  let new_hashes : Array[String] = []
  let new_slugs : Array[String] = []
  let new_kinds : Array[String] = []
  for item in incoming {
    let m = match item {
      Object(o) => o
      _ => Map([])
    }
    new_hashes.push(json_as_str(m.get("contentHash")))
    new_slugs.push(json_as_str(m.get("headingSlug")))
    new_kinds.push(json_as_str(m.get("blockKind")))
  }
  let lcs = lcs_match_hashes(old_hashes, new_hashes)
  let matched_old : Array[Int] = Array::make(incoming.length(), -1)
  let matched_unchanged : Array[Bool] = Array::make(incoming.length(), false)
  let used_old : Map[Int, Bool] = Map([])
  let mut prev_old = 0
  let mut prev_new = 0
  for pair in lcs {
    let (old_idx, new_idx) = pair
    let gap = pair_gap_indices(
      old_slugs, old_kinds, new_slugs, new_kinds, prev_old, old_idx, prev_new, new_idx,
    )
    for gp in gap {
      matched_old[gp.1] = gp.0
      matched_unchanged[gp.1] = false
      used_old[gp.0] = true
    }
    matched_old[new_idx] = old_idx
    matched_unchanged[new_idx] = true
    used_old[old_idx] = true
    prev_old = old_idx + 1
    prev_new = new_idx + 1
  }
  let tail_gap = pair_gap_indices(
    old_slugs, old_kinds, new_slugs, new_kinds, prev_old, existing.length(), prev_new,
    incoming.length(),
  )
  for gp in tail_gap {
    matched_old[gp.1] = gp.0
    matched_unchanged[gp.1] = false
    used_old[gp.0] = true
  }
  // Anchor chain of strictly increasing existing positions
  let n = incoming.length()
  let anchors : Array[Json] = []
  let mut last_kept = ""
  for i = 0; i < n; i = i + 1 {
    let old_idx = matched_old[i]
    if old_idx >= 0 {
      let pos = old_positions[old_idx]
      if pos.length() > 0 && (last_kept.length() == 0 || pos > last_kept) {
        anchors.push(jstr(pos))
        last_kept = pos
      } else {
        anchors.push(jnull())
      }
    } else {
      anchors.push(jnull())
    }
  }
  let matches_json : Array[Json] = []
  for i = 0; i < n; i = i + 1 {
    let entry : Map[String, Json] = Map([])
    entry["oldIndex"] = jnum(matched_old[i].to_double())
    entry["unchanged"] = jbool(matched_unchanged[i])
    matches_json.push(jobj(entry))
  }
  let removed : Array[Json] = []
  for old_idx = 0; old_idx < existing.length(); old_idx = old_idx + 1 {
    if !used_old.contains(old_idx) {
      removed.push(jnum(old_idx.to_double()))
    }
  }
  let out : Map[String, Json] = Map([])
  out["anchors"] = jarr(anchors)
  out["matches"] = jarr(matches_json)
  out["removedIndices"] = jarr(removed)
  jobj(out).stringify()
}

///|
#export_name("finalizePageBlockDiffJson")
pub fn finalize_page_block_diff_json(
  existing_json : String,
  incoming_json : String,
  matching_json : String,
  positions : FixedArray[String],
  allocated_ids : FixedArray[String],
) -> String {
  let existing = parse_json_arr(existing_json).unwrap_or([])
  let incoming = parse_json_arr(incoming_json).unwrap_or([])
  let matching = parse_json_obj(matching_json).unwrap_or(Map([]))
  let matches = json_get_arr(matching, "matches").unwrap_or([])
  let removed_indices = json_get_arr(matching, "removedIndices").unwrap_or([])
  let created : Array[Json] = []
  let edited : Array[Json] = []
  let placement_updates : Array[Json] = []
  let ordered_blocks : Array[Json] = []
  let changed_block_ids : Array[Json] = []
  let mut alloc_cursor = 0
  for new_idx = 0; new_idx < incoming.length(); new_idx = new_idx + 1 {
    let next_block = match incoming[new_idx] {
      Object(o) => o
      _ => Map([])
    }
    let pos = positions[new_idx]
    let m = match matches[new_idx] {
      Object(o) => o
      _ => Map([])
    }
    let old_idx = json_get_num(m, "oldIndex").unwrap_or(-1.0).to_int()
    let unchanged = json_get_bool(m, "unchanged")
    if old_idx < 0 {
      let block_id = allocated_ids[alloc_cursor]
      alloc_cursor = alloc_cursor + 1
      let c : Map[String, Json] = Map([])
      c["blockId"] = jstr(block_id)
      c["body"] = next_block.get("body").unwrap_or(jstr(""))
      c["contentHash"] = next_block.get("contentHash").unwrap_or(jstr(""))
      c["blockKind"] = next_block.get("blockKind").unwrap_or(jstr("prose"))
      c["position"] = jstr(pos)
      c["headingSlug"] = next_block.get("headingSlug").unwrap_or(jnull())
      created.push(jobj(c))
      let ob : Map[String, Json] = Map([])
      ob["blockId"] = jstr(block_id)
      ob["revision"] = jnum(1.0)
      ordered_blocks.push(jobj(ob))
      changed_block_ids.push(jstr(block_id))
      continue
    }
    let old_block = match existing[old_idx] {
      Object(o) => o
      _ => Map([])
    }
    let old_id = json_as_str(old_block.get("blockId"))
    let old_pos = json_as_str(old_block.get("position"))
    let old_slug = old_block.get("headingSlug").unwrap_or(jnull())
    let new_slug = next_block.get("headingSlug").unwrap_or(jnull())
    let old_ver = json_as_num(old_block.get("entityVersion")).unwrap_or(1.0)
    let placement_changed = old_pos != pos || old_slug.stringify() != new_slug.stringify()
    if unchanged {
      if placement_changed {
        let pu : Map[String, Json] = Map([])
        pu["blockId"] = jstr(old_id)
        pu["position"] = jstr(pos)
        pu["headingSlug"] = new_slug
        placement_updates.push(jobj(pu))
        changed_block_ids.push(jstr(old_id))
      }
      let ob : Map[String, Json] = Map([])
      ob["blockId"] = jstr(old_id)
      ob["revision"] = jnum(old_ver)
      ordered_blocks.push(jobj(ob))
    } else {
      let next_ver = old_ver + 1.0
      let ed : Map[String, Json] = Map([])
      ed["blockId"] = jstr(old_id)
      ed["nextVersion"] = jnum(next_ver)
      ed["body"] = next_block.get("body").unwrap_or(jstr(""))
      ed["contentHash"] = next_block.get("contentHash").unwrap_or(jstr(""))
      ed["blockKind"] = next_block.get("blockKind").unwrap_or(jstr("prose"))
      ed["position"] = jstr(pos)
      ed["headingSlug"] = new_slug
      ed["placementChanged"] = jbool(placement_changed)
      edited.push(jobj(ed))
      let ob : Map[String, Json] = Map([])
      ob["blockId"] = jstr(old_id)
      ob["revision"] = jnum(next_ver)
      ordered_blocks.push(jobj(ob))
      changed_block_ids.push(jstr(old_id))
    }
  }
  let removed_ids : Array[Json] = []
  for idx_val in removed_indices {
    let old_idx = json_as_num(Some(idx_val)).unwrap_or(-1.0).to_int()
    if old_idx >= 0 && old_idx < existing.length() {
      let old_block = match existing[old_idx] {
        Object(o) => o
        _ => Map([])
      }
      let id = json_as_str(old_block.get("blockId"))
      removed_ids.push(jstr(id))
      changed_block_ids.push(jstr(id))
    }
  }
  let out : Map[String, Json] = Map([])
  out["created"] = jarr(created)
  out["edited"] = jarr(edited)
  out["placementUpdates"] = jarr(placement_updates)
  out["removedBlockIds"] = jarr(removed_ids)
  out["orderedBlocks"] = jarr(ordered_blocks)
  out["changedBlockIds"] = jarr(changed_block_ids)
  jobj(out).stringify()
}

///|
#export_name("buildActiveBlocksAfterDiffJson")
pub fn build_active_blocks_after_diff_json(
  existing_json : String,
  plan_json : String,
  next_local_seq : Double,
) -> String {
  let existing = parse_json_arr(existing_json).unwrap_or([])
  let plan = parse_json_obj(plan_json).unwrap_or(Map([]))
  let existing_by_id : Map[String, Map[String, Json]] = Map([])
  for item in existing {
    match item {
      Object(o) => existing_by_id[json_as_str(o.get("blockId"))] = o
      _ => ()
    }
  }
  let created_by_id : Map[String, Map[String, Json]] = Map([])
  let created = json_get_arr(plan, "created").unwrap_or([])
  for idx = 0; idx < created.length(); idx = idx + 1 {
    match created[idx] {
      Object(b) => {
        let id = json_as_str(b.get("blockId"))
        let stored : Map[String, Json] = Map([])
        stored["blockId"] = jstr(id)
        stored["position"] = b.get("position").unwrap_or(jstr(""))
        stored["localSequence"] = jnum(next_local_seq + idx.to_double())
        stored["headingSlug"] = b.get("headingSlug").unwrap_or(jnull())
        stored["entityVersion"] = jnum(1.0)
        stored["blockKind"] = b.get("blockKind").unwrap_or(jstr("prose"))
        stored["contentHash"] = b.get("contentHash").unwrap_or(jstr(""))
        stored["body"] = b.get("body").unwrap_or(jstr(""))
        created_by_id[id] = stored
      }
      _ => ()
    }
  }
  let edited_by_id : Map[String, Map[String, Json]] = Map([])
  for item in json_get_arr(plan, "edited").unwrap_or([]) {
    match item {
      Object(b) => edited_by_id[json_as_str(b.get("blockId"))] = b
      _ => ()
    }
  }
  let placement_by_id : Map[String, Map[String, Json]] = Map([])
  for item in json_get_arr(plan, "placementUpdates").unwrap_or([]) {
    match item {
      Object(u) => placement_by_id[json_as_str(u.get("blockId"))] = u
      _ => ()
    }
  }
  let active : Array[Json] = []
  for entry_val in json_get_arr(plan, "orderedBlocks").unwrap_or([]) {
    let entry = match entry_val {
      Object(o) => o
      _ => continue
    }
    let id = json_as_str(entry.get("blockId"))
    match created_by_id.get(id) {
      Some(c) => {
        active.push(jobj(c))
        continue
      }
      None => ()
    }
    let ex = match existing_by_id.get(id) {
      Some(e) => e
      None => continue
    }
    match edited_by_id.get(id) {
      Some(ed) => {
        let updated : Map[String, Json] = Map([])
        updated["blockId"] = jstr(id)
        updated["position"] = ed.get("position").unwrap_or(jstr(""))
        updated["localSequence"] = ex.get("localSequence").unwrap_or(jnum(0.0))
        updated["headingSlug"] = ed.get("headingSlug").unwrap_or(jnull())
        updated["entityVersion"] = ed.get("nextVersion").unwrap_or(jnum(1.0))
        updated["blockKind"] = ed.get("blockKind").unwrap_or(jstr("prose"))
        updated["contentHash"] = ed.get("contentHash").unwrap_or(jstr(""))
        updated["body"] = ed.get("body").unwrap_or(jstr(""))
        active.push(jobj(updated))
        continue
      }
      None => ()
    }
    match placement_by_id.get(id) {
      Some(pu) => {
        let updated : Map[String, Json] = Map([])
        for k, v in ex {
          updated[k] = v
        }
        updated["position"] = pu.get("position").unwrap_or(jstr(""))
        updated["headingSlug"] = pu.get("headingSlug").unwrap_or(jnull())
        active.push(jobj(updated))
      }
      None => active.push(jobj(ex))
    }
  }
  jarr(active).stringify()
}

///|
pub(all) struct PagePrimaryAuthor {
  kind : String
  id : String
}

///|
#export_name("resolvePrimaryPageAuthorJson")
pub fn resolve_primary_page_author_json(authors_json : String) -> PagePrimaryAuthor {
  match parse_json_arr(authors_json) {
    Some(arr) =>
      if arr.length() > 0 {
        match arr[0] {
          Object(first) => {
            let kind = json_get_str(first, "kind").unwrap_or("")
            let id = json_get_str(first, "id").unwrap_or("")
            if (kind == "user" || kind == "agent") && id.length() > 0 {
              return { kind, id }
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  { kind: "user", id: "system" }
}

///|
#export_name("buildPageBlockPreviewJson")
pub fn build_page_block_preview_json(body : String) -> String {
  let out : Map[String, Json] = Map([])
  out["bodyPreview"] = jstr(slice_str(body, 0, 500))
  jobj(out).stringify()
}

///|
#export_name("extractPageManifestPairsJson")
pub fn extract_page_manifest_pairs_json(
  order_json : String,
  revisions_json : String,
) -> String {
  let order = match parse_json_arr(order_json) {
    Some(a) => a
    None => return "[]"
  }
  let rev_map = parse_json_obj(revisions_json).unwrap_or(Map([]))
  let pairs : Array[Json] = []
  for item in order {
    match item {
      String(id) =>
        match json_as_num(rev_map.get(id)) {
          Some(rev) =>
            if is_safe_int(rev) && rev >= 1.0 {
              pairs.push(jarr([jstr(id), jstr(rev.to_int64().to_string())]))
            }
          None => ()
        }
      _ => ()
    }
  }
  jarr(pairs).stringify()
}

///|
#export_name("mapStoredPageBlockRowsJson")
pub fn map_stored_page_block_rows_json(rows_json : String) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let out : Array[Json] = []
  for row_val in rows {
    let row = match row_val {
      Object(o) => o
      _ => continue
    }
    let kind_raw = json_get_str(row, "block_kind").unwrap_or("")
    let kind = if kind_raw == "heading" || kind_raw == "program" {
      kind_raw
    } else {
      "prose"
    }
    let item : Map[String, Json] = Map([])
    item["blockId"] = jstr(json_as_str(row.get("block_id")))
    item["position"] = jstr(json_as_str(row.get("position")))
    item["localSequence"] = jnum(json_as_num(row.get("local_sequence")).unwrap_or(0.0))
    item["headingSlug"] = match row.get("heading_slug") {
      Some(String(s)) => jstr(s)
      _ => jnull()
    }
    item["entityVersion"] = jnum(json_as_num(row.get("entity_version")).unwrap_or(1.0))
    item["blockKind"] = jstr(kind)
    item["contentHash"] = jstr(json_as_str(row.get("content_hash")))
    item["body"] = jstr(json_get_str(row, "body").unwrap_or(""))
    out.push(jobj(item))
  }
  jarr(out).stringify()
}

///|
#export_name("buildPageCreatedColumnsJson")
pub fn build_page_created_columns_json(
  created_json : String,
  next_timeline_seq : Double,
  next_local_seq : Double,
) -> String {
  let created = parse_json_arr(created_json).unwrap_or([])
  let block_ids : Array[Json] = []
  let timeline_seqs : Array[Json] = []
  let local_seqs : Array[Json] = []
  let content_hashes : Array[Json] = []
  let payload_refs : Array[Json] = []
  let rank_seqs : Array[Json] = []
  let block_kinds : Array[Json] = []
  let previews : Array[Json] = []
  let bodies : Array[Json] = []
  let positions : Array[Json] = []
  let slugs : Array[Json] = []
  for i = 0; i < created.length(); i = i + 1 {
    let b = match created[i] {
      Object(o) => o
      _ => continue
    }
    let bid = json_as_str(b.get("blockId"))
    let hash = json_as_str(b.get("contentHash"))
    let body = json_as_str(b.get("body"))
    block_ids.push(jstr(bid))
    timeline_seqs.push(jstr((next_timeline_seq + i.to_double()).to_int64().to_string()))
    local_seqs.push(jstr((next_local_seq + i.to_double()).to_int64().to_string()))
    content_hashes.push(jstr(hash))
    payload_refs.push(jstr("inline:" + hash))
    rank_seqs.push(jstr("pblk:" + bid))
    block_kinds.push(b.get("blockKind").unwrap_or(jstr("prose")))
    previews.push(jstr(build_page_block_preview_json(body)))
    bodies.push(jstr(body))
    positions.push(b.get("position").unwrap_or(jstr("")))
    slugs.push(b.get("headingSlug").unwrap_or(jnull()))
  }
  let out : Map[String, Json] = Map([])
  out["blockIds"] = jarr(block_ids)
  out["timelineSeqs"] = jarr(timeline_seqs)
  out["localSeqs"] = jarr(local_seqs)
  out["contentHashes"] = jarr(content_hashes)
  out["payloadRefs"] = jarr(payload_refs)
  out["rankSeqs"] = jarr(rank_seqs)
  out["blockKinds"] = jarr(block_kinds)
  out["previews"] = jarr(previews)
  out["bodies"] = jarr(bodies)
  out["positions"] = jarr(positions)
  out["slugs"] = jarr(slugs)
  jobj(out).stringify()
}

///|
#export_name("buildPageContainerManifestJson")
pub fn build_page_container_manifest_json(
  ordered_blocks_json : String,
  changed_block_ids : FixedArray[String],
  max_blocks : Int32,
) -> String {
  let ordered = parse_json_arr(ordered_blocks_json).unwrap_or([])
  let order : Array[Json] = []
  let block_revisions : Map[String, Json] = Map([])
  for val in ordered {
    let item = match val {
      Object(o) => o
      _ => continue
    }
    let bid = json_as_str(item.get("blockId"))
    let rev = json_as_num(item.get("revision")).unwrap_or(1.0)
    order.push(jstr(bid))
    block_revisions[bid] = jnum(rev)
  }
  let cap = if changed_block_ids.length() > max_blocks.to_int() {
    max_blocks.to_int()
  } else {
    changed_block_ids.length()
  }
  let changed : Array[Json] = []
  for i = 0; i < cap; i = i + 1 {
    changed.push(jstr(changed_block_ids[i]))
  }
  let out : Map[String, Json] = Map([])
  out["order"] = jarr(order)
  out["blockRevisions"] = jobj(block_revisions)
  out["changedBlockIds"] = jarr(changed)
  jobj(out).stringify()
}
