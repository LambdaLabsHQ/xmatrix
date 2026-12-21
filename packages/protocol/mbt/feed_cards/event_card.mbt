///|
pub(all) struct MbtEventCardWords {
  en : String
  zh : String
}

///|
pub(all) struct MbtEventCardLink {
  url : String
  label : MbtEventCardWords
}

///|
pub(all) struct MbtEventCard {
  tone : String
  provider : String?
  title : MbtEventCardWords
  value : String?
  note : MbtEventCardWords?
  excerpt : String?
  meta : FixedArray[MbtEventCardWords]
  link : MbtEventCardLink?
}

///|
pub(all) struct MbtFactIdentity {
  factKey : String
  factRank : Int?
}

///|
pub(all) struct MbtAppStoreCardInput {
  kind : String
  app : String?
  previous : String?
  next : String?
  url : String?
  feedbackKind : String?
  feedbackId : String?
  build : String?
  device : String?
  os : String?
  comment : String?
  screenshotCount : Int?
  productKind : String?
  productId : String?
}

///|
priv struct StateDescriptor {
  en : String
  zh : String
  tone : String
  note : MbtEventCardWords?
}

///|
priv struct ExtractedMarkdownLink {
  start : Int
  end : Int
  label : String
  url : String
}

///|
priv struct ParsedLinkedEventLine {
  title : String
  source : String?
  url : String?
  details : Array[String]
  fact_key : String?
  fact_rank : Int?
}

///|
fn same_words(v : String) -> MbtEventCardWords {
  { en: v, zh: v }
}

///|
fn open_in_label(provider_name : String?) -> MbtEventCardWords {
  let name = match provider_name {
    Some(p) => trim_js(p)
    None => ""
  }
  if name.length() == 0 || name.to_lower() == "webhook" {
    { en: "Open link", zh: "打开链接" }
  } else {
    { en: "Open in " + name, zh: "在 " + name + " 中查看" }
  }
}

///|
fn str_starts_with(s : String, prefix : String) -> Bool {
  let plen = prefix.length()
  if s.length() < plen {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if s.code_unit_at(i) != prefix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn str_ends_with(s : String, suffix : String) -> Bool {
  let slen = suffix.length()
  let len = s.length()
  if len < slen {
    return false
  }
  let offset = len - slen
  for i = 0; i < slen; i = i + 1 {
    if s.code_unit_at(offset + i) != suffix.code_unit_at(i) {
      return false
    }
  }
  true
}

///|
fn str_index_of_from(s : String, needle : String, from_idx : Int) -> Int {
  let slen = s.length()
  let nlen = needle.length()
  if nlen == 0 {
    return if from_idx < 0 {
      0
    } else if from_idx > slen {
      slen
    } else {
      from_idx
    }
  }
  if nlen > slen {
    return -1
  }
  let start = if from_idx < 0 { 0 } else { from_idx }
  let limit = slen - nlen
  for i = start; i <= limit; i = i + 1 {
    let mut matched = true
    for j = 0; j < nlen; j = j + 1 {
      if s.code_unit_at(i + j) != needle.code_unit_at(j) {
        matched = false
        break
      }
    }
    if matched {
      return i
    }
  }
  -1
}

///|
fn str_contains_char(s : String, target : Int) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    if s.code_unit_at(i).to_int() == target {
      return true
    }
  }
  false
}

///|
fn split_str(s : String, delim : String) -> Array[String] {
  let out : Array[String] = []
  let dlen = delim.length()
  if dlen == 0 {
    out.push(s)
    return out
  }
  let mut pos = 0
  let slen = s.length()
  while pos <= slen {
    let idx = str_index_of_from(s, delim, pos)
    if idx == -1 {
      out.push(slice_str(s, pos, slen))
      break
    }
    out.push(slice_str(s, pos, idx))
    pos = idx + dlen
  }
  out
}

///|
fn join_strs(parts : Array[String], sep : String) -> String {
  let buf = StringBuilder()
  for i = 0; i < parts.length(); i = i + 1 {
    if i > 0 {
      buf.write_string(sep)
    }
    buf.write_string(parts[i])
  }
  buf.to_string()
}

///|
fn replace_crlf(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c == 0x0D && i + 1 < len && s.code_unit_at(i + 1).to_int() == 0x0A {
      buf.write_char('\n')
      i = i + 2
    } else {
      buf.write_string(slice_str(s, i, i + 1))
      i = i + 1
    }
  }
  buf.to_string()
}

///|
fn safe_https_url(value : String?) -> String? {
  let v = match value {
    Some(s) => trim_js(s)
    None => return None
  }
  if v.length() <= 8 || !str_starts_with(v, "https://") {
    return None
  }
  for i = 8; i < v.length(); i = i + 1 {
    let c = v.code_unit_at(i).to_int()
    if is_js_ws(c) || c == 0x3C || c == 0x3E {
      return None
    }
  }
  Some(v)
}

///|
fn is_valid_provider_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 64 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = (c >= 0x61 && c <= 0x7A) || (c >= 0x30 && c <= 0x39) || c == 0x2D
    if !ok {
      return false
    }
  }
  true
}

///|
fn ascii_upper_first(s : String) -> String {
  if s.length() == 0 {
    return s
  }
  let c = s.code_unit_at(0).to_int()
  if c >= 0x61 && c <= 0x7A {
    let ch = Int::unsafe_to_char(c - 32)
    let buf = StringBuilder()
    buf.write_char(ch)
    buf.write_string(slice_str(s, 1, s.length()))
    buf.to_string()
  } else {
    s
  }
}

///|
fn humanize_token(code : String) -> String {
  let t = trim_js(code)
  let step1 = StringBuilder()
  let mut in_sep = false
  for i = 0; i < t.length(); i = i + 1 {
    let c = t.code_unit_at(i).to_int()
    if c == 0x5F || c == 0x2D {
      if !in_sep {
        step1.write_char(' ')
        in_sep = true
      }
    } else {
      in_sep = false
      step1.write_string(slice_str(t, i, i + 1))
    }
  }
  let s1 = step1.to_string()
  let step2 = StringBuilder()
  let mut in_ws = false
  for i = 0; i < s1.length(); i = i + 1 {
    let c = s1.code_unit_at(i).to_int()
    if is_js_ws(c) {
      if !in_ws {
        step2.write_char(' ')
        in_ws = true
      }
    } else {
      in_ws = false
      step2.write_string(slice_str(s1, i, i + 1))
    }
  }
  let words = step2.to_string().to_lower()
  if words.length() > 0 {
    ascii_upper_first(words)
  } else {
    code
  }
}

///|
fn capitalize_sentence(value : String) -> String {
  let trimmed = trim_js(value)
  if trimmed.length() == 0 {
    return ""
  }
  ascii_upper_first(trimmed)
}

