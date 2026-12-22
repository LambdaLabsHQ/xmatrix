///|
const NORN_CARD_PREFIX_MBT : String = "// @xmatrix-card "

///|
const NORN_MAX_OPTIONS : Int = 24

///|
const NORN_MAX_SUGGESTIONS : Int = 12

///|
const NORN_MAX_HEADER_LEN : Int = 48

///|
const NORN_MAX_LABEL_LEN : Int = 200

///|
const NORN_MAX_DESC_LEN : Int = 600

///|
const NORN_MAX_PREVIEW_LEN : Int = 4000

///|
const NORN_MAX_PRESENTATION_JSON_BYTES : Int = 16384

///|
pub(all) struct RawNornOptionLeading {
  rest : String
  recommended : Bool
}

///|
pub(all) struct RawNornOptionSplit {
  value : String
  label : String
  has_eq : Bool
  description : String?
  recommended : Bool
}

///|
pub(all) struct RawNornOption {
  value : String
  label : String
  description : String?
  preview : String?
  recommended : Bool
  takes_words : Bool
}

///|
pub(all) struct RawNornFormQuestionKey {
  id : String
  label : String
  header : String
  is_multiple : Bool
}

///|
pub(all) struct RawNornFormAnswerPlanEntry {
  question_id : String
  values : FixedArray[String]
  needs_multi_split : Bool
  raw_value : String
  allow_newline : Bool
}

///|
fn is_valid_norn_resolution_status(s : String) -> Bool {
  s == "answered" ||
  s == "refused" ||
  s == "broke" ||
  s == "no_reply" ||
  s == "cancelled" ||
  s == "revoked" ||
  s == "delegated" ||
  s == "given_back"
}

///|
fn strip_leading_recommended_prefix(s : String) -> (String, Bool) {
  let lower = to_lower_str(s)
  let matched_len = if starts_with_at(s, "[推荐]", 0) {
    4
  } else if starts_with_at(lower, "[recommended]", 0) {
    13
  } else if starts_with_at(s, "推荐:", 0) || starts_with_at(s, "推荐：", 0) {
    3
  } else if starts_with_at(lower, "recommended:", 0) ||
    starts_with_at(lower, "recommended：", 0) {
    12
  } else {
    0
  }
  if matched_len > 0 {
    (trim_js_ws(s.unsafe_substring(start=matched_len, end=s.length())), true)
  } else {
    (s, false)
  }
}

///|
#export_name("nornOptionStripLeadingMbt")
pub fn norn_option_strip_leading_mbt(raw : String) -> RawNornOptionLeading? {
  let trimmed = trim_js_ws(raw)
  if trimmed.length() == 0 {
    return None
  }
  let (rest, recommended) = strip_leading_recommended_prefix(trimmed)
  Some({ rest, recommended })
}

///|
#export_name("nornOptionSplitPartsMbt")
pub fn norn_option_split_parts_mbt(
  text : String,
  recommended : Bool,
) -> RawNornOptionSplit {
  let mut rest = trim_js_ws(text)
  let mut description : String? = None
  let colon_idx = index_of_str(rest, "::", 0)
  if colon_idx >= 0 {
    description = trim_bounded_str(
      rest.unsafe_substring(start=colon_idx + 2, end=rest.length()),
      NORN_MAX_DESC_LEN,
    )
    rest = trim_js_ws(rest.unsafe_substring(start=0, end=colon_idx))
  } else {
    let pipe_idx = index_of_str(rest, " | ", 0)
    if pipe_idx >= 0 {
      description = trim_bounded_str(
        rest.unsafe_substring(start=pipe_idx + 3, end=rest.length()),
        NORN_MAX_DESC_LEN,
      )
      rest = trim_js_ws(rest.unsafe_substring(start=0, end=pipe_idx))
    }
  }
  // Check ^([A-Z][A-Za-z0-9]{0,40})=(.+)$
  let eq_idx = index_of_code_unit(rest, 61, 0)
  if eq_idx >= 1 && eq_idx <= 41 && eq_idx + 1 < rest.length() {
    let first = rest.code_unit_at(0).to_int()
    if first >= 65 && first <= 90 {
      let mut all_alnum = true
      for i = 1; i < eq_idx; i = i + 1 {
        if !is_ascii_alnum(rest.code_unit_at(i).to_int()) {
          all_alnum = false
          break
        }
      }
      if all_alnum {
        let rhs = rest.unsafe_substring(start=eq_idx + 1, end=rest.length())
        if index_of_code_unit(rhs, 10, 0) < 0 {
          return {
            value: trim_js_ws(rest.unsafe_substring(start=0, end=eq_idx)),
            label: trim_js_ws(rhs),
            has_eq: true,
            description,
            recommended,
          }
        }
      }
    }
  }
  { value: rest, label: rest, has_eq: false, description, recommended }
}

