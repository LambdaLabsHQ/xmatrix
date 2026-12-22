///|
/// Exact Yjs YATA `Item.integrate` conflict-resolution loop and recursive
/// `mergeSavedWithRecordedXmlNode` CRDT merger for `ChannelBlockSession`.

///|
priv struct ClockOverlap {
  clock : Int64
  length : Int64
}

///|
priv struct IdentityRange {
  client : Int64
  min_clock : Int64
  max_clock : Int64
}

///|
priv struct SavedPreSyncTextRange {
  client : Int64
  start_clock : Int64
  end_clock : Int64
  str : String
  attrs : Map[String, Json]?
  attr_mark_ids : Map[String, MarkIdTuple]?
}

///|
priv struct SavedTextSliceHit {
  str : String
  attrs : Map[String, Json]?
  attr_mark_ids : Map[String, MarkIdTuple]?
}

///|
fn intersect_deleted_slice_with_explicit_ids(
  client : Int64,
  clock : Int64,
  length : Int64,
  explicit_deleted_ranges : Array[DeletedIdTuple],
) -> Array[ClockOverlap] {
  let item_end = clock + length - 1L
  let overlaps : Array[ClockOverlap] = []
  for r in explicit_deleted_ranges {
    if r.client != client {
      continue
    }
    let ov_start = max_i64(clock, r.clock)
    let ov_end = min_i64(item_end, r.clock + r.len - 1L)
    if ov_start <= ov_end {
      overlaps.push({ clock: ov_start, length: ov_end - ov_start + 1L })
    }
  }
  overlaps.sort_by(fn(a, b) { a.clock.compare(b.clock) })
  overlaps
}

///|
fn item_matches_identity_ranges(
  client : Int64,
  clock : Int64,
  length : Int64,
  ranges : Array[IdentityRange],
) -> Bool {
  let item_end = clock + length - 1L
  for r in ranges {
    if client == r.client && clock <= r.max_clock && item_end >= r.min_clock {
      return true
    }
  }
  false
}

///|
fn is_mark_created_in_current_frame(
  mark_id : MarkIdTuple?,
  before_sv : Map[Int64, Int64]?,
) -> Bool {
  match (mark_id, before_sv) {
    (Some(m), Some(sv)) => {
      let prev = sv.get(m.client).unwrap_or(0L)
      m.clock >= prev
    }
    _ => false
  }
}

///|
fn was_mark_deleted_by_non_revoked_frame_tx(
  mark_id : MarkIdTuple?,
  frame_deleted_ids : Array[DeletedIdTuple],
  explicit_deleted_ranges : Array[DeletedIdTuple],
) -> Bool {
  if frame_deleted_ids.length() == 0 || explicit_deleted_ranges.length() == 0 {
    return false
  }
  match mark_id {
    Some(m) =>
      intersect_deleted_slice_with_explicit_ids(
        m.client,
        m.clock,
        1L,
        frame_deleted_ids,
      ).length() >
      0 &&
      intersect_deleted_slice_with_explicit_ids(
        m.client,
        m.clock,
        1L,
        explicit_deleted_ranges,
      ).length() ==
      0
    None => false
  }
}

///|
fn lookup_saved_deleted_slice(
  ranges : Array[SavedPreSyncTextRange],
  client : Int64,
  clock : Int64,
  length : Int64,
) -> SavedTextSliceHit? {
  for r in ranges {
    if r.client != client {
      continue
    }
    if clock >= r.start_clock && clock + length - 1L <= r.end_clock {
      let start_idx = (clock - r.start_clock).to_int()
      let end_idx = start_idx + length.to_int()
      return Some({
        str: sub_str(r.str, start_idx, end_idx),
        attrs: r.attrs,
        attr_mark_ids: r.attr_mark_ids,
      })
    }
  }
  None
}

///|
fn lookup_anchor_deleted_text_slice(
  slices : Array[DeletedTextSliceTuple],
  client : Int64,
  clock : Int64,
  length : Int64,
) -> SavedTextSliceHit? {
  for sl in slices {
    if sl.client != client {
      continue
    }
    if clock >= sl.clock && clock + length - 1L <= sl.clock + sl.len - 1L {
      let start_idx = (clock - sl.clock).to_int()
      let end_idx = start_idx + length.to_int()
      return Some({
        str: sub_str(sl.str, start_idx, end_idx),
        attrs: sl.attrs,
        attr_mark_ids: None,
      })
    }
  }
  None
}