///|
fn lookup_version_state(code : String) -> StateDescriptor? {
  match code {
    "PREPARE_FOR_SUBMISSION" =>
      Some({
        en: "Prepare for submission",
        zh: "准备提交",
        tone: "plain",
        note: None,
      })
    "READY_FOR_REVIEW" =>
      Some({
        en: "Ready for review",
        zh: "待送审",
        tone: "plain",
        note: None,
      })
    "WAITING_FOR_REVIEW" =>
      Some({
        en: "Waiting for review",
        zh: "等待审核",
        tone: "plain",
        note: Some({
          en: "Submitted; waiting for App Review",
          zh: "已提交，等待 App Store 审核",
        }),
      })
    "IN_REVIEW" =>
      Some({
        en: "In review",
        zh: "审核中",
        tone: "plain",
        note: Some({
          en: "App Review started",
          zh: "App Store 已开始审核",
        }),
      })
    "DEVELOPER_REJECTED" =>
      Some({
        en: "Withdrawn from review",
        zh: "已撤回审核",
        tone: "plain",
        note: Some({
          en: "Withdrawn by developer",
          zh: "开发者主动撤回",
        }),
      })
    "REJECTED" =>
      Some({
        en: "App Review rejected",
        zh: "审核被拒",
        tone: "bad",
        note: Some({
          en: "Run review_messages to read Apple's feedback",
          zh: "可用 review_messages 查看拒审原因",
        }),
      })
    "METADATA_REJECTED" =>
      Some({
        en: "Metadata rejected",
        zh: "元数据被拒",
        tone: "bad",
        note: Some({
          en: "Listing rejected; the build can stay. Run review_messages to read why",
          zh: "商品信息被拒，构建包可保留；可用 review_messages 查看原因",
        }),
      })
    "INVALID_BINARY" =>
      Some({
        en: "Invalid binary",
        zh: "构建包无效",
        tone: "bad",
        note: Some({
          en: "Apple refused the build; upload a new one",
          zh: "苹果拒绝了该构建包，请重新上传",
        }),
      })
    "PENDING_DEVELOPER_RELEASE" =>
      Some({
        en: "Approved · ready to release",
        zh: "审核通过 · 待手动发布",
        tone: "good",
        note: Some({
          en: "Waiting for you to release it",
          zh: "已过审，等待手动发布",
        }),
      })
    "PENDING_APPLE_RELEASE" =>
      Some({
        en: "Approved · scheduled release",
        zh: "审核通过 · 待定时发布",
        tone: "good",
        note: Some({
          en: "Apple will release it on its scheduled date",
          zh: "已过审，苹果将按预定时间发布",
        }),
      })
    "PROCESSING_FOR_DISTRIBUTION" =>
      Some({
        en: "Processing for distribution",
        zh: "发布处理中",
        tone: "good",
        note: Some({
          en: "Approved; being published to the App Store",
          zh: "已过审，正在发布到 App Store",
        }),
      })
    "READY_FOR_DISTRIBUTION" =>
      Some({
        en: "Live on the App Store",
        zh: "已上架 App Store",
        tone: "good",
        note: None,
      })
    "READY_FOR_SALE" =>
      Some({
        en: "Live on the App Store",
        zh: "已上架 App Store",
        tone: "good",
        note: None,
      })
    "PREORDER_READY_FOR_SALE" =>
      Some({
        en: "Pre-order live",
        zh: "已开启预订",
        tone: "good",
        note: None,
      })
    "WAITING_FOR_EXPORT_COMPLIANCE" =>
      Some({
        en: "Export compliance needed",
        zh: "待填写出口合规",
        tone: "bad",
        note: Some({
          en: "Waiting for export compliance answers",
          zh: "等待完成出口合规声明",
        }),
      })
    "PENDING_CONTRACT" =>
      Some({
        en: "Pending contract",
        zh: "待签署协议",
        tone: "bad",
        note: None,
      })
    "REMOVED_FROM_SALE" =>
      Some({
        en: "Removed from sale",
        zh: "已下架",
        tone: "plain",
        note: None,
      })
    "DEVELOPER_REMOVED_FROM_SALE" =>
      Some({
        en: "Removed from sale",
        zh: "已下架",
        tone: "plain",
        note: None,
      })
    "REPLACED_WITH_NEW_VERSION" =>
      Some({
        en: "Replaced by new version",
        zh: "已被新版本替代",
        tone: "plain",
        note: None,
      })
    _ => None
  }
}

///|
fn lookup_build_state(code : String) -> StateDescriptor? {
  match code {
    "COMPLETE" =>
      Some({
        en: "Build processed",
        zh: "构建已处理完成",
        tone: "good",
        note: Some({
          en: "Ready to attach to an App Store version",
          zh: "已可关联到 App Store 版本",
        }),
      })
    "FAILED" =>
      Some({
        en: "Build upload failed",
        zh: "构建上传失败",
        tone: "bad",
        note: Some({
          en: "Apple could not process the upload; read the reason in App Store Connect",
          zh: "苹果无法处理该构建，请在 App Store Connect 查看原因",
        }),
      })
    "PROCESSING" =>
      Some({
        en: "Processing build",
        zh: "构建处理中",
        tone: "plain",
        note: None,
      })
    "AWAITING_UPLOAD" =>
      Some({
        en: "Awaiting build upload",
        zh: "等待构建上传",
        tone: "plain",
        note: None,
      })
    _ => None
  }
}

///|
fn lookup_beta_state(code : String) -> StateDescriptor? {
  match code {
    "BETA_APPROVED" =>
      Some({
        en: "TestFlight approved",
        zh: "TestFlight 审核通过",
        tone: "good",
        note: None,
      })
    "IN_BETA_TESTING" =>
      Some({
        en: "Live on TestFlight",
        zh: "TestFlight 测试中",
        tone: "good",
        note: None,
      })
    "READY_FOR_BETA_TESTING" =>
      Some({
        en: "Ready for TestFlight testing",
        zh: "已可开始 TestFlight 测试",
        tone: "good",
        note: None,
      })
    "WAITING_FOR_BETA_REVIEW" =>
      Some({
        en: "Waiting for TestFlight review",
        zh: "等待 TestFlight 审核",
        tone: "plain",
        note: None,
      })
    "IN_BETA_REVIEW" =>
      Some({
        en: "In TestFlight review",
        zh: "TestFlight 审核中",
        tone: "plain",
        note: None,
      })
    "READY_FOR_BETA_SUBMISSION" =>
      Some({
        en: "Ready for TestFlight submission",
        zh: "待提交 TestFlight",
        tone: "plain",
        note: None,
      })
    "BETA_REJECTED" =>
      Some({
        en: "TestFlight rejected",
        zh: "TestFlight 审核被拒",
        tone: "bad",
        note: None,
      })
    "EXPIRED" =>
      Some({
        en: "TestFlight build expired",
        zh: "TestFlight 构建已过期",
        tone: "bad",
        note: None,
      })
    "MISSING_EXPORT_COMPLIANCE" =>
      Some({
        en: "Export compliance needed",
        zh: "待填写出口合规",
        tone: "bad",
        note: None,
      })
    _ => None
  }
}