///|
#export_name("nornOptionFinalizeMbt")
pub fn norn_option_finalize_mbt(
  value : String,
  label : String,
  has_eq : Bool,
  description : String?,
  recommended : Bool,
  label_rec_matched : Bool,
  label_rec_text : String,
) -> RawNornOption? {
  let final_rec = recommended || label_rec_matched
  let final_label_raw = if label_rec_matched {
    trim_js_ws(label_rec_text)
  } else {
    label
  }
  let final_value_raw = if label_rec_matched && !has_eq {
    final_label_raw
  } else {
    value
  }
  let bounded_label = match trim_bounded_str(final_label_raw, NORN_MAX_LABEL_LEN) {
    Some(s) => s
    None => return None
  }
  let bounded_value = match trim_bounded_str(final_value_raw, NORN_MAX_LABEL_LEN) {
    Some(s) => s
    None => return None
  }
  let takes_words = index_of_code_unit(bounded_value, 40, 0) >= 0
  Some({
    value: bounded_value,
    label: bounded_label,
    description,
    preview: None,
    recommended: final_rec,
    takes_words,
  })
}

///|
fn json_trim_bounded(m : Map[String, Json], key : String, max_len : Int) -> String? {
  match m.get(key) {
    Some(String(s)) => trim_bounded_str(s, max_len)
    _ => None
  }
}

///|
fn json_non_blank_raw(m : Map[String, Json], key : String) -> String? {
  match m.get(key) {
    Some(String(s)) => if !is_blank(s) { Some(s) } else { None }
    _ => None
  }
}

///|
fn normalize_rich_option_json(raw : Json) -> Json? {
  let rec = match json_plain_obj(raw) {
    Some(m) => m
    None => return None
  }
  let label = match json_trim_bounded(rec, "label", NORN_MAX_LABEL_LEN) {
    Some(s) => s
    None =>
      match json_trim_bounded(rec, "value", NORN_MAX_LABEL_LEN) {
        Some(s) => s
        None => return None
      }
  }
  let value = match json_trim_bounded(rec, "value", NORN_MAX_LABEL_LEN) {
    Some(s) => s
    None => label
  }
  let out : Map[String, Json] = Map([])
  out.set("value", Json::string(value))
  out.set("label", Json::string(label))
  match json_trim_bounded(rec, "description", NORN_MAX_DESC_LEN) {
    Some(d) => out.set("description", Json::string(d))
    None => ()
  }
  match rec.get("preview") {
    Some(String(p)) => {
      let tp = trim_js_ws(p)
      if tp.length() > 0 {
        let bounded = if tp.length() > NORN_MAX_PREVIEW_LEN {
          tp.unsafe_substring(start=0, end=NORN_MAX_PREVIEW_LEN)
        } else {
          tp
        }
        out.set("preview", Json::string(bounded))
      }
    }
    _ => ()
  }
  match rec.get("recommended") {
    Some(True) => out.set("recommended", Json::boolean(true))
    _ => ()
  }
  let takes_words = match rec.get("takesWords") {
    Some(True) => true
    _ => index_of_code_unit(value, 40, 0) >= 0
  }
  if takes_words {
    out.set("takesWords", Json::boolean(true))
  }
  Some(Json::object(out))
}