///|
fn merge_restore_attributes(
  saved_attrs : Map[String, Json]?,
  live_active_attrs : Map[String, Json],
) -> Map[String, Json]? {
  let out : Map[String, Json] = match saved_attrs {
    Some(m) => j_copy_obj(m)
    None => Map([])
  }
  for k, _ in live_active_attrs {
    let in_saved = match saved_attrs {
      Some(m) => m.contains(k)
      None => false
    }
    if !in_saved {
      out[k] = Json::null()
    }
  }
  if out.length() > 0 { Some(out) } else { None }
}

///|
fn mark_tuple_opt_key(id : MarkIdTuple?) -> String? {
  match id {
    Some(m) => Some(mark_key_i64(m.client, m.clock))
    None => None
  }
}

///|
fn[T] integrate_yata_entry(
  merged : Array[T],
  item : T,
  item_client : Int64,
  item_origin_key : String?,
  item_right_origin_key : String?,
  get_key : (T) -> String?,
  get_client : (T) -> Int64?,
  get_origin_key : (T) -> String?,
  get_right_origin_key : (T) -> String?,
) -> Unit {
  let len = merged.length()
  let mut prev_idx = -1
  match item_origin_key {
    Some(ok) =>
      for i = 0; i < len; i = i + 1 {
        if get_key(merged[i]) == Some(ok) {
          prev_idx = i
          break
        }
      }
    None => ()
  }
  let mut found_right = -1
  match item_right_origin_key {
    Some(rk) =>
      for i = prev_idx + 1; i < len; i = i + 1 {
        if get_key(merged[i]) == Some(rk) {
          found_right = i
          break
        }
      }
    None => ()
  }
  let bound_right = if found_right == -1 { len } else { found_right }
  let mut insert_at = prev_idx + 1
  let items_before_origin : Map[String, Bool] = Map([])
  let conflicting_items : Map[String, Bool] = Map([])
  for scan = prev_idx + 1; scan < bound_right; scan = scan + 1 {
    let o = merged[scan]
    match get_key(o) {
      Some(o_key) => {
        items_before_origin[o_key] = true
        conflicting_items[o_key] = true
      }
      None => ()
    }
    let o_origin = get_origin_key(o)
    let o_client = get_client(o)
    if o_origin == item_origin_key {
      match o_client {
        Some(oc) =>
          if oc < item_client {
            insert_at = scan + 1
            conflicting_items.clear()
          } else if get_right_origin_key(o) == item_right_origin_key {
            break
          }
        None =>
          if get_right_origin_key(o) == item_right_origin_key {
            break
          }
      }
    } else {
      match o_origin {
        Some(oo) =>
          if items_before_origin.contains(oo) {
            if !conflicting_items.contains(oo) {
              insert_at = scan + 1
              conflicting_items.clear()
            }
          } else {
            break
          }
        None => break
      }
    }
  }
  merged.insert(insert_at, item)
}

///|
fn[T] integrate_pending_yata_entries(
  merged : Array[T],
  pending_input : Array[T],
  existing_keys : Map[String, Bool],
  get_key : (T) -> String?,
  get_client : (T) -> Int64?,
  get_clock : (T) -> Int64,
  get_origin_key : (T) -> String?,
  get_right_origin_key : (T) -> String?,
) -> Unit {
  let pending : Array[T] = []
  for p in pending_input {
    pending.push(p)
  }
  pending.sort_by(fn(a, b) {
    let ca = get_client(a).unwrap_or(0L)
    let cb = get_client(b).unwrap_or(0L)
    let c_cmp = ca.compare(cb)
    if c_cmp != 0 { c_cmp } else { get_clock(a).compare(get_clock(b)) }
  })
  let pending_keys : Map[String, Bool] = Map([])
  for p in pending {
    match get_key(p) {
      Some(k) => pending_keys[k] = true
      None => ()
    }
  }
  while pending.length() > 0 {
    let mut idx = -1
    for i = 0; i < pending.length(); i = i + 1 {
      let p = pending[i]
      let orig_ok = match get_origin_key(p) {
        Some(k) => !pending_keys.contains(k)
        None => true
      }
      let rorig_ok = match get_right_origin_key(p) {
        Some(k) => !pending_keys.contains(k)
        None => true
      }
      if orig_ok && rorig_ok {
        idx = i
        break
      }
    }
    if idx == -1 {
      idx = 0
    }
    let entry = pending.remove(idx)
    let key = get_key(entry)
    match key {
      Some(k) => {
        pending_keys.remove(k)
        if existing_keys.contains(k) {
          continue
        }
      }
      None => ()
    }
    let client = match get_client(entry) {
      Some(c) => c
      None => continue
    }
    integrate_yata_entry(
      merged,
      entry,
      client,
      get_origin_key(entry),
      get_right_origin_key(entry),
      get_key,
      get_client,
      get_origin_key,
      get_right_origin_key,
    )
    match key {
      Some(k) => existing_keys[k] = true
      None => ()
    }
  }
}