///|
fn lookup_commerce_state(code : String) -> StateDescriptor? {
  match code {
    "APPROVED" =>
      Some({ en: "Approved", zh: "审核通过", tone: "good", note: None })
    "WAITING_FOR_REVIEW" =>
      Some({
        en: "Waiting for review",
        zh: "等待审核",
        tone: "plain",
        note: None,
      })
    "IN_REVIEW" =>
      Some({ en: "In review", zh: "审核中", tone: "plain", note: None })
    "SUBMITTED" =>
      Some({ en: "Submitted", zh: "已提交", tone: "plain", note: None })
    "READY_TO_SUBMIT" =>
      Some({ en: "Ready to submit", zh: "待提交", tone: "plain", note: None })
    "REJECTED" =>
      Some({ en: "Rejected", zh: "审核被拒", tone: "bad", note: None })
    "DEVELOPER_ACTION_NEEDED" =>
      Some({
        en: "Action needed",
        zh: "需要开发者处理",
        tone: "bad",
        note: None,
      })
    "MISSING_METADATA" =>
      Some({
        en: "Missing metadata",
        zh: "缺少商品信息",
        tone: "bad",
        note: None,
      })
    "REMOVED_FROM_SALE" =>
      Some({
        en: "Removed from sale",
        zh: "已下架",
        tone: "plain",
        note: None,
      })
    "DEVELOPER_REMOVED_FROM_SALE" =>
      Some({
        en: "Removed from sale",
        zh: "已下架",
        tone: "plain",
        note: None,
      })
    _ => None
  }
}

///|
fn describe_state(kind : String, code : String) -> StateDescriptor {
  let found = match kind {
    "version" => lookup_version_state(code)
    "build" => lookup_build_state(code)
    "beta" => lookup_beta_state(code)
    _ => lookup_commerce_state(code)
  }
  match found {
    Some(d) => d
    None => {
      let label = humanize_token(code)
      { en: label, zh: label, tone: "plain", note: None }
    }
  }
}

///|
fn combine_transition_note(
  previous : StateDescriptor?,
  note : MbtEventCardWords?,
) -> MbtEventCardWords? {
  match (note, previous) {
    (Some(n), Some(p)) =>
      Some({
        en: n.en + " · From " + p.en,
        zh: n.zh + " · 原状态：" + p.zh,
      })
    (Some(n), None) => Some(n)
    (None, Some(p)) => Some({ en: "From " + p.en, zh: "原状态：" + p.zh })
    (None, None) => None
  }
}

///|
#export_name("appStoreConnectEventCard")
pub fn app_store_connect_event_card(
  input : MbtAppStoreCardInput,
) -> MbtEventCard {
  let url = safe_https_url(input.url)
  let link : MbtEventCardLink? = match url {
    Some(u) =>
      Some({ url: u, label: open_in_label(Some("App Store Connect")) })
    None => None
  }
  let app_meta : Array[MbtEventCardWords] = match input.app {
    Some(a) => if a.length() > 0 && a != "app" { [same_words(a)] } else { [] }
    None => []
  }
  if input.kind == "feedback" {
    let is_crash = match input.feedbackKind {
      Some(fk) => fk == "crash"
      None => false
    }
    let meta : Array[MbtEventCardWords] = []
    for m in app_meta {
      meta.push(m)
    }
    meta.push({ en: "TestFlight", zh: "TestFlight" })
    match input.build {
      Some(b) =>
        if b.length() > 0 {
          meta.push({ en: "Build " + b, zh: "构建 " + b })
        }
      None => ()
    }
    match input.device {
      Some(d) => if d.length() > 0 { meta.push(same_words(d)) }
      None => ()
    }
    match input.os {
      Some(o) => if o.length() > 0 { meta.push(same_words(o)) }
      None => ()
    }
    match input.screenshotCount {
      Some(cnt) =>
        if cnt > 0 {
          let noun = if cnt == 1 { "screenshot" } else { "screenshots" }
          meta.push({
            en: cnt.to_string() + " " + noun,
            zh: cnt.to_string() + " 张截图",
          })
        }
      None => ()
    }
    match input.feedbackId {
      Some(fid) => if fid.length() > 0 { meta.push(same_words(fid)) }
      None => ()
    }
    let excerpt : String? = match input.comment {
      Some(c) => {
        let tc = trim_js(c)
        if tc.length() > 0 {
          Some(slice_str(tc, 0, 280))
        } else {
          None
        }
      }
      None => None
    }
    return {
      tone: if is_crash {
        "bad"
      } else {
        "plain"
      },
      provider: Some("appstoreconnect"),
      title: if is_crash {
        { en: "TestFlight crash report", zh: "收到 TestFlight 崩溃报告" }
      } else {
        {
          en: "TestFlight screenshot feedback",
          zh: "收到 TestFlight 截图反馈",
        }
      },
      value: None,
      note: None,
      excerpt,
      meta: FixedArray::from_array(meta),
      link,
    }
  }
  let next_code = match input.next {
    Some(n) => n
    None => ""
  }
  let prev_code : String? = match input.previous {
    Some(p) => if p.length() > 0 { Some(p) } else { None }
    None => None
  }
  let (table_kind, extra_meta, title_prefix) : (
    String,
    Array[MbtEventCardWords],
    MbtEventCardWords?,
  ) = if input.kind == "version" {
    ("version", [{ en: "App Store version", zh: "App Store 版本" }], None)
  } else if input.kind == "build" {
    ("build", [{ en: "Build upload", zh: "构建上传" }], None)
  } else if input.kind == "beta" {
    (
      "beta",
      [{ en: "TestFlight external build", zh: "TestFlight 外部测试" }],
      None,
    )
  } else {
    let kind_label : MbtEventCardWords = match input.productKind {
      Some(pk) =>
        if pk == "subscription" {
          { en: "Subscription", zh: "订阅商品" }
        } else {
          { en: "In-app purchase", zh: "内购商品" }
        }
      None => { en: "In-app purchase", zh: "内购商品" }
    }
    let prod_meta : Array[MbtEventCardWords] = match input.productId {
      Some(pid) =>
        if pid.length() > 0 {
          [same_words("ID " + pid)]
        } else {
          []
        }
      None => []
    }
    ("commerce", prod_meta, Some(kind_label))
  }
  let eff_prev = if table_kind == "build" { None } else { prev_code }
  let next_desc = describe_state(table_kind, next_code)
  let prev_desc = match eff_prev {
    Some(pc) => Some(describe_state(table_kind, pc))
    None => None
  }
  let note = combine_transition_note(prev_desc, next_desc.note)
  let title : MbtEventCardWords = match title_prefix {
    Some(tp) =>
      { en: tp.en + " · " + next_desc.en, zh: tp.zh + " · " + next_desc.zh }
    None => { en: next_desc.en, zh: next_desc.zh }
  }
  let meta : Array[MbtEventCardWords] = []
  for m in app_meta {
    meta.push(m)
  }
  for m in extra_meta {
    meta.push(m)
  }
  {
    tone: next_desc.tone,
    provider: Some("appstoreconnect"),
    title,
    value: None,
    note,
    excerpt: None,
    meta: FixedArray::from_array(meta),
    link,
  }
}