///|
fn normalize_form_question_json(raw : Json, index : Int) -> Json? {
  let rec = match json_plain_obj(raw) {
    Some(m) => m
    None => return None
  }
  let label = match json_trim_bounded(rec, "label", NORN_MAX_DESC_LEN) {
    Some(s) => s
    None => return None
  }
  let id = match json_trim_bounded(rec, "id", 80) {
    Some(s) => s
    None => "q" + (index + 1).to_string()
  }
  let header = json_trim_bounded(rec, "header", NORN_MAX_HEADER_LEN)
  let selection_mode = match rec.get("selectionMode") {
    Some(String("multiple")) => "multiple"
    _ => "single"
  }
  let options : Array[Json] = []
  match rec.get("options") {
    Some(Array(arr)) => {
      let lim = min_int(arr.length(), NORN_MAX_OPTIONS)
      for i = 0; i < lim; i = i + 1 {
        match normalize_rich_option_json(arr[i]) {
          Some(opt) => options.push(opt)
          None => ()
        }
      }
    }
    _ => ()
  }
  let allow_other = match rec.get("allowOther") {
    Some(True) => true
    _ => options.length() == 0
  }
  let out : Map[String, Json] = Map([])
  out.set("id", Json::string(id))
  out.set("label", Json::string(label))
  match header {
    Some(h) => out.set("header", Json::string(h))
    None => ()
  }
  out.set("selectionMode", Json::string(selection_mode))
  out.set("allowOther", Json::boolean(allow_other))
  out.set("options", Json::array(options))
  Some(Json::object(out))
}