///|
priv struct YataCharEntry {
  key : String
  client : Int64
  clock : Int64
  ch : String
  deleted : Bool
  fmt : (String, Json)?
  attrs : Map[String, Json]
  attr_mark_ids : Map[String, MarkIdTuple]
  is_new : Bool
  has_explicit_origins : Bool
  origin_key : String?
  right_origin_key : String?
}

///|
priv struct YataAttrNode {
  key : String
  client : Int64
  clock : Int64
  deleted : Bool
  val : Json
  origin_key : String?
  right_origin_key : String?
}

///|
fn xml_node_id(node : SerializedXmlNode) -> MarkIdTuple? {
  match node {
    SerializedXmlNode::Del(id~, ..) => Some(id)
    SerializedXmlNode::Text(id~, ..) => id
    SerializedXmlNode::El(id~, ..) => id
  }
}

///|
fn xml_node_origin(node : SerializedXmlNode) -> MarkIdTuple? {
  match node {
    SerializedXmlNode::Del(origin~, ..) => origin
    SerializedXmlNode::Text(origin~, ..) => origin
    SerializedXmlNode::El(origin~, ..) => origin
  }
}

///|
fn xml_node_right_origin(node : SerializedXmlNode) -> MarkIdTuple? {
  match node {
    SerializedXmlNode::Del(right_origin~, ..) => right_origin
    SerializedXmlNode::Text(right_origin~, ..) => right_origin
    SerializedXmlNode::El(right_origin~, ..) => right_origin
  }
}

///|
fn xml_node_has_explicit_origins(node : SerializedXmlNode) -> Bool {
  match node {
    SerializedXmlNode::Del(has_origin~, has_right_origin~, ..) =>
      has_origin || has_right_origin
    SerializedXmlNode::Text(has_origin~, has_right_origin~, ..) =>
      has_origin || has_right_origin
    SerializedXmlNode::El(has_origin~, has_right_origin~, ..) =>
      has_origin || has_right_origin
  }
}

///|
fn xml_node_with_origins(
  node : SerializedXmlNode,
  has_origin : Bool,
  origin : MarkIdTuple?,
  has_right_origin : Bool,
  right_origin : MarkIdTuple?,
) -> SerializedXmlNode {
  match node {
    SerializedXmlNode::Del(id~, ..) =>
      SerializedXmlNode::Del(
        id~,
        has_origin~,
        origin~,
        has_right_origin~,
        right_origin~,
      )
    SerializedXmlNode::Text(id~, runs~, ..) =>
      SerializedXmlNode::Text(
        id~,
        has_origin~,
        origin~,
        has_right_origin~,
        right_origin~,
        runs~,
      )
    SerializedXmlNode::El(
      id~,
      name~,
      attrs~,
      attr_mark_ids~,
      attr_history~,
      children~,
      ..
    ) =>
      SerializedXmlNode::El(
        id~,
        has_origin~,
        origin~,
        has_right_origin~,
        right_origin~,
        name~,
        attrs~,
        attr_mark_ids~,
        attr_history~,
        children~,
      )
  }
}