///|
fn strip_leading_status_emoji(title : String) -> String {
  let len = title.length()
  if len == 0 {
    return ""
  }
  let c0 = title.code_unit_at(0).to_int()
  let mut skip = 0
  if c0 == 0x2705 || c0 == 0x274C {
    skip = 1
  } else if c0 == 0x26A0 && len >= 2 && title.code_unit_at(1).to_int() == 0xFE0F {
    skip = 2
  } else if c0 == 0xD83D && len >= 2 {
    let c1 = title.code_unit_at(1).to_int()
    if c1 == 0xDD34 || c1 == 0xDFE2 || c1 == 0xDFE1 {
      skip = 2
    }
  }
  if skip > 0 {
    while skip < len && is_js_ws(title.code_unit_at(skip).to_int()) {
      skip = skip + 1
    }
    trim_js(slice_str(title, skip, len))
  } else {
    trim_js(title)
  }
}

///|
fn is_ascii_word_char(c : Int) -> Bool {
  (c >= 0x61 && c <= 0x7A) ||
  (c >= 0x41 && c <= 0x5A) ||
  (c >= 0x30 && c <= 0x39) ||
  c == 0x5F
}

///|
fn has_bounded_phrase(lower_text : String, phrase : String) -> Bool {
  let tlen = lower_text.length()
  let plen = phrase.length()
  if plen == 0 || plen > tlen {
    return false
  }
  let mut pos = 0
  while pos <= tlen - plen {
    let idx = str_index_of_from(lower_text, phrase, pos)
    if idx == -1 {
      return false
    }
    let left_ok = idx == 0 ||
      !is_ascii_word_char(lower_text.code_unit_at(idx - 1).to_int())
    let end = idx + plen
    let right_ok = end == tlen ||
      !is_ascii_word_char(lower_text.code_unit_at(end).to_int())
    if left_ok && right_ok {
      return true
    }
    pos = idx + 1
  }
  false
}

///|
fn starts_with_bounded_word(lower_text : String, word : String) -> Bool {
  if !str_starts_with(lower_text, word) {
    return false
  }
  let wlen = word.length()
  wlen == lower_text.length() ||
  !is_ascii_word_char(lower_text.code_unit_at(wlen).to_int())
}

///|
fn infer_tone(feature : String?, title : String) -> String {
  match feature {
    Some(f) =>
      if f.length() > 0 {
        if f == "succeeded" ||
          f == "resolved" ||
          f == "issue.resolved" ||
          f == "closed" {
          return "good"
        }
        if f == "failed" ||
          f == "fired" ||
          f == "firing" ||
          f == "triggered" ||
          f == "alert" ||
          f == "issue.regressed" ||
          f == "issue.created" {
          return "bad"
        }
      }
    None => ()
  }
  let lower = title.to_lower()
  let starts_check = lower.length() >= 1 &&
    lower.code_unit_at(0).to_int() == 0x2705
  let has_good = starts_check ||
    starts_with_bounded_word(lower, "resolved") ||
    has_bounded_phrase(lower, "succeeded") ||
    has_bounded_phrase(lower, "passed") ||
    has_bounded_phrase(lower, "ready") ||
    has_bounded_phrase(lower, "deployed") ||
    has_bounded_phrase(lower, "merged") ||
    has_bounded_phrase(lower, "resolved") ||
    has_bounded_phrase(lower, "approved") ||
    has_bounded_phrase(lower, "complete") ||
    has_bounded_phrase(lower, "published") ||
    has_bounded_phrase(lower, "released") ||
    has_bounded_phrase(lower, "fixed")
  if has_good {
    let negated = has_bounded_phrase(lower, "failed") ||
      has_bounded_phrase(lower, "failure") ||
      has_bounded_phrase(lower, "error") ||
      has_bounded_phrase(lower, "rejected") ||
      has_bounded_phrase(lower, "unresolved") ||
      has_bounded_phrase(lower, "not ready") ||
      has_bounded_phrase(lower, "unpublished") ||
      has_bounded_phrase(lower, "prereleased") ||
      has_bounded_phrase(lower, "deleted") ||
      has_bounded_phrase(lower, "cancelled") ||
      has_bounded_phrase(lower, "canceled") ||
      has_bounded_phrase(lower, "unfixed")
    if !negated {
      return "good"
    }
  }
  let starts_red = (
      lower.length() >= 2 &&
      lower.code_unit_at(0).to_int() == 0xD83D &&
      lower.code_unit_at(1).to_int() == 0xDD34
    ) ||
    (lower.length() >= 1 && lower.code_unit_at(0).to_int() == 0x274C)
  let has_bad = starts_red ||
    starts_with_bounded_word(lower, "fired") ||
    starts_with_bounded_word(lower, "firing") ||
    starts_with_bounded_word(lower, "critical") ||
    has_bounded_phrase(lower, "failed") ||
    has_bounded_phrase(lower, "failure") ||
    has_bounded_phrase(lower, "error") ||
    has_bounded_phrase(lower, "crashed") ||
    has_bounded_phrase(lower, "rejected") ||
    has_bounded_phrase(lower, "triggered") ||
    has_bounded_phrase(lower, "critical") ||
    has_bounded_phrase(lower, "alert")
  if has_bad {
    return "bad"
  }
  "plain"
}

///|
fn extract_fenced_block_inner(detail : String) -> String? {
  let first_nl = str_index_of_from(detail, "\n", 0)
  if first_nl < 3 {
    return None
  }
  let mut last_nl = -1
  for i = detail.length() - 1; i > first_nl; i = i - 1 {
    if detail.code_unit_at(i).to_int() == 0x0A {
      last_nl = i
      break
    }
  }
  if last_nl <= first_nl {
    return None
  }
  let close_len = detail.length() - (last_nl + 1)
  if close_len < 3 || close_len > first_nl {
    return None
  }
  let marker = detail.code_unit_at(last_nl + 1).to_int()
  if marker != 0x60 && marker != 0x7E {
    return None
  }
  for i = last_nl + 1; i < detail.length(); i = i + 1 {
    if detail.code_unit_at(i).to_int() != marker {
      return None
    }
  }
  for i = 0; i < close_len; i = i + 1 {
    if detail.code_unit_at(i).to_int() != marker {
      return None
    }
  }
  Some(trim_js(slice_str(detail, first_nl + 1, last_nl)))
}

///|
fn has_line_terminator(s : String, from_idx : Int) -> Bool {
  for i = from_idx; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x0A || c == 0x0D || c == 0x2028 || c == 0x2029 {
      return true
    }
  }
  false
}

