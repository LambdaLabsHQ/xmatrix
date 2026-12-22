///| Remaining pure helpers for `page-overview-model.ts` complementing `#mbt/ui_models`.

///|
pub(all) struct MbtVisibleCount {
  visibleCount : Int
  hiddenCount : Int
}

///|
pub(all) struct MbtPhoneSummaryPlan {
  source : String
  topCallIndex : Int
  updating : Bool
}

///|
pub(all) struct MbtNormalizedSystemMachine {
  online : Bool
  stalled : Bool
  working : Int
  includeLoadAlert : Bool
}

///|
#export_name("pomFindSuggestedActionsIndex")
pub fn pom_find_suggested_actions_index(
  is_written : FixedArray[Bool],
  call_counts : FixedArray[Int],
) -> Int {
  let n = if is_written.length() < call_counts.length() {
    is_written.length()
  } else {
    call_counts.length()
  }
  for i = 0; i < n; i = i + 1 {
    if is_written[i] && call_counts[i] > 0 {
      return i
    }
  }
  -1
}

///|
#export_name("pomVisibleHarnessesCount")
pub fn pom_visible_harnesses_count(total : Int, limit : Int) -> MbtVisibleCount {
  let clamped_limit = if limit < 0 { 0 } else { limit }
  if total <= clamped_limit {
    { visibleCount: total, hiddenCount: 0 }
  } else {
    { visibleCount: clamped_limit, hiddenCount: total - clamped_limit }
  }
}

///|
#export_name("pomFindResultAgentIndex")
pub fn pom_find_result_agent_index(author_kinds : FixedArray[String]) -> Int {
  for i = 0; i < author_kinds.length(); i = i + 1 {
    if author_kinds[i] == "agent" {
      return i
    }
  }
  -1
}

///|
#export_name("pomPlanPhoneSummary")
pub fn pom_plan_phone_summary(
  has_live_digest : Bool,
  has_briefing : Bool,
  call_urgencies : FixedArray[String],
  behind : String,
) -> MbtPhoneSummaryPlan {
  if has_live_digest {
    return { source: "live", topCallIndex: -1, updating: false }
  }
  if !has_briefing {
    return { source: "none", topCallIndex: -1, updating: false }
  }
  let mut top_idx = if call_urgencies.length() > 0 { 0 } else { -1 }
  for i = 0; i < call_urgencies.length(); i = i + 1 {
    if call_urgencies[i] == "now" {
      top_idx = i
      break
    }
  }
  { source: "briefing", topCallIndex: top_idx, updating: behind == "writing" }
}

///|
#export_name("pomNormalizeSystemMachine")
pub fn pom_normalize_system_machine(
  is_online : Bool,
  is_stalled : Bool,
  has_working_on : Bool,
  working_on : Int,
  active_runs : Int,
  has_load_alert : Bool,
) -> MbtNormalizedSystemMachine {
  if !is_online {
    return { online: false, stalled: false, working: 0, includeLoadAlert: false }
  }
  let raw_working = if has_working_on { working_on } else { active_runs }
  {
    online: true,
    stalled: is_stalled,
    working: if raw_working > 0 { raw_working } else { 0 },
    includeLoadAlert: has_load_alert,
  }
}
