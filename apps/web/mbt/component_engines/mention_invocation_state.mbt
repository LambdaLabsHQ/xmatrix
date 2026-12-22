///| Pure multi-pass interaction segmentation engine for `apps/web/src/components/dashboard/mention-invocation-state.ts`.

///|
priv struct MisSeg {
  kind : String
  start : Int
  end : Int
  ref_idx : Int
  launch_idx : Int
  rejection_idx : Int
  reused_idx : Int
  bound_ordinal : Int
  has_replacement : Bool
}

///|
fn mis_plain(start : Int, end : Int) -> MisSeg {
  {
    kind: "plain",
    start,
    end,
    ref_idx: -1,
    launch_idx: -1,
    rejection_idx: -1,
    reused_idx: -1,
    bound_ordinal: 0,
    has_replacement: false,
  }
}

///|
fn mis_refine_claim(
  segments : Array[MisSeg],
  text : String,
  command : String,
  allowed_starts : Map[Int, Bool],
  seg_kind : String,
  ref_idx : Int,
) -> Array[MisSeg] {
  if command.length() == 0 {
    return segments
  }
  let out : Array[MisSeg] = []
  let mut claimed = false
  for seg in segments {
    if seg.kind != "plain" || claimed {
      out.push(seg)
      continue
    }
    let run = text.unsafe_substring(start=seg.start, end=seg.end)
    let at = ce_index_of(run, command, 0)
    if at < 0 || !allowed_starts.contains(seg.start + at) {
      out.push(seg)
      continue
    }
    claimed = true
    let abs_start = seg.start + at
    let abs_end = abs_start + command.length()
    if abs_start > seg.start {
      out.push(mis_plain(seg.start, abs_start))
    }
    out.push({
      kind: seg_kind,
      start: abs_start,
      end: abs_end,
      ref_idx,
      launch_idx: -1,
      rejection_idx: -1,
      reused_idx: -1,
      bound_ordinal: 0,
      has_replacement: false,
    })
    if abs_end < seg.end {
      out.push(mis_plain(abs_end, seg.end))
    }
  }
  out
}

///|
fn mis_splice_spans_into_plain(
  segments : Array[MisSeg],
  spans : Array[MisSeg],
) -> Array[MisSeg] {
  if spans.length() == 0 {
    return segments
  }
  let out : Array[MisSeg] = []
  for seg in segments {
    if seg.kind != "plain" {
      out.push(seg)
      continue
    }
    let mut cursor = seg.start
    for sp in spans {
      if sp.start < seg.start || sp.end > seg.end {
        continue
      }
      if sp.start < cursor {
        continue
      }
      if sp.start > cursor {
        out.push(mis_plain(cursor, sp.start))
      }
      out.push(sp)
      cursor = sp.end
    }
    if cursor < seg.end {
      out.push(mis_plain(cursor, seg.end))
    }
  }
  out
}