///|
fn is_inline_key_value(detail : String) -> Bool {
  let len = detail.length()
  if len < 3 {
    return false
  }
  let c0 = detail.code_unit_at(0).to_int()
  if !((c0 >= 0x41 && c0 <= 0x5A) || (c0 >= 0x61 && c0 <= 0x7A)) {
    return false
  }
  let colon = str_index_of_from(detail, ":", 1)
  if colon < 1 || colon > 25 {
    return false
  }
  for i = 1; i < colon; i = i + 1 {
    let c = detail.code_unit_at(i).to_int()
    let ok = (c >= 0x41 && c <= 0x5A) ||
      (c >= 0x61 && c <= 0x7A) ||
      (c >= 0x30 && c <= 0x39) ||
      c == 0x20 ||
      c == 0x5F ||
      c == 0x2D
    if !ok {
      return false
    }
  }
  let mut pos = colon + 1
  if pos >= len || !is_js_ws(detail.code_unit_at(pos).to_int()) {
    return false
  }
  while pos < len && is_js_ws(detail.code_unit_at(pos).to_int()) {
    pos = pos + 1
  }
  if pos >= len {
    return false
  }
  !has_line_terminator(detail, pos)
}

///|
fn is_inline_code_fact(detail : String) -> Bool {
  let len = detail.length()
  if len < 3 ||
    detail.code_unit_at(0).to_int() != 0x60 ||
    detail.code_unit_at(len - 1).to_int() != 0x60 {
    return false
  }
  for i = 1; i < len - 1; i = i + 1 {
    let c = detail.code_unit_at(i).to_int()
    if c == 0x60 || c == 0x0A {
      return false
    }
  }
  true
}

///|
fn is_inline_by_fact(detail : String) -> Bool {
  let len = detail.length()
  if len < 4 || !str_starts_with(detail, "By") {
    return false
  }
  let mut pos = 2
  if !is_js_ws(detail.code_unit_at(pos).to_int()) {
    return false
  }
  while pos < len && is_js_ws(detail.code_unit_at(pos).to_int()) {
    pos = pos + 1
  }
  if pos >= len {
    return false
  }
  !has_line_terminator(detail, pos)
}

///|
fn is_inline_transition_fact(detail : String) -> Bool {
  if str_contains_char(detail, 0x2E) || str_contains_char(detail, 0x0A) {
    return false
  }
  let mut arrow = str_index_of_from(detail, "→", 0)
  while arrow != -1 {
    let left_raw = slice_str(detail, 0, arrow)
    let right_raw = slice_str(detail, arrow + 1, detail.length())
    let left = trim_end_js(left_raw)
    let right = trim_start_js(right_raw)
    if left.length() > 0 &&
      left.length() < left_raw.length() &&
      left.length() <= 60 &&
      right.length() > 0 &&
      right.length() < right_raw.length() &&
      right.length() <= 60 {
      return true
    }
    arrow = str_index_of_from(detail, "→", arrow + 1)
  }
  false
}

///|
fn is_inline_fact(detail : String) -> Bool {
  let len = detail.length()
  if len == 0 || len > 120 {
    return false
  }
  is_inline_key_value(detail) ||
  is_inline_code_fact(detail) ||
  is_inline_by_fact(detail) ||
  is_inline_transition_fact(detail)
}

///|
fn clean_inline_fact(line : String) -> String {
  let trimmed = trim_js(line)
  let len = trimmed.length()
  if len > 2 &&
    trimmed.code_unit_at(0).to_int() == 0x60 &&
    trimmed.code_unit_at(len - 1).to_int() == 0x60 {
    trim_js(slice_str(trimmed, 1, len - 1))
  } else {
    trimmed
  }
}

///|
fn is_generic_source_noise(lower : String) -> Bool {
  lower == "app" ||
  lower == "issue" ||
  lower == "project" ||
  lower == "repository" ||
  lower == "deployment" ||
  lower == "pipeline" ||
  lower == "site" ||
  lower == "incident"
}

///|
#export_name("genericConnectorEventCard")
pub fn generic_connector_event_card(
  providerId : String?,
  providerName : String?,
  providerLabel : String,
  feature : String?,
  title : String,
  url : String?,
  details : FixedArray[String],
  excerpt : String?,
) -> MbtEventCard {
  let raw_parts = split_str(providerLabel, " · ")
  let provider_parts : Array[String] = []
  for part in raw_parts {
    let tp = trim_js(part)
    if tp.length() > 0 {
      provider_parts.push(tp)
    }
  }
  let base_provider = if provider_parts.length() > 0 {
    provider_parts[0]
  } else {
    match providerName {
      Some(pn) => if pn.length() > 0 { pn } else { "App" }
      None => "App"
    }
  }
  let raw_title = strip_leading_status_emoji(trim_js(title))
  let cap_title = capitalize_sentence(raw_title)
  let title_text = if cap_title.length() > 0 { cap_title } else { base_provider }
  let tone = infer_tone(feature, title)
  let clean_url = safe_https_url(url)
  let label_provider = match providerName {
    Some(pn) => if pn.length() > 0 { pn } else { base_provider }
    None => base_provider
  }
  let link_label = open_in_label(Some(label_provider))
  let meta : Array[MbtEventCardWords] = []
  for i = 1; i < provider_parts.length(); i = i + 1 {
    let part = provider_parts[i]
    if part.length() > 0 && !is_generic_source_noise(part.to_lower()) {
      meta.push(same_words(part))
    }
  }
  let mut note_text : String? = None
  let excerpt_parts : Array[String] = []
  match excerpt {
    Some(ex) => {
      let tex = trim_js(ex)
      if tex.length() > 0 {
        excerpt_parts.push(tex)
      }
    }
    None => ()
  }
  let bullet_lines : Array[String] = []
  for raw_detail in details {
    let detail = trim_js(raw_detail)
    if detail.length() == 0 {
      continue
    }
    match extract_fenced_block_inner(detail) {
      Some(inner) => {
        if inner.length() > 0 {
          excerpt_parts.push(inner)
        }
        continue
      }
      None => ()
    }
    if str_starts_with(detail, "- ") {
      bullet_lines.push(detail)
      continue
    }
    if detail.length() <= 120 && meta.length() < 4 && is_inline_fact(detail) {
      meta.push(same_words(clean_inline_fact(detail)))
      continue
    }
    match note_text {
      None => note_text = Some(detail)
      Some(_) =>
        if meta.length() < 4 && detail.length() <= 100 {
          meta.push(same_words(detail))
        } else {
          excerpt_parts.push(detail)
        }
    }
  }
  if bullet_lines.length() > 0 {
    excerpt_parts.push(join_strs(bullet_lines, "\n"))
  }
  let has_url = match clean_url {
    Some(_) => true
    None => false
  }
  if meta.length() == 0 && !has_url && base_provider.length() > 0 {
    meta.push(same_words(base_provider))
  }
  let full_excerpt = slice_str(
    trim_js(join_strs(excerpt_parts, "\n\n")),
    0,
    1200,
  )
  let out_excerpt : String? = if full_excerpt.length() > 0 {
    Some(full_excerpt)
  } else {
    None
  }
  let out_provider : String? = match providerId {
    Some(pid) => if is_valid_provider_id(pid) { Some(pid) } else { None }
    None => None
  }
  let out_note : MbtEventCardWords? = match note_text {
    Some(nt) => Some(same_words(nt))
    None => None
  }
  let out_link : MbtEventCardLink? = match clean_url {
    Some(u) => Some({ url: u, label: link_label })
    None => None
  }
  {
    tone,
    provider: out_provider,
    title: same_words(title_text),
    value: None,
    note: out_note,
    excerpt: out_excerpt,
    meta: FixedArray::from_array(meta),
    link: out_link,
  }
}