///|
fn merge_saved_with_recorded_xml_node(
  saved : SerializedXmlNode,
  recorded : SerializedXmlNode?,
  before_sv : Map[Int64, Int64]?,
  frame_deleted_ids : Array[DeletedIdTuple],
  explicit_deleted_ranges : Array[DeletedIdTuple],
) -> SerializedXmlNode {
  let deleted_by_tx1 = fn(client : Int64, clock : Int64) -> Bool {
    was_mark_deleted_by_non_revoked_frame_tx(
      Some({ client, clock }),
      frame_deleted_ids,
      explicit_deleted_ranges,
    )
  }
  match (saved, recorded) {
    (
      SerializedXmlNode::Text(id=saved_id, runs=saved_runs, ..),
      None | Some(SerializedXmlNode::Text(..)),
    ) => {
      let rec_runs_opt : Array[SerializedTextRun]? = match recorded {
        Some(SerializedXmlNode::Text(runs~, ..)) => Some(runs)
        _ => None
      }
      match rec_runs_opt {
        Some(rec_runs) =>
          for r in rec_runs {
            if !r.has_id {
              return recorded.unwrap()
            }
          }
        None => ()
      }
      let expand_runs = fn(
        runs : Array[SerializedTextRun],
        mark_tx1_deleted : Bool,
      ) -> Array[YataCharEntry] {
        let chars : Array[YataCharEntry] = []
        for run in runs {
          if !run.has_id {
            continue
          }
          let run_origin_key = mark_tuple_opt_key(run.origin)
          let run_right_origin_key = mark_tuple_opt_key(run.right_origin)
          if run.str.length() == 0 {
            match run.format_op {
              Some(fmt_op) => {
                chars.push({
                  key: mark_key_i64(run.client, run.clock),
                  client: run.client,
                  clock: run.clock,
                  ch: "",
                  deleted: mark_tx1_deleted &&
                  deleted_by_tx1(run.client, run.clock),
                  fmt: Some(fmt_op),
                  attrs: Map([]),
                  attr_mark_ids: Map([]),
                  is_new: is_mark_created_in_current_frame(
                    Some({ client: run.client, clock: run.clock }),
                    before_sv,
                  ),
                  has_explicit_origins: run.has_origins,
                  origin_key: run_origin_key,
                  right_origin_key: run_right_origin_key,
                })
                continue
              }
              None => ()
            }
            if run.has_tombstone_len && run.tombstone_len > 0L {
              let tlen = run.tombstone_len.to_int()
              for i = 0; i < tlen; i = i + 1 {
                let ch_clock = run.clock + i.to_int64()
                chars.push({
                  key: mark_key_i64(run.client, ch_clock),
                  client: run.client,
                  clock: ch_clock,
                  ch: "",
                  deleted: true,
                  fmt: None,
                  attrs: Map([]),
                  attr_mark_ids: Map([]),
                  is_new: is_mark_created_in_current_frame(
                    Some({ client: run.client, clock: ch_clock }),
                    before_sv,
                  ),
                  has_explicit_origins: run.has_origins,
                  origin_key: if i == 0 {
                    run_origin_key
                  } else {
                    Some(mark_key_i64(run.client, ch_clock - 1L))
                  },
                  right_origin_key: run_right_origin_key,
                })
              }
              continue
            }
          }
          let slen = run.str.length()
          for i = 0; i < slen; i = i + 1 {
            let ch_clock = run.clock + i.to_int64()
            let is_del = mark_tx1_deleted &&
              deleted_by_tx1(run.client, ch_clock)
            let next_attrs : Map[String, Json] = match run.attrs {
              Some(m) => j_copy_obj(m)
              None => Map([])
            }
            let next_marks : Map[String, MarkIdTuple] = Map([])
            match run.attr_mark_ids {
              Some(mm) =>
                for mk, mv in mm {
                  next_marks[mk] = mv
                }
              None => ()
            }
            if mark_tx1_deleted && recorded is None && !is_del {
              let to_remove : Array[String] = []
              for mk, mv in next_marks {
                if deleted_by_tx1(mv.client, mv.clock) {
                  to_remove.push(mk)
                }
              }
              for rk in to_remove {
                next_attrs.remove(rk)
                next_marks.remove(rk)
              }
            }
            chars.push({
              key: mark_key_i64(run.client, ch_clock),
              client: run.client,
              clock: ch_clock,
              ch: sub_str(run.str, i, i + 1),
              deleted: is_del,
              fmt: None,
              attrs: next_attrs,
              attr_mark_ids: next_marks,
              is_new: is_mark_created_in_current_frame(
                Some({ client: run.client, clock: ch_clock }),
                before_sv,
              ),
              has_explicit_origins: run.has_origins,
              origin_key: if i == 0 {
                run_origin_key
              } else {
                Some(mark_key_i64(run.client, ch_clock - 1L))
              },
              right_origin_key: run_right_origin_key,
            })
          }
        }
        chars
      }
      let mut all_saved_origins = true
      for r in saved_runs {
        if !r.has_origins {
          all_saved_origins = false
          break
        }
      }
      let mut all_rec_origins = true
      match rec_runs_opt {
        Some(rr) =>
          for r in rr {
            if !r.has_origins {
              all_rec_origins = false
              break
            }
          }
        None => ()
      }
      let use_format_stream = all_saved_origins && all_rec_origins
      let merged_chars = expand_runs(saved_runs, true)
      match rec_runs_opt {
        Some(rec_runs) => {
          let recorded_chars = expand_runs(rec_runs, false)
          if !use_format_stream {
            let rec_pre_map : Map[String, YataCharEntry] = Map([])
            for rc in recorded_chars {
              if !rc.is_new && !rc.deleted {
                rec_pre_map[rc.key] = rc
              }
            }
            for mc in merged_chars {
              if mc.deleted {
                continue
              }
              match rec_pre_map.get(mc.key) {
                Some(rec) => {
                  let drop_keys : Array[String] = []
                  for k, mid in mc.attr_mark_ids {
                    if !rec.attrs.contains(k) &&
                      deleted_by_tx1(mid.client, mid.clock) {
                      drop_keys.push(k)
                    }
                  }
                  for dk in drop_keys {
                    mc.attrs.remove(dk)
                    mc.attr_mark_ids.remove(dk)
                  }
                  for k, v in rec.attrs {
                    let rec_mark = rec.attr_mark_ids.get(k)
                    if is_mark_created_in_current_frame(rec_mark, before_sv) {
                      mc.attrs[k] = v
                      match rec_mark {
                        Some(rm) => mc.attr_mark_ids[k] = rm
                        None => ()
                      }
                    }
                  }
                }
                None => ()
              }
            }
          }
          let existing_keys : Map[String, Bool] = Map([])
          for m in merged_chars {
            existing_keys[m.key] = true
          }
          let new_with_origins : Array[YataCharEntry] = []
          for i = 0; i < recorded_chars.length(); i = i + 1 {
            let rc = recorded_chars[i]
            if !rc.is_new || existing_keys.contains(rc.key) {
              continue
            }
            if rc.has_explicit_origins {
              new_with_origins.push(rc)
            } else {
              let prev_key : String? = if i > 0 {
                Some(recorded_chars[i - 1].key)
              } else {
                None
              }
              let mut next_key : String? = None
              for f = i + 1; f < recorded_chars.length(); f = f + 1 {
                if !recorded_chars[f].is_new {
                  next_key = Some(recorded_chars[f].key)
                  break
                }
              }
              new_with_origins.push({
                ..rc,
                origin_key: prev_key,
                right_origin_key: next_key,
              })
            }
          }
          integrate_pending_yata_entries(
            merged_chars,
            new_with_origins,
            existing_keys,
            fn(c) { Some(c.key) },
            fn(c) { Some(c.client) },
            fn(c) { c.clock },
            fn(c) { c.origin_key },
            fn(c) { c.right_origin_key },
          )
        }
        None => ()
      }
      let merged_runs : Array[SerializedTextRun] = []
      let merged_run_attr_keys : Array[String] = []
      let active_attrs : Map[String, Json] = Map([])
      for mc in merged_chars {
        if mc.deleted {
          continue
        }
        if use_format_stream {
          match mc.fmt {
            Some((fk, fv)) => {
              match fv {
                Null => active_attrs.remove(fk)
                _ => active_attrs[fk] = fv
              }
              continue
            }
            None => ()
          }
        }
        if mc.ch.length() == 0 {
          continue
        }
        let raw_attrs = if use_format_stream { active_attrs } else { mc.attrs }
        let sorted_j = sorted_attrs_json(raw_attrs)
        let attrs_sig = sorted_j.stringify()
        let attrs_map = match sorted_j {
          Object(m) => Some(m)
          _ => None
        }
        let rlen = merged_runs.length()
        if rlen > 0 && merged_run_attr_keys[rlen - 1] == attrs_sig {
          let prev = merged_runs[rlen - 1]
          merged_runs[rlen - 1] = { ..prev, str: prev.str + mc.ch }
        } else {
          merged_runs.push({
            str: mc.ch,
            attrs: attrs_map,
            has_id: false,
            client: 0L,
            clock: 0L,
            attr_mark_ids: None,
            has_tombstone_len: false,
            tombstone_len: 0L,
            has_origins: false,
            origin: None,
            right_origin: None,
            format_op: None,
          })
          merged_run_attr_keys.push(attrs_sig)
        }
      }
      SerializedXmlNode::Text(
        id=saved_id,
        has_origin=false,
        origin=None,
        has_right_origin=false,
        right_origin=None,
        runs=merged_runs,
      )
    }
    (
      SerializedXmlNode::El(
        id=saved_id,
        name=saved_name,
        attrs=saved_attrs,
        attr_mark_ids=saved_attr_marks,
        attr_history=saved_attr_hist,
        children=saved_children,
        ..
      ),
      None | Some(SerializedXmlNode::El(..)),
    ) => {
      let rec_el_opt : (
        Map[String, Json]?,
        Map[String, MarkIdTuple]?,
        Map[String, Array[SerializedAttrEntry]]?,
        Array[SerializedXmlNode],
      )? = match recorded {
        Some(
          SerializedXmlNode::El(
            attrs=ra,
            attr_mark_ids=ram,
            attr_history=rah,
            children=rc,
            ..
          )
        ) => Some((ra, ram, rah, rc))
        _ => None
      }
      match rec_el_opt {
        Some((_, _, _, rec_children)) =>
          for c in rec_children {
            if xml_node_id(c) is None {
              return recorded.unwrap()
            }
          }
        None => ()
      }
      let merged_attrs : Map[String, Json] = Map([])
      let use_attr_history = match (saved_attr_hist, rec_el_opt) {
        (Some(_), None) => true
        (Some(_), Some((_, _, Some(_), _))) => true
        _ => false
      }
      if use_attr_history {
        let sh = saved_attr_hist.unwrap()
        let rh_opt = match rec_el_opt {
          Some((_, _, rh, _)) => rh
          None => None
        }
        let attr_key_set : Map[String, Bool] = Map([])
        let attr_keys : Array[String] = []
        for k, _ in sh {
          if !attr_key_set.contains(k) {
            attr_key_set[k] = true
            attr_keys.push(k)
          }
        }
        match rh_opt {
          Some(rh) =>
            for k, _ in rh {
              if !attr_key_set.contains(k) {
                attr_key_set[k] = true
                attr_keys.push(k)
              }
            }
          None => ()
        }
        let to_attr_node = fn(
          e : SerializedAttrEntry,
          mark_del : Bool,
        ) -> YataAttrNode {
          {
            key: mark_key_i64(e.client, e.clock),
            client: e.client,
            clock: e.clock,
            deleted: e.deleted || (mark_del && deleted_by_tx1(e.client, e.clock)),
            val: e.value,
            origin_key: mark_tuple_opt_key(e.origin),
            right_origin_key: mark_tuple_opt_key(e.right_origin),
          }
        }
        for k in attr_keys {
          let merged_chain : Array[YataAttrNode] = []
          match sh.get(k) {
            Some(chain) =>
              for e in chain {
                merged_chain.push(to_attr_node(e, true))
              }
            None => ()
          }
          let existing_ak : Map[String, Bool] = Map([])
          for a in merged_chain {
            existing_ak[a.key] = true
          }
          match rh_opt {
            Some(rh) =>
              match rh.get(k) {
                Some(rec_chain) => {
                  let pending_attrs : Array[YataAttrNode] = []
                  for e in rec_chain {
                    let ek = mark_key_i64(e.client, e.clock)
                    if is_mark_created_in_current_frame(
                        Some({ client: e.client, clock: e.clock }),
                        before_sv,
                      ) &&
                      !existing_ak.contains(ek) {
                      pending_attrs.push(to_attr_node(e, false))
                    }
                  }
                  integrate_pending_yata_entries(
                    merged_chain,
                    pending_attrs,
                    existing_ak,
                    fn(a) { Some(a.key) },
                    fn(a) { Some(a.client) },
                    fn(a) { a.clock },
                    fn(a) { a.origin_key },
                    fn(a) { a.right_origin_key },
                  )
                }
                None => ()
              }
            None => ()
          }
          if merged_chain.length() > 0 {
            let winner = merged_chain[merged_chain.length() - 1]
            if !winner.deleted {
              merged_attrs[k] = winner.val
            }
          }
        }
      } else {
        match saved_attrs {
          Some(sa) =>
            for k, v in sa {
              merged_attrs[k] = v
            }
          None => ()
        }
        let rec_attrs_opt = match rec_el_opt {
          Some((ra, _, _, _)) => ra
          None => None
        }
        let rec_marks_opt = match rec_el_opt {
          Some((_, ram, _, _)) => ram
          None => None
        }
        match saved_attr_marks {
          Some(sam) =>
            for k, mid in sam {
              let present_in_rec = match rec_attrs_opt {
                Some(ra) => ra.contains(k)
                None => false
              }
              if !present_in_rec && deleted_by_tx1(mid.client, mid.clock) {
                merged_attrs.remove(k)
              }
            }
          None => ()
        }
        match rec_attrs_opt {
          Some(ra) =>
            for k, v in ra {
              let rec_mark = match rec_marks_opt {
                Some(ram) => ram.get(k)
                None => None
              }
              if is_mark_created_in_current_frame(rec_mark, before_sv) {
                merged_attrs[k] = v
              }
            }
          None => ()
        }
      }
      let recorded_by_id : Map[String, SerializedXmlNode] = Map([])
      match rec_el_opt {
        Some((_, _, _, rec_children)) =>
          for rc in rec_children {
            match rc {
              SerializedXmlNode::Del(..) => ()
              _ =>
                match xml_node_id(rc) {
                  Some(id) => recorded_by_id[mark_key_i64(id.client, id.clock)] = rc
                  None => ()
                }
            }
          }
        None => ()
      }
      let merged_children : Array[SerializedXmlNode] = []
      for sc in saved_children {
        match sc {
          SerializedXmlNode::Del(..) => {
            merged_children.push(sc)
            continue
          }
          _ => ()
        }
        let sc_has_orig = match sc {
          SerializedXmlNode::Text(has_origin~, ..) => has_origin
          SerializedXmlNode::El(has_origin~, ..) => has_origin
          SerializedXmlNode::Del(has_origin~, ..) => has_origin
        }
        let sc_orig = xml_node_origin(sc)
        let sc_has_rorig = match sc {
          SerializedXmlNode::Text(has_right_origin~, ..) => has_right_origin
          SerializedXmlNode::El(has_right_origin~, ..) => has_right_origin
          SerializedXmlNode::Del(has_right_origin~, ..) => has_right_origin
        }
        let sc_rorig = xml_node_right_origin(sc)
        match xml_node_id(sc) {
          Some(id) =>
            if deleted_by_tx1(id.client, id.clock) {
              merged_children.push(
                SerializedXmlNode::Del(
                  id~,
                  has_origin=sc_has_orig,
                  origin=sc_orig,
                  has_right_origin=sc_has_rorig,
                  right_origin=sc_rorig,
                ),
              )
              continue
            }
          None => ()
        }
        let rc_opt = match xml_node_id(sc) {
          Some(id) => recorded_by_id.get(mark_key_i64(id.client, id.clock))
          None => None
        }
        let merged_child = match (rc_opt, recorded) {
          (Some(rc), _) =>
            merge_saved_with_recorded_xml_node(
              sc,
              Some(rc),
              before_sv,
              frame_deleted_ids,
              explicit_deleted_ranges,
            )
          (None, None) =>
            merge_saved_with_recorded_xml_node(
              sc,
              None,
              before_sv,
              frame_deleted_ids,
              explicit_deleted_ranges,
            )
          (None, Some(_)) => sc
        }
        merged_children.push(
          xml_node_with_origins(
            merged_child,
            sc_has_orig,
            sc_orig,
            sc_has_rorig,
            sc_rorig,
          ),
        )
      }
      match rec_el_opt {
        Some((_, _, _, rec_children)) => {
          let child_key = fn(n : SerializedXmlNode) -> String? {
            mark_tuple_opt_key(xml_node_id(n))
          }
          let existing_ck : Map[String, Bool] = Map([])
          for m in merged_children {
            match child_key(m) {
              Some(k) => existing_ck[k] = true
              None => ()
            }
          }
          let new_children : Array[SerializedXmlNode] = []
          for i = 0; i < rec_children.length(); i = i + 1 {
            let rc = rec_children[i]
            let rc_id = match xml_node_id(rc) {
              Some(id) => id
              None => continue
            }
            if !is_mark_created_in_current_frame(Some(rc_id), before_sv) {
              continue
            }
            let rc_key = mark_key_i64(rc_id.client, rc_id.clock)
            if existing_ck.contains(rc_key) {
              continue
            }
            if xml_node_has_explicit_origins(rc) {
              new_children.push(rc)
            } else {
              let prev_id = if i > 0 { xml_node_id(rec_children[i - 1]) } else { None }
              let mut next_id : MarkIdTuple? = None
              for f = i + 1; f < rec_children.length(); f = f + 1 {
                let nxt = rec_children[f]
                match xml_node_id(nxt) {
                  Some(nid) =>
                    if !is_mark_created_in_current_frame(Some(nid), before_sv) {
                      next_id = Some(nid)
                      break
                    }
                  None => ()
                }
              }
              new_children.push(
                xml_node_with_origins(rc, true, prev_id, true, next_id),
              )
            }
          }
          integrate_pending_yata_entries(
            merged_children,
            new_children,
            existing_ck,
            child_key,
            fn(n) {
              match xml_node_id(n) {
                Some(id) => Some(id.client)
                None => None
              }
            },
            fn(n) {
              match xml_node_id(n) {
                Some(id) => id.clock
                None => 0L
              }
            },
            fn(n) { mark_tuple_opt_key(xml_node_origin(n)) },
            fn(n) { mark_tuple_opt_key(xml_node_right_origin(n)) },
          )
        }
        None => ()
      }
      let live_children : Array[SerializedXmlNode] = []
      for c in merged_children {
        match c {
          SerializedXmlNode::Del(..) => ()
          _ => live_children.push(c)
        }
      }
      SerializedXmlNode::El(
        id=saved_id,
        has_origin=false,
        origin=None,
        has_right_origin=false,
        right_origin=None,
        name=saved_name,
        attrs=if merged_attrs.length() > 0 { Some(merged_attrs) } else { None },
        attr_mark_ids=None,
        attr_history=None,
        children=live_children,
      )
    }
    _ =>
      match recorded {
        Some(r) => r
        None => saved
      }
  }
}