///|
/// Plans all 12 refinement passes + adjacent plain-text coalescing for `segmentMessageInteraction`.
pub fn mis_segment_message_interaction(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let text = ce_str(m, "text", "")
  if text.length() == 0 {
    return "[]"
  }
  let mut segments : Array[MisSeg] = [mis_plain(0, text.length())]

  let parse_allowed_map = fn(arr : Array[Json]) -> Map[Int, Bool] {
    let mp : Map[Int, Bool] = Map([])
    for item in arr {
      match item {
        Number(n, ..) => mp.set(n.to_int(), true)
        _ => ()
      }
    }
    mp
  }

  // Pass 1: controls
  let controls = ce_arr(m, "controls")
  for i = 0; i < controls.length(); i = i + 1 {
    match controls[i] {
      Object(c) =>
        segments = mis_refine_claim(
          segments,
          text,
          ce_str(c, "text", ""),
          parse_allowed_map(ce_arr(c, "allowedStarts")),
          "runtime-control.v1",
          i,
        )
      _ => ()
    }
  }

  // Pass 2: stop
  let stop_obj = ce_obj(m, "stop")
  if ce_str(stop_obj, "text", "").length() > 0 {
    segments = mis_refine_claim(
      segments,
      text,
      ce_str(stop_obj, "text", ""),
      parse_allowed_map(ce_arr(stop_obj, "allowedStarts")),
      "stop.v1",
      0,
    )
  }

  // Pass 3: turnInterrupt
  let ti_obj = ce_obj(m, "turnInterrupt")
  if ce_str(ti_obj, "text", "").length() > 0 {
    segments = mis_refine_claim(
      segments,
      text,
      ce_str(ti_obj, "text", ""),
      parse_allowed_map(ce_arr(ti_obj, "allowedStarts")),
      "turn-interrupt.v1",
      0,
    )
  }

  // Pass 4: continuations (matches with unique written record)
  let cont_spans : Array[MisSeg] = []
  for item in ce_arr(m, "continuations") {
    match item {
      Object(o) =>
        cont_spans.push({
          kind: ce_str(o, "presentationRef", "handoff.v1"),
          start: ce_int(o, "start", 0),
          end: ce_int(o, "end", 0),
          ref_idx: ce_int(o, "recordIndex", -1),
          launch_idx: -1,
          rejection_idx: -1,
          reused_idx: -1,
          bound_ordinal: 0,
          has_replacement: false,
        })
      _ => ()
    }
  }
  segments = mis_splice_spans_into_plain(segments, cont_spans)

  // Pass 5: refused handoff / reborn notices (sorted by start)
  let refused_spans : Array[MisSeg] = []
  for item in ce_arr(m, "refused") {
    match item {
      Object(o) =>
        refused_spans.push({
          kind: ce_str(o, "presentationRef", "handoff.v1") + ":refused",
          start: ce_int(o, "start", 0),
          end: ce_int(o, "end", 0),
          ref_idx: ce_int(o, "refIndex", -1),
          launch_idx: -1,
          rejection_idx: -1,
          reused_idx: -1,
          bound_ordinal: 0,
          has_replacement: false,
        })
      _ => ()
    }
  }
  segments = mis_splice_spans_into_plain(segments, refused_spans)

  // Pass 6: written handoffs (when !launchStatusUnavailable)
  if !ce_bool(m, "launchStatusUnavailable", false) {
    let hf_spans : Array[MisSeg] = []
    for item in ce_arr(m, "handoffs") {
      match item {
        Object(o) =>
          hf_spans.push({
            kind: "handoff.v1:written",
            start: ce_int(o, "start", 0),
            end: ce_int(o, "end", 0),
            ref_idx: ce_int(o, "refIndex", -1),
            launch_idx: -1,
            rejection_idx: -1,
            reused_idx: -1,
            bound_ordinal: 0,
            has_replacement: false,
          })
        _ => ()
      }
    }
    segments = mis_splice_spans_into_plain(segments, hf_spans)
  }

  // Pass 7: nornInstanceAddress
  let norn_obj = ce_obj(m, "nornInstance")
  if ce_str(norn_obj, "text", "").length() > 0 {
    segments = mis_refine_claim(
      segments,
      text,
      ce_str(norn_obj, "text", ""),
      parse_allowed_map(ce_arr(norn_obj, "allowedStarts")),
      "norn-instance.v1",
      0,
    )
  }

  // Pass 8: bound collaborator declarations (matching unclaimed root launches by ordinal, newest createdAt first)
  let root_launches = ce_arr(m, "rootLaunches")
  let claimed_bound : Map[String, Bool] = Map([])
  let bound_decls = ce_arr(m, "boundDecls")
  let next_after_bound : Array[MisSeg] = []
  for seg in segments {
    if seg.kind != "plain" {
      next_after_bound.push(seg)
      continue
    }
    let mut cursor = seg.start
    for i = 0; i < bound_decls.length(); i = i + 1 {
      let bd = match bound_decls[i] {
        Object(o) => o
        _ => continue
      }
      let s = ce_int(bd, "start", 0)
      let e = ce_int(bd, "end", 0)
      if s < seg.start || e > seg.end || s < cursor {
        continue
      }
      let ord = ce_int(bd, "ordinal", 0)
      let has_conds = ce_bool(bd, "hasConditions", false)
      let has_err = ce_bool(bd, "hasError", false)
      // Find best unclaimed root launch with matching ordinal & max createdAt
      let mut best_idx = -1
      let mut best_created = ""
      let mut best_id = ""
      for li = 0; li < root_launches.length(); li = li + 1 {
        let rl = match root_launches[li] {
          Object(o) => o
          _ => continue
        }
        let lid = ce_str(rl, "launchId", "")
        let lord = ce_int(rl, "ordinal", 0)
        if lord == ord && !claimed_bound.contains(lid) {
          let created = ce_str(rl, "createdAt", "")
          if best_idx < 0 || created > best_created {
            best_idx = li
            best_created = created
            best_id = lid
          }
        }
      }
      if best_idx < 0 && (!has_conds || has_err) {
        continue
      }
      if best_idx >= 0 {
        claimed_bound.set(best_id, true)
      }
      if s > cursor {
        next_after_bound.push(mis_plain(cursor, s))
      }
      next_after_bound.push({
        kind: "bound.v1",
        start: s,
        end: e,
        ref_idx: i,
        launch_idx: best_idx,
        rejection_idx: -1,
        reused_idx: -1,
        bound_ordinal: ord,
        has_replacement: best_idx >= 0 && !has_err,
      })
      cursor = e
    }
    if cursor < seg.end {
      next_after_bound.push(mis_plain(cursor, seg.end))
    }
  }
  segments = next_after_bound

  // Pass 9: auto-launch mentions (with launchByStart, rejectionByStart, reusedPool matching)
  let reused_mentions = ce_str_arr(m, "reusedSourceMentions")
  let used_reused : Map[Int, Bool] = Map([])
  let take_reused = fn(mention_text : String) -> Int {
    for ri = 0; ri < reused_mentions.length(); ri = ri + 1 {
      if !used_reused.contains(ri) && reused_mentions[ri] == mention_text {
        used_reused.set(ri, true)
        return ri
      }
    }
    if reused_mentions.length() == 1 && !used_reused.contains(0) {
      used_reused.set(0, true)
      return 0
    }
    -1
  }

  let auto_mentions = ce_arr(m, "autoMentions")
  let next_after_auto : Array[MisSeg] = []
  for seg in segments {
    if seg.kind != "plain" {
      next_after_auto.push(seg)
      continue
    }
    let mut cursor = seg.start
    for i = 0; i < auto_mentions.length(); i = i + 1 {
      let am = match auto_mentions[i] {
        Object(o) => o
        _ => continue
      }
      let s = ce_int(am, "start", 0)
      let e = ce_int(am, "end", 0)
      if s < seg.start || e > seg.end || s < cursor {
        continue
      }
      let launch_idx = ce_int(am, "launchIndex", -1)
      let rej_idx = ce_int(am, "rejectionIndex", -1)
      let has_err = ce_bool(am, "hasError", false)
      let reused_idx = if launch_idx < 0 && rej_idx < 0 {
        take_reused(ce_str(am, "text", ""))
      } else {
        -1
      }
      if has_err && rej_idx < 0 {
        continue
      }
      if s > cursor {
        next_after_auto.push(mis_plain(cursor, s))
      }
      next_after_auto.push({
        kind: "auto.v1",
        start: s,
        end: e,
        ref_idx: i,
        launch_idx,
        rejection_idx: rej_idx,
        reused_idx,
        bound_ordinal: 0,
        has_replacement: launch_idx >= 0 && !has_err,
      })
      cursor = e
    }
    if cursor < seg.end {
      next_after_auto.push(mis_plain(cursor, seg.end))
    }
  }
  segments = next_after_auto

  // Pass 10: non-routing mention rejections
  let rej_spans : Array[MisSeg] = []
  for item in ce_arr(m, "nonRoutingRejections") {
    match item {
      Object(o) =>
        rej_spans.push({
          kind: "rejection.v1",
          start: ce_int(o, "start", 0),
          end: ce_int(o, "end", 0),
          ref_idx: ce_int(o, "rejectionIndex", -1),
          launch_idx: -1,
          rejection_idx: ce_int(o, "rejectionIndex", -1),
          reused_idx: -1,
          bound_ordinal: 0,
          has_replacement: false,
        })
      _ => ()
    }
  }
  segments = mis_splice_spans_into_plain(segments, rej_spans)

  // Pass 11: custom mentions
  let mention_spans : Array[MisSeg] = []
  for item in ce_arr(m, "mentions") {
    match item {
      Object(o) =>
        mention_spans.push({
          kind: "mention.v1",
          start: ce_int(o, "start", 0),
          end: ce_int(o, "end", 0),
          ref_idx: ce_int(o, "refIndex", -1),
          launch_idx: -1,
          rejection_idx: -1,
          reused_idx: -1,
          bound_ordinal: 0,
          has_replacement: false,
        })
      _ => ()
    }
  }
  segments = mis_splice_spans_into_plain(segments, mention_spans)

  // Pass 12: broadcast interrupts
  let intr_spans : Array[MisSeg] = []
  for item in ce_arr(m, "interrupts") {
    match item {
      Object(o) =>
        intr_spans.push({
          kind: "interrupt.v1",
          start: ce_int(o, "start", 0),
          end: ce_int(o, "end", 0),
          ref_idx: 0,
          launch_idx: -1,
          rejection_idx: -1,
          reused_idx: -1,
          bound_ordinal: 0,
          has_replacement: false,
        })
      _ => ()
    }
  }
  segments = mis_splice_spans_into_plain(segments, intr_spans)

  // Pass 13: coalesce adjacent plain segments
  let coalesced : Array[MisSeg] = []
  for seg in segments {
    let n = coalesced.length()
    if seg.kind == "plain" && n > 0 && coalesced[n - 1].kind == "plain" && coalesced[n - 1].end == seg.start {
      let prev = coalesced[n - 1]
      coalesced[n - 1] = mis_plain(prev.start, seg.end)
    } else {
      coalesced.push(seg)
    }
  }

  let out : Array[Json] = []
  for seg in coalesced {
    let o : Map[String, Json] = Map([])
    o.set("kind", Json::string(seg.kind))
    o.set("start", Json::number(seg.start.to_double()))
    o.set("end", Json::number(seg.end.to_double()))
    if seg.ref_idx >= 0 {
      o.set("refIdx", Json::number(seg.ref_idx.to_double()))
    }
    if seg.launch_idx >= 0 {
      o.set("launchIdx", Json::number(seg.launch_idx.to_double()))
    }
    if seg.rejection_idx >= 0 {
      o.set("rejectionIdx", Json::number(seg.rejection_idx.to_double()))
    }
    if seg.reused_idx >= 0 {
      o.set("reusedIdx", Json::number(seg.reused_idx.to_double()))
    }
    if seg.bound_ordinal > 0 {
      o.set("boundOrdinal", Json::number(seg.bound_ordinal.to_double()))
    }
    if seg.has_replacement {
      o.set("hasReplacement", Json::boolean(true))
    }
    out.push(Json::object(o))
  }
  Json::array(out).stringify()
}