///|
fn github_release_action_rank(action_lower : String) -> Int? {
  match action_lower {
    "created" => Some(10)
    "prereleased" => Some(20)
    "published" => Some(30)
    "released" => Some(30)
    "edited" => Some(35)
    "unpublished" => Some(40)
    "deleted" => Some(50)
    _ => None
  }
}

///|
fn extract_inline_markdown_links(line : String) -> Array[ExtractedMarkdownLink] {
  let links : Array[ExtractedMarkdownLink] = []
  let len = line.length()
  let mut cursor = 0
  while cursor < len && links.length() < 16 {
    let open_bracket = str_index_of_from(line, "[", cursor)
    if open_bracket == -1 {
      break
    }
    let close_bracket = str_index_of_from(line, "](", open_bracket + 1)
    if close_bracket == -1 {
      break
    }
    let nested_open = str_index_of_from(line, "[", open_bracket + 1)
    if nested_open != -1 && nested_open < close_bracket {
      cursor = nested_open
      continue
    }
    let close_paren = str_index_of_from(line, ")", close_bracket + 2)
    if close_paren == -1 {
      break
    }
    let label = trim_js(slice_str(line, open_bracket + 1, close_bracket))
    let raw_url = trim_js(slice_str(line, close_bracket + 2, close_paren))
    match safe_https_url(Some(raw_url)) {
      Some(url) =>
        if label.length() > 0 {
          links.push({
            start: open_bracket,
            end: close_paren + 1,
            label,
            url,
          })
          cursor = close_paren + 1
        } else {
          cursor = open_bracket + 1
        }
      None => cursor = open_bracket + 1
    }
  }
  links
}

///|
fn unwrap_inline_markdown_links(line : String) -> String {
  let links = extract_inline_markdown_links(line)
  if links.length() == 0 {
    return line
  }
  let buf = StringBuilder()
  let mut pos = 0
  for link in links {
    buf.write_string(slice_str(line, pos, link.start))
    buf.write_string(link.label)
    pos = link.end
  }
  buf.write_string(slice_str(line, pos, line.length()))
  buf.to_string()
}

///|
fn strip_leading_provider_prefix(text : String, provider_name : String) -> String {
  let plen = provider_name.length()
  if plen == 0 {
    return text
  }
  if text.length() > plen + 1 &&
    slice_str(text, 0, plen).to_lower() == provider_name.to_lower() &&
    text.code_unit_at(plen).to_int() == 0x20 {
    trim_js(slice_str(text, plen + 1, text.length()))
  } else {
    text
  }
}

///|
fn parse_open_fence_marker(trimmed_line : String) -> String? {
  let len = trimmed_line.length()
  if len < 3 {
    return None
  }
  let c0 = trimmed_line.code_unit_at(0).to_int()
  if c0 != 0x60 && c0 != 0x7E {
    return None
  }
  let mut run = 0
  while run < len && trimmed_line.code_unit_at(run).to_int() == c0 {
    run = run + 1
  }
  if run < 3 {
    return None
  }
  for i = run; i < len; i = i + 1 {
    if trimmed_line.code_unit_at(i).to_int() == 0x0A {
      return None
    }
  }
  Some(slice_str(trimmed_line, 0, run))
}

///|
fn split_legacy_details(lines : Array[String]) -> (Array[String], String?) {
  let details : Array[String] = []
  let excerpt_blocks : Array[String] = []
  let mut in_fence : String? = None
  let mut fence_lines : Array[String] = []
  for line in lines {
    match in_fence {
      Some(fence_marker) => {
        if trim_js(line) == fence_marker {
          let block = trim_js(join_strs(fence_lines, "\n"))
          if block.length() > 0 {
            excerpt_blocks.push(block)
          }
          in_fence = None
          fence_lines = []
        } else {
          fence_lines.push(line)
        }
        continue
      }
      None => ()
    }
    let trimmed = trim_js(line)
    match parse_open_fence_marker(trimmed) {
      Some(marker) => {
        in_fence = Some(marker)
        fence_lines = []
      }
      None =>
        if trimmed.length() > 0 {
          details.push(trimmed)
        }
    }
  }
  match in_fence {
    Some(_) =>
      if fence_lines.length() > 0 {
        let block = trim_js(join_strs(fence_lines, "\n"))
        if block.length() > 0 {
          excerpt_blocks.push(block)
        }
      }
    None => ()
  }
  let excerpt = trim_js(join_strs(excerpt_blocks, "\n\n"))
  let out_excerpt = if excerpt.length() > 0 { Some(excerpt) } else { None }
  (details, out_excerpt)
}