///|
fn normalize_harness_bridge_json(raw : Json) -> Json? {
  let rec = match json_plain_obj(raw) {
    Some(m) => m
    None => return None
  }
  let request_key = match json_trim_bounded(rec, "requestKey", 200) {
    Some(s) => s
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out.set("requestKey", Json::string(request_key))
  match json_trim_bounded(rec, "harness", 80) {
    Some(v) => out.set("harness", Json::string(v))
    None => ()
  }
  match json_trim_bounded(rec, "source", 80) {
    Some(v) => out.set("source", Json::string(v))
    None => ()
  }
  match json_trim_bounded(rec, "cardMessageId", 240) {
    Some(v) => out.set("cardMessageId", Json::string(v))
    None => ()
  }
  match json_trim_bounded(rec, "instanceId", 300) {
    Some(v) => out.set("instanceId", Json::string(v))
    None => ()
  }
  Some(Json::object(out))
}

///|
fn normalize_presentation_obj(rec : Map[String, Json]) -> Map[String, Json]? {
  let out : Map[String, Json] = Map([])
  let mut has_any = false
  match json_trim_bounded(rec, "header", NORN_MAX_HEADER_LEN) {
    Some(h) => {
      out.set("header", Json::string(h))
      has_any = true
    }
    None => ()
  }
  match rec.get("selectionMode") {
    Some(String("multiple")) => {
      out.set("selectionMode", Json::string("multiple"))
      has_any = true
    }
    Some(String("single")) => {
      out.set("selectionMode", Json::string("single"))
      has_any = true
    }
    _ => ()
  }
  match rec.get("allowOther") {
    Some(True) => {
      out.set("allowOther", Json::boolean(true))
      has_any = true
    }
    Some(False) => {
      out.set("allowOther", Json::boolean(false))
      has_any = true
    }
    _ => ()
  }
  match rec.get("richOptions") {
    Some(Array(arr)) => {
      let opts : Array[Json] = []
      let lim = min_int(arr.length(), NORN_MAX_OPTIONS)
      for i = 0; i < lim; i = i + 1 {
        match normalize_rich_option_json(arr[i]) {
          Some(o) => opts.push(o)
          None => ()
        }
      }
      if opts.length() > 0 {
        out.set("richOptions", Json::array(opts))
        has_any = true
      }
    }
    _ => ()
  }
  match rec.get("questions") {
    Some(Array(arr)) => {
      let qs : Array[Json] = []
      let lim = min_int(arr.length(), 8)
      for i = 0; i < lim; i = i + 1 {
        match normalize_form_question_json(arr[i], i) {
          Some(q) => qs.push(q)
          None => ()
        }
      }
      if qs.length() > 0 {
        out.set("questions", Json::array(qs))
        has_any = true
      }
    }
    _ => ()
  }
  match rec.get("harnessBridge") {
    Some(hb) =>
      match normalize_harness_bridge_json(hb) {
        Some(v) => {
          out.set("harnessBridge", v)
          has_any = true
        }
        None => ()
      }
    None => ()
  }
  match rec.get("suggestions") {
    Some(Array(arr)) => {
      let sugs : Array[Json] = []
      let lim = min_int(arr.length(), NORN_MAX_SUGGESTIONS)
      for i = 0; i < lim; i = i + 1 {
        match arr[i] {
          String(s) =>
            match trim_bounded_str(s, NORN_MAX_LABEL_LEN) {
              Some(t) => sugs.push(Json::string(t))
              None => ()
            }
          _ => ()
        }
      }
      if sugs.length() > 0 {
        out.set("suggestions", Json::array(sugs))
        has_any = true
      }
    }
    _ => ()
  }
  if has_any { Some(out) } else { None }
}

///|
#export_name("normalizeNornCardPresentationJsonMbt")
pub fn normalize_norn_card_presentation_json_mbt(raw_json : String) -> String? {
  let root = match parse_sentinel_envelope(raw_json) {
    Some(v) => v
    None => return None
  }
  let rec = match json_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  match normalize_presentation_obj(rec) {
    Some(out) => Some(Json::object(out).stringify())
    None => None
  }
}

///|
#export_name("serializeNornCardPresentationJsonMbt")
pub fn serialize_norn_card_presentation_json_mbt(raw_json : String) -> String? {
  let normalized = match normalize_norn_card_presentation_json_mbt(raw_json) {
    Some(s) => s
    None => return None
  }
  if normalized.length() > NORN_MAX_PRESENTATION_JSON_BYTES {
    return None
  }
  Some(NORN_CARD_PREFIX_MBT + normalized)
}

///|
#export_name("parseNornCardPresentationMbt")
pub fn parse_norn_card_presentation_mbt(source : String) -> String? {
  let lines = split_lines_lf(source)
  for line in lines {
    let trimmed = trim_js_ws(line)
    if trimmed.length() == 0 {
      continue
    }
    if starts_with_at(trimmed, NORN_CARD_PREFIX_MBT, 0) {
      let payload = trim_js_ws(
        trimmed.unsafe_substring(
          start=NORN_CARD_PREFIX_MBT.length(),
          end=trimmed.length(),
        ),
      )
      if payload.length() == 0 || payload.length() > NORN_MAX_PRESENTATION_JSON_BYTES {
        return None
      }
      let parsed = @json.parse(payload) catch { _ => return None }
      let rec = match json_plain_obj(parsed) {
        Some(m) => m
        None => return None
      }
      return match normalize_presentation_obj(rec) {
        Some(out) => Some(Json::object(out).stringify())
        None => None
      }
    }
    if !starts_with_at(trimmed, "//", 0) {
      break
    }
  }
  None
}

///|
#export_name("parseNornRequestResolutionJsonMbt")
pub fn parse_norn_request_resolution_json_mbt(raw_json : String) -> String? {
  let root = match parse_sentinel_envelope(raw_json) {
    Some(v) => v
    None => return None
  }
  let rec = match json_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  let status = match rec.get("status") {
    Some(String(s)) =>
      if is_valid_norn_resolution_status(s) { s } else { return None }
    _ => return None
  }
  let actor_kind = match rec.get("actorKind") {
    Some(String("person")) => "person"
    Some(String("agent")) => "agent"
    Some(String("system")) => "system"
    _ => return None
  }
  let actor_label = match json_trim_bounded(rec, "actorLabel", 160) {
    Some(s) => s
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out.set("status", Json::string(status))
  out.set("actorKind", Json::string(actor_kind))
  out.set("actorLabel", Json::string(actor_label))
  match json_trim_bounded(rec, "actorId", 200) {
    Some(v) => out.set("actorId", Json::string(v))
    None => ()
  }
  match rec.get("selectedValues") {
    Some(Array(arr)) => {
      let vals : Array[Json] = []
      let lim = min_int(arr.length(), NORN_MAX_OPTIONS)
      for i = 0; i < lim; i = i + 1 {
        match arr[i] {
          String(s) =>
            match trim_bounded_str(s, NORN_MAX_LABEL_LEN) {
              Some(t) => vals.push(Json::string(t))
              None => ()
            }
          _ => ()
        }
      }
      if vals.length() > 0 {
        out.set("selectedValues", Json::array(vals))
      }
    }
    _ => ()
  }
  match json_trim_bounded(rec, "text", 4000) {
    Some(v) => out.set("text", Json::string(v))
    None => ()
  }
  match json_trim_bounded(rec, "delegatedBy", 160) {
    Some(v) => out.set("delegatedBy", Json::string(v))
    None => ()
  }
  match json_trim_bounded(rec, "delegatedTo", 160) {
    Some(v) => out.set("delegatedTo", Json::string(v))
    None => ()
  }
  match json_trim_bounded(rec, "answerMessageId", 240) {
    Some(v) => out.set("answerMessageId", Json::string(v))
    None => ()
  }
  match json_trim_bounded(rec, "otherwise", NORN_MAX_LABEL_LEN) {
    Some(v) => out.set("otherwise", Json::string(v))
    None => ()
  }
  match rec.get("revised") {
    Some(True) => out.set("revised", Json::boolean(true))
    _ => ()
  }
  match json_trim_bounded(rec, "previousText", 4000) {
    Some(v) => out.set("previousText", Json::string(v))
    None => ()
  }
  match rec.get("formAnswers") {
    Some(fa) =>
      match json_plain_obj(fa) {
        Some(fam) => {
          let fa_out : Map[String, Json] = Map([])
          let mut count = 0
          for k, v in fam {
            if count >= 12 {
              break
            }
            count = count + 1
            match v {
              Array(arr) => {
                let items : Array[Json] = []
                let lim = min_int(arr.length(), NORN_MAX_OPTIONS)
                for i = 0; i < lim; i = i + 1 {
                  match arr[i] {
                    String(s) =>
                      match trim_bounded_str(s, NORN_MAX_LABEL_LEN) {
                        Some(t) => items.push(Json::string(t))
                        None => ()
                      }
                    _ => ()
                  }
                }
                if items.length() > 0 {
                  fa_out.set(k, Json::array(items))
                }
              }
              _ => ()
            }
          }
          if fa_out.length() > 0 {
            out.set("formAnswers", Json::object(fa_out))
          }
        }
        None => ()
      }
    None => ()
  }
  match json_trim_bounded(rec, "at", 64) {
    Some(v) => out.set("at", Json::string(v))
    None => ()
  }
  Some(Json::object(out).stringify())
}

///|
#export_name("parseNornRequestCardMetadataJsonMbt")
pub fn parse_norn_request_card_metadata_json_mbt(raw_json : String) -> String? {
  let root = match parse_sentinel_envelope(raw_json) {
    Some(v) => v
    None => return None
  }
  let meta = match json_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  let record = match meta.get("nornRequest") {
    Some(v) =>
      match json_plain_obj(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let ref_val = match json_non_blank_raw(record, "ref") {
    Some(s) => s
    None => return None
  }
  let verb = match json_non_blank_raw(record, "verb") {
    Some(s) => s
    None => return None
  }
  let holder = match json_non_blank_raw(record, "holder") {
    Some(s) => s
    None => return None
  }
  let asked = match json_non_blank_raw(record, "text") {
    Some(s) => s
    None => return None
  }
  let holder_user_id = json_non_blank_raw(record, "holderUserId")
  let holder_instance_id = json_non_blank_raw(record, "holderInstanceId")
  let holder_kind = match record.get("holderKind") {
    Some(String("agent")) => "agent"
    Some(String("person")) => "person"
    _ =>
      match holder_user_id {
        Some(_) => "person"
        None => "agent"
      }
  }
  if holder_kind == "person" {
    match holder_user_id {
      None => return None
      Some(_) => ()
    }
  }
  let options : Array[Json] = []
  match record.get("options") {
    Some(Array(arr)) =>
      for item in arr {
        match item {
          String(s) => options.push(Json::string(s))
          _ => ()
        }
      }
    _ => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("ref", Json::string(ref_val))
  out.set("verb", Json::string(verb))
  out.set("holder", Json::string(holder))
  out.set("holderKind", Json::string(holder_kind))
  out.set(
    "holderUserId",
    match holder_user_id {
      Some(s) => Json::string(s)
      None => Json::null()
    },
  )
  match holder_instance_id {
    Some(s) => out.set("holderInstanceId", Json::string(s))
    None => ()
  }
  out.set("text", Json::string(asked))
  out.set(
    "about",
    match json_non_blank_raw(record, "about") {
      Some(s) => Json::string(s)
      None => Json::null()
    },
  )
  out.set(
    "context",
    match json_non_blank_raw(record, "context") {
      Some(s) => Json::string(s)
      None => Json::null()
    },
  )
  out.set("options", Json::array(options))
  out.set(
    "by",
    match json_non_blank_raw(record, "by") {
      Some(s) => Json::string(s)
      None => Json::null()
    },
  )
  out.set(
    "asker",
    match json_non_blank_raw(record, "asker") {
      Some(s) => Json::string(s)
      None => Json::null()
    },
  )
  out.set(
    "otherwise",
    match json_non_blank_raw(record, "otherwise") {
      Some(s) => Json::string(s)
      None => Json::null()
    },
  )
  out.set(
    "delegatedBy",
    match json_non_blank_raw(record, "delegatedBy") {
      Some(s) => Json::string(s)
      None => Json::null()
    },
  )
  match normalize_presentation_obj(record) {
    Some(pres) =>
      for k, v in pres {
        out.set(k, v)
      }
    None => ()
  }
  Some(Json::object(out).stringify())
}

///|
#export_name("nornFormAnswersPlanMbt")
pub fn norn_form_answers_plan_mbt(
  answer_text : String,
  questions : FixedArray[RawNornFormQuestionKey],
  explicit_keys : FixedArray[String],
  explicit_vals : FixedArray[FixedArray[String]],
) -> FixedArray[RawNornFormAnswerPlanEntry] {
  if explicit_keys.length() > 0 {
    let exp_map : Map[String, Array[String]] = Map([])
    let n = min_int(explicit_keys.length(), explicit_vals.length())
    for i = 0; i < n; i = i + 1 {
      let cleaned : Array[String] = []
      for v in explicit_vals[i] {
        let t = trim_js_ws(v)
        if t.length() > 0 {
          cleaned.push(t)
        }
      }
      exp_map.set(explicit_keys[i], cleaned)
    }
    let out : Array[RawNornFormAnswerPlanEntry] = []
    for q in questions {
      match exp_map.get(q.id) {
        Some(vals) =>
          if vals.length() > 0 {
            out.push({
              question_id: q.id,
              values: FixedArray::from_array(vals),
              needs_multi_split: false,
              raw_value: "",
              allow_newline: false,
            })
          }
        None => ()
      }
    }
    if out.length() > 0 {
      return FixedArray::from_array(out)
    }
  }
  let trimmed = trim_js_ws(answer_text)
  if trimmed.length() == 0 || questions.length() == 0 {
    return FixedArray::from_array([])
  }
  if questions.length() == 1 {
    let only = questions[0]
    if only.is_multiple {
      return FixedArray::from_array([
        {
          question_id: only.id,
          values: FixedArray::from_array([]),
          needs_multi_split: true,
          raw_value: trimmed,
          allow_newline: true,
        },
      ])
    }
    return FixedArray::from_array([
      {
        question_id: only.id,
        values: FixedArray::from_array([trimmed]),
        needs_multi_split: false,
        raw_value: "",
        allow_newline: false,
      },
    ])
  }
  let by_id : Map[String, RawNornFormAnswerPlanEntry] = Map([])
  let order : Array[String] = []
  for raw_line in split_lines_lf(trimmed) {
    let line = trim_js_ws(raw_line)
    if line.length() == 0 {
      continue
    }
    let sep = index_of_code_unit(line, 58, 0)
    if sep <= 0 {
      continue
    }
    let key = trim_js_ws(line.unsafe_substring(start=0, end=sep))
    let val = trim_js_ws(line.unsafe_substring(start=sep + 1, end=line.length()))
    if val.length() == 0 {
      continue
    }
    let mut matched : RawNornFormQuestionKey? = None
    for cand in questions {
      if cand.id == key ||
        cand.label == key ||
        (cand.header.length() > 0 && cand.header == key) {
        matched = Some(cand)
        break
      }
    }
    match matched {
      None => continue
      Some(q) => {
        if !by_id.contains(q.id) {
          order.push(q.id)
        }
        if q.is_multiple {
          by_id.set(q.id, {
            question_id: q.id,
            values: FixedArray::from_array([]),
            needs_multi_split: true,
            raw_value: val,
            allow_newline: false,
          })
        } else {
          by_id.set(q.id, {
            question_id: q.id,
            values: FixedArray::from_array([val]),
            needs_multi_split: false,
            raw_value: "",
            allow_newline: false,
          })
        }
      }
    }
  }
  if order.length() == 0 {
    return FixedArray::from_array([
      {
        question_id: questions[0].id,
        values: FixedArray::from_array([trimmed]),
        needs_multi_split: false,
        raw_value: "",
        allow_newline: false,
      },
    ])
  }
  let out : Array[RawNornFormAnswerPlanEntry] = []
  for qid in order {
    match by_id.get(qid) {
      Some(entry) => out.push(entry)
      None => ()
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("nornInferSelectedSingleMbt")
pub fn norn_infer_selected_single_mbt(
  answer_text : String,
  option_values : FixedArray[String],
  option_labels : FixedArray[String],
) -> String? {
  let trimmed = trim_js_ws(answer_text)
  let n = min_int(option_values.length(), option_labels.length())
  if trimmed.length() == 0 || n == 0 {
    return None
  }
  for i = 0; i < n; i = i + 1 {
    if option_values[i] == trimmed || option_labels[i] == trimmed {
      return Some(option_values[i])
    }
  }
  // Parameterized Norn constructor `^([A-Z][A-Za-z0-9]*)\(`
  let open_idx = index_of_code_unit(trimmed, 40, 0)
  if open_idx >= 1 {
    let first = trimmed.code_unit_at(0).to_int()
    if first >= 65 && first <= 90 {
      let mut all_alnum = true
      for i = 1; i < open_idx; i = i + 1 {
        if !is_ascii_alnum(trimmed.code_unit_at(i).to_int()) {
          all_alnum = false
          break
        }
      }
      if all_alnum {
        let prefix = trimmed.unsafe_substring(start=0, end=open_idx + 1)
        for i = 0; i < n; i = i + 1 {
          if starts_with_at(option_values[i], prefix, 0) {
            return Some(option_values[i])
          }
        }
      }
    }
  }
  None
}

///|
#export_name("nornMatchSelectedPartsMbt")
pub fn norn_match_selected_parts_mbt(
  parts : FixedArray[String],
  option_values : FixedArray[String],
  option_labels : FixedArray[String],
) -> FixedArray[String] {
  let n = min_int(option_values.length(), option_labels.length())
  let matched : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for part in parts {
    for i = 0; i < n; i = i + 1 {
      if option_values[i] == part || option_labels[i] == part {
        let val = option_values[i]
        if !seen.contains(val) {
          seen.set(val, true)
          matched.push(val)
        }
        break
      }
    }
  }
  FixedArray::from_array(matched)
}