///|
/// Public FFI entry point for `mergeSavedWithRecordedXmlNode`.
/// Input JSON: `{ saved, recorded, beforeStateVector, frameDeletedIds, explicitDeletedRanges }`
#export_name("mergeSavedWithRecordedXmlNodeJson")
pub fn merge_saved_with_recorded_xml_node_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "null"
  }
  let saved = match root.get("saved") {
    Some(v) =>
      match parse_serialized_xml_node(v, 0) {
        Some(n) => n
        None => return "null"
      }
    None => return "null"
  }
  let recorded = match root.get("recorded") {
    Some(Null) | None => None
    Some(v) => parse_serialized_xml_node(v, 0)
  }
  let before_sv = parse_state_vector_map(root.get("beforeStateVector"))
  let frame_deleted_ids = parse_deleted_id_tuples_opt(
    root.get("frameDeletedIds"),
  ).unwrap_or([])
  let explicit_deleted_ranges = parse_deleted_id_tuples_opt(
    root.get("explicitDeletedRanges"),
  ).unwrap_or([])
  let merged = merge_saved_with_recorded_xml_node(
    saved,
    recorded,
    before_sv,
    frame_deleted_ids,
    explicit_deleted_ranges,
  )
  serialized_xml_node_to_json(merged).stringify()
}