///|
fn replace_underscores_with_spaces(s : String) -> String {
  let buf = StringBuilder()
  for i = 0; i < s.length(); i = i + 1 {
    if s.code_unit_at(i).to_int() == 0x5F {
      buf.write_char(' ')
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn parse_linked_event_line(
  provider_id : String,
  provider_name_opt : String?,
  first_line : String,
  rest_lines : Array[String],
) -> ParsedLinkedEventLine? {
  let links = extract_inline_markdown_links(first_line)
  if links.length() == 0 {
    return None
  }
  let provider_name = match provider_name_opt {
    Some(pn) => if pn.length() > 0 { pn } else { humanize_token(provider_id) }
    None => humanize_token(provider_id)
  }
  let mut working = trim_js(first_line)
  if str_ends_with(working, ".") {
    working = trim_end_js(slice_str(working, 0, working.length() - 1))
  }
  let mut primary_url : String? = None
  let mut working_links = extract_inline_markdown_links(working)
  if working_links.length() > 0 {
    let last_link = working_links[working_links.length() - 1]
    let lbl_low = last_link.label.to_lower()
    let is_action_lbl = lbl_low == "details" ||
      lbl_low == "view" ||
      lbl_low == "open" ||
      lbl_low == "link"
    if last_link.end == working.length() - 1 &&
      working.code_unit_at(working.length() - 1).to_int() == 0x29 &&
      last_link.start >= 2 &&
      working.code_unit_at(last_link.start - 1).to_int() == 0x28 &&
      working.code_unit_at(last_link.start - 2).to_int() == 0x20 &&
      is_action_lbl {
      primary_url = Some(last_link.url)
      working = trim_end_js(slice_str(working, 0, last_link.start - 2))
      working_links = extract_inline_markdown_links(working)
    }
  }
  let mut source : String? = None
  let mut source_url : String? = None
  let mut idx = working_links.length() - 1
  while idx >= 0 {
    let candidate = working_links[idx]
    if candidate.start >= 4 &&
      slice_str(working, candidate.start - 4, candidate.start) == " in " {
      let after = slice_str(working, candidate.end, working.length())
      if after.length() == 0 ||
        str_starts_with(after, ":") ||
        str_starts_with(after, " ") {
        source = Some(candidate.label)
        source_url = Some(candidate.url)
        working = trim_js(slice_str(working, 0, candidate.start - 4) + after)
        break
      }
    }
    idx = idx - 1
  }
  let remaining_links = extract_inline_markdown_links(working)
  let fallback_url : String? = if remaining_links.length() > 0 {
    Some(remaining_links[0].url)
  } else {
    source_url
  }
  let url : String? = match primary_url {
    Some(u) => Some(u)
    None => fallback_url
  }
  match source {
    None =>
      if remaining_links.length() == 1 &&
        str_contains_char(remaining_links[0].label, 0x2F) {
        source = Some(remaining_links[0].label)
      }
    Some(_) => ()
  }
  let plain = strip_leading_provider_prefix(
    trim_js(unwrap_inline_markdown_links(working)),
    provider_name,
  )
  let mut fact_key : String? = None
  let mut fact_rank : Int? = None
  let colon_idx = str_index_of_from(plain, ": ", 0)
  let mut title = plain
  let extra_details : Array[String] = []
  if colon_idx > 0 {
    let left = trim_js(slice_str(plain, 0, colon_idx))
    let right = trim_js(slice_str(plain, colon_idx + 2, plain.length()))
    let is_short_state = right.length() > 0 &&
      right.length() <= 32 &&
      !str_contains_char(right, 0x20)
    if is_short_state {
      let lower_left = left.to_lower()
      match source {
        Some(src) =>
          if str_starts_with(lower_left, "release ") && left.length() > 8 {
            let release_name = trim_js(slice_str(left, 8, left.length()))
            if release_name.length() > 0 {
              fact_key = Some(
                "release:" + src.to_lower() + ":" + release_name.to_lower(),
              )
              fact_rank = github_release_action_rank(right.to_lower())
            }
          }
        None => ()
      }
      title = left + " · " + replace_underscores_with_spaces(right)
    } else if right.length() > 0 {
      let lower_left = left.to_lower()
      if has_bounded_phrase(lower_left, "pull request") ||
        has_bounded_phrase(lower_left, "issue") {
        title = right
        extra_details.push(left)
      }
    }
  }
  let cleaned_rest : Array[String] = []
  for line in rest_lines {
    cleaned_rest.push(unwrap_inline_markdown_links(line))
  }
  let (details, excerpt) = split_legacy_details(cleaned_rest)
  let combined : Array[String] = []
  for d in extra_details {
    combined.push(d)
  }
  for d in details {
    combined.push(d)
  }
  match excerpt {
    Some(ex) => combined.push("```\n" + ex + "\n```")
    None => ()
  }
  Some({ title, source, url, details: combined, fact_key, fact_rank })
}

///|
fn extract_sender_provider_id(sender_id : String?) -> String? {
  match sender_id {
    Some(s) =>
      if str_starts_with(s, "app:") {
        let pid = slice_str(s, 4, s.length())
        if is_valid_provider_id(pid) {
          Some(pid)
        } else {
          None
        }
      } else {
        None
      }
    None => None
  }
}

///|
#export_name("legacyConnectorEventFactIdentity")
pub fn legacy_connector_event_fact_identity(
  senderId : String?,
  providerName : String?,
  body : String,
) -> MbtFactIdentity? {
  let provider_id = match extract_sender_provider_id(senderId) {
    Some(pid) => pid
    None => return None
  }
  let normalized = trim_js(replace_crlf(body))
  if normalized.length() == 0 {
    return None
  }
  let nl = str_index_of_from(normalized, "\n", 0)
  let first_line = if nl == -1 {
    normalized
  } else {
    slice_str(normalized, 0, nl)
  }
  if str_contains_char(first_line, 0x0D) || str_starts_with(first_line, "**") {
    return None
  }
  match parse_linked_event_line(provider_id, providerName, first_line, []) {
    Some(parsed) =>
      match parsed.fact_key {
        Some(fk) => Some({ factKey: fk, factRank: parsed.fact_rank })
        None => None
      }
    None => None
  }
}

///|
fn count_code_points(s : String) -> Int {
  let len = s.length()
  let mut count = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let n = s.code_unit_at(i + 1).to_int()
      if n >= 0xDC00 && n <= 0xDFFF {
        i = i + 2
        count = count + 1
        continue
      }
    }
    i = i + 1
    count = count + 1
  }
  count
}

///|
fn parse_legacy_event_head(first_line : String) -> (String, String)? {
  let len = first_line.length()
  if len < 5 || !str_starts_with(first_line, "**") {
    return None
  }
  let mut close_star = -1
  for i = 2; i < len; i = i + 1 {
    let c = first_line.code_unit_at(i).to_int()
    if c == 0x0A {
      return None
    }
    if c == 0x2A {
      close_star = i
      break
    }
  }
  if close_star <= 2 ||
    close_star + 1 >= len ||
    first_line.code_unit_at(close_star + 1).to_int() != 0x2A {
    return None
  }
  let raw_head = slice_str(first_line, 2, close_star)
  let cp_len = count_code_points(raw_head)
  if cp_len < 1 || cp_len > 120 {
    return None
  }
  let mut pos = close_star + 2
  if pos == len {
    return Some((trim_js(raw_head), ""))
  }
  if !is_js_ws(first_line.code_unit_at(pos).to_int()) {
    return None
  }
  while pos < len && is_js_ws(first_line.code_unit_at(pos).to_int()) {
    pos = pos + 1
  }
  if pos >= len || first_line.code_unit_at(pos).to_int() != 0x2014 {
    return None
  }
  pos = pos + 1
  if pos >= len || !is_js_ws(first_line.code_unit_at(pos).to_int()) {
    return None
  }
  while pos < len && is_js_ws(first_line.code_unit_at(pos).to_int()) {
    pos = pos + 1
  }
  if pos >= len || has_line_terminator(first_line, pos) {
    return None
  }
  Some((trim_js(raw_head), trim_js(slice_str(first_line, pos, len))))
}

///|
fn is_upper_snake_code(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if c0 < 0x41 || c0 > 0x5A {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = (c >= 0x41 && c <= 0x5A) || (c >= 0x30 && c <= 0x39) || c == 0x5F
    if !ok {
      return false
    }
  }
  true
}

///|
fn parse_state_transition_tail(rest : String) -> (String?, String)? {
  let arrow = str_index_of_from(rest, " → ", 0)
  if arrow == -1 {
    if is_upper_snake_code(rest) {
      Some((None, rest))
    } else {
      None
    }
  } else {
    let prev = slice_str(rest, 0, arrow)
    let next = slice_str(rest, arrow + 3, rest.length())
    if is_upper_snake_code(prev) && is_upper_snake_code(next) {
      Some((Some(prev), next))
    } else {
      None
    }
  }
}

///|
fn parse_asc_product_id(detail : String) -> String? {
  let prefix = "Apple product id:"
  if !str_starts_with(detail, prefix) {
    return None
  }
  let len = detail.length()
  let mut pos = prefix.length()
  while pos < len && is_js_ws(detail.code_unit_at(pos).to_int()) {
    pos = pos + 1
  }
  let start = pos
  while pos < len {
    let c = detail.code_unit_at(pos).to_int()
    let ok = (c >= 0x41 && c <= 0x5A) ||
      (c >= 0x61 && c <= 0x7A) ||
      (c >= 0x30 && c <= 0x39) ||
      c == 0x2D
    if ok {
      pos = pos + 1
    } else {
      break
    }
  }
  if pos > start && pos < len && detail.code_unit_at(pos).to_int() == 0x2E {
    Some(slice_str(detail, start, pos))
  } else {
    None
  }
}

///|
#export_name("legacyConnectorEventCard")
pub fn legacy_connector_event_card(
  senderId : String?,
  providerName : String?,
  body : String,
) -> MbtEventCard? {
  let provider_id = match extract_sender_provider_id(senderId) {
    Some(pid) => pid
    None => return None
  }
  let lines = split_str(trim_js(replace_crlf(body)), "\n")
  let first_line = if lines.length() > 0 { trim_js(lines[0]) } else { "" }
  if first_line.length() == 0 || str_contains_char(first_line, 0x0D) {
    return None
  }
  if str_starts_with(first_line, "**") {
    let (provider_label, title) = match parse_legacy_event_head(first_line) {
      Some(pair) => pair
      None => return None
    }
    let mut index = 1
    let mut url : String? = None
    if index < lines.length() {
      match safe_https_url(Some(lines[index])) {
        Some(u) => {
          url = Some(u)
          index = index + 1
        }
        None => ()
      }
    }
    let tail_lines : Array[String] = []
    for i = index; i < lines.length(); i = i + 1 {
      tail_lines.push(lines[i])
    }
    let (details, excerpt) = split_legacy_details(tail_lines)
    if provider_id == "appstoreconnect" {
      let label_parts = split_str(provider_label, " · ")
      let app_tail_parts : Array[String] = []
      for i = 1; i < label_parts.length(); i = i + 1 {
        app_tail_parts.push(label_parts[i])
      }
      let app_raw = trim_js(join_strs(app_tail_parts, " · "))
      let app : String? = if app_raw.length() > 0 {
        Some(app_raw)
      } else {
        None
      }
      if str_starts_with(title, "Version state ") {
        let rest = slice_str(title, "Version state ".length(), title.length())
        match parse_state_transition_tail(rest) {
          Some((prev, next)) =>
            return Some(
              app_store_connect_event_card({
                kind: "version",
                app,
                previous: prev,
                next: Some(next),
                url,
                feedbackKind: None,
                feedbackId: None,
                build: None,
                device: None,
                os: None,
                comment: None,
                screenshotCount: None,
                productKind: None,
                productId: None,
              }),
            )
          None => ()
        }
      }
      if str_starts_with(title, "Build upload ") {
        let rest = slice_str(title, "Build upload ".length(), title.length())
        if is_upper_snake_code(rest) {
          return Some(
            app_store_connect_event_card({
              kind: "build",
              app,
              previous: None,
              next: Some(rest),
              url,
              feedbackKind: None,
              feedbackId: None,
              build: None,
              device: None,
              os: None,
              comment: None,
              screenshotCount: None,
              productKind: None,
              productId: None,
            }),
          )
        }
      }
      if str_starts_with(title, "TestFlight external build state ") {
        let rest = slice_str(
          title,
          "TestFlight external build state ".length(),
          title.length(),
        )
        match parse_state_transition_tail(rest) {
          Some((prev, next)) =>
            return Some(
              app_store_connect_event_card({
                kind: "beta",
                app,
                previous: prev,
                next: Some(next),
                url,
                feedbackKind: None,
                feedbackId: None,
                build: None,
                device: None,
                os: None,
                comment: None,
                screenshotCount: None,
                productKind: None,
                productId: None,
              }),
            )
          None => ()
        }
      }
      if title == "TestFlight crash feedback received" ||
        title == "TestFlight crash report" ||
        title == "TestFlight screenshot feedback received" ||
        title == "TestFlight screenshot report" {
        let fk = if str_starts_with(title, "TestFlight crash ") {
          "crash"
        } else {
          "screenshot"
        }
        return Some(
          app_store_connect_event_card({
            kind: "feedback",
            app,
            previous: None,
            next: None,
            url,
            feedbackKind: Some(fk),
            feedbackId: None,
            build: None,
            device: None,
            os: None,
            comment: excerpt,
            screenshotCount: None,
            productKind: None,
            productId: None,
          }),
        )
      }
      let commerce_kind : (String, String)? = if str_starts_with(
          title,
          "subscription review state ",
        ) {
        Some((
          "subscription",
          slice_str(
            title,
            "subscription review state ".length(),
            title.length(),
          ),
        ))
      } else if str_starts_with(title, "inAppPurchase review state ") {
        Some((
          "inAppPurchase",
          slice_str(
            title,
            "inAppPurchase review state ".length(),
            title.length(),
          ),
        ))
      } else {
        None
      }
      match commerce_kind {
        Some((pk, rest)) =>
          match parse_state_transition_tail(rest) {
            Some((Some(prev), next)) => {
              let mut product_id : String? = None
              for d in details {
                match parse_asc_product_id(d) {
                  Some(pid) => {
                    product_id = Some(pid)
                    break
                  }
                  None => ()
                }
              }
              return Some(
                app_store_connect_event_card({
                  kind: "commerce",
                  app,
                  previous: Some(prev),
                  next: Some(next),
                  url,
                  feedbackKind: None,
                  feedbackId: None,
                  build: None,
                  device: None,
                  os: None,
                  comment: None,
                  screenshotCount: None,
                  productKind: Some(pk),
                  productId: product_id,
                }),
              )
            }
            _ => ()
          }
        None => ()
      }
    }
    return Some(
      generic_connector_event_card(
        Some(provider_id),
        providerName,
        provider_label,
        None,
        title,
        url,
        FixedArray::from_array(details),
        excerpt,
      ),
    )
  }
  let rest_lines : Array[String] = []
  for i = 1; i < lines.length(); i = i + 1 {
    rest_lines.push(lines[i])
  }
  let linked = match
    parse_linked_event_line(provider_id, providerName, first_line, rest_lines) {
    Some(l) => l
    None => return None
  }
  let resolved_name = match providerName {
    Some(pn) => if pn.length() > 0 { pn } else { humanize_token(provider_id) }
    None => humanize_token(provider_id)
  }
  let provider_label = match linked.source {
    Some(src) =>
      if src.length() > 0 {
        resolved_name + " · " + src
      } else {
        resolved_name
      }
    None => resolved_name
  }
  Some(
    generic_connector_event_card(
      Some(provider_id),
      providerName,
      provider_label,
      None,
      linked.title,
      linked.url,
      FixedArray::from_array(linked.details),
      None,
    ),
  )
}
