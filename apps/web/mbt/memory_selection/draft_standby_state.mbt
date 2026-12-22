///| Draft standby collaborator boundary parsing, finite state machine resolution,
/// registration catalog aggregation, optimistic switching, and batch TTL downgrade.

///|
pub(all) struct MbtStandbyCollaboratorKey {
  ownerUserId : String
  machineId : String
  harness : String
}

///|
pub(all) struct MbtStandbyCollaborator {
  ownerUserId : String
  machineId : String
  harness : String
  agentName : String
  standbyState : String
  warmCapable : Bool
  spaceId : String?
  machineName : String?
  model : String?
  effort : String?
}

///|
pub(all) struct MbtStandbyRegistrationFact {
  state : String
  machineOnline : Bool
  hasAutoAssignFalse : Bool
}

///|
pub(all) struct MbtSpaceAgentCatalogSnapshot {
  kind : String
  registeredCount : Int
  enabledCount : Int
  onlineEnabledCount : Int
  manualOnlyOnlineCount : Int
}

///|
pub(all) struct MbtParsedStandbyResponse {
  ok : Bool
  kind : String
  collaborator : MbtStandbyCollaborator?
  candidates : FixedArray[MbtStandbyCollaborator]
}

///|
pub(all) struct MbtStandbyQuerySnapshot {
  kind : String
  collaborator : MbtStandbyCollaborator?
  candidates : FixedArray[MbtStandbyCollaborator]
}

///|
pub(all) struct MbtStandbyCollaboratorHint {
  ownerUserId : String
  machineId : String
  harness : String
  agentName : String
  model : String?
  effort : String?
}

///|
pub(all) struct MbtDraftStandbyPanelState {
  kind : String
  collaborator : MbtStandbyCollaborator?
  candidates : FixedArray[MbtStandbyCollaborator]
  canSwitch : Bool
  manualOnlyOnlineCount : Int
  offlineCount : Int
  registeredCount : Int
  enabledCount : Int
}

///|
pub(all) struct MbtCommittedStandbySnapshot {
  collaborator : MbtStandbyCollaborator?
  candidates : FixedArray[MbtStandbyCollaborator]
  preferredKey : MbtStandbyCollaboratorKey?
  hasReadyObservedAt : Bool
  readyObservedAt : Double
}

///|
pub(all) struct MbtDowngradedStandbySnapshot {
  collaborator : MbtStandbyCollaborator?
  candidates : FixedArray[MbtStandbyCollaborator]
}

///|
pub(all) struct MbtOptimisticSwitchResult {
  nextKey : MbtStandbyCollaboratorKey
  collaborator : MbtStandbyCollaborator
  candidates : FixedArray[MbtStandbyCollaborator]
}

///|
pub(all) struct MbtDecodedStandbyCommit {
  ok : Bool
  committed : MbtCommittedStandbySnapshot
}

///|
pub(all) struct MbtScopedStandbyView {
  scopeKey : String
  collaborator : MbtStandbyCollaborator?
  candidates : FixedArray[MbtStandbyCollaborator]
  loading : Bool
  switching : Bool
  error : Bool
  switchError : Bool
  loaded : Bool
}

///|
fn dss_key_equals(
  a_owner : String,
  a_machine : String,
  a_harness : String,
  b_owner : String,
  b_machine : String,
  b_harness : String,
) -> Bool {
  a_owner == b_owner && a_machine == b_machine && a_harness == b_harness
}

///|
fn dss_collab_key_equals(
  a : MbtStandbyCollaborator,
  b : MbtStandbyCollaborator,
) -> Bool {
  dss_key_equals(
    a.ownerUserId,
    a.machineId,
    a.harness,
    b.ownerUserId,
    b.machineId,
    b.harness,
  )
}

///|
fn dss_is_valid_standby_state(s : String) -> Bool {
  s == "ready" || s == "warming" || s == "online"
}

///|
fn dss_parse_optional_string(
  obj : Map[String, Json],
  key : String,
) -> (Bool, String?) {
  match obj.get(key) {
    None => (true, None)
    Some(Json::String(s)) => (true, Some(s))
    _ => (false, None)
  }
}

///|
fn dss_parse_collaborator_json(j : Json) -> MbtStandbyCollaborator? {
  let obj = match j {
    Json::Object(m) => m
    _ => return None
  }
  let owner = match json_get_string(obj, "ownerUserId") {
    Some(s) if trim_ws(s).length() > 0 => s
    _ => return None
  }
  let machine = match json_get_string(obj, "machineId") {
    Some(s) if trim_ws(s).length() > 0 => s
    _ => return None
  }
  let harness = match json_get_string(obj, "harness") {
    Some(s) if trim_ws(s).length() > 0 => s
    _ => return None
  }
  let agent_name = match json_get_string(obj, "agentName") {
    Some(s) if trim_ws(s).length() > 0 => s
    _ => return None
  }
  let standby_state = match json_get_string(obj, "standbyState") {
    Some(s) if dss_is_valid_standby_state(s) => s
    _ => return None
  }
  let warm_capable = match json_get_bool(obj, "warmCapable") {
    Some(b) => b
    None => return None
  }
  let (ok_space, space_id) = dss_parse_optional_string(obj, "spaceId")
  if !ok_space {
    return None
  }
  let (ok_mname, machine_name) = dss_parse_optional_string(obj, "machineName")
  if !ok_mname {
    return None
  }
  let (ok_model, model) = dss_parse_optional_string(obj, "model")
  if !ok_model {
    return None
  }
  let (ok_effort, effort) = dss_parse_optional_string(obj, "effort")
  if !ok_effort {
    return None
  }
  Some({
    ownerUserId: owner,
    machineId: machine,
    harness,
    agentName: agent_name,
    standbyState: standby_state,
    warmCapable: warm_capable,
    spaceId: space_id,
    machineName: machine_name,
    model,
    effort,
  })
}

///|
fn dss_normalize_active_candidates(
  collaborator : MbtStandbyCollaborator,
  candidates : FixedArray[MbtStandbyCollaborator],
) -> FixedArray[MbtStandbyCollaborator] {
  for i = 0; i < candidates.length(); i = i + 1 {
    if dss_collab_key_equals(candidates[i], collaborator) {
      return candidates
    }
  }
  FixedArray::makei(candidates.length() + 1, fn(i) {
    if i == 0 {
      collaborator
    } else {
      candidates[i - 1]
    }
  })
}

///|
#export_name("dssCollaboratorKeyOf")
pub fn dss_collaborator_key_of(
  collaborator : MbtStandbyCollaborator,
) -> MbtStandbyCollaboratorKey {
  {
    ownerUserId: collaborator.ownerUserId,
    machineId: collaborator.machineId,
    harness: collaborator.harness,
  }
}

///|
#export_name("dssParseResponseJson")
pub fn dss_parse_response_json(raw_json : String) -> MbtParsedStandbyResponse {
  let fail : MbtParsedStandbyResponse = {
    ok: false,
    kind: "",
    collaborator: None,
    candidates: [],
  }
  let record = match parse_json_safe(raw_json) {
    Some(Json::Object(m)) => m
    _ => return fail
  }
  let collab_json = match record.get("collaborator") {
    Some(v) => v
    None => return fail
  }
  let cand_arr = match json_get_array(record, "candidates") {
    Some(arr) => arr
    None => return fail
  }
  let parsed_cands : Array[MbtStandbyCollaborator] = []
  for i = 0; i < cand_arr.length(); i = i + 1 {
    match dss_parse_collaborator_json(cand_arr[i]) {
      Some(c) => parsed_cands.push(c)
      None => return fail
    }
  }
  match collab_json {
    Json::Null =>
      if parsed_cands.length() == 0 {
        { ok: true, kind: "empty", collaborator: None, candidates: [] }
      } else {
        fail
      }
    _ =>
      match dss_parse_collaborator_json(collab_json) {
        Some(collab) => {
          let normalized = dss_normalize_active_candidates(
            collab,
            FixedArray::from_array(parsed_cands),
          )
          {
            ok: true,
            kind: "active",
            collaborator: Some(collab),
            candidates: normalized,
          }
        }
        None => fail
      }
  }
}

///|
#export_name("dssSummarizeRegistrations")
pub fn dss_summarize_registrations(
  is_success : Bool,
  is_error : Bool,
  registrations : FixedArray[MbtStandbyRegistrationFact],
) -> MbtSpaceAgentCatalogSnapshot {
  if is_error {
    return {
      kind: "error",
      registeredCount: 0,
      enabledCount: 0,
      onlineEnabledCount: 0,
      manualOnlyOnlineCount: 0,
    }
  }
  if !is_success {
    return {
      kind: "loading",
      registeredCount: 0,
      enabledCount: 0,
      onlineEnabledCount: 0,
      manualOnlyOnlineCount: 0,
    }
  }
  let mut registered = 0
  let mut enabled = 0
  let mut online_enabled = 0
  let mut manual_only = 0
  for i = 0; i < registrations.length(); i = i + 1 {
    let r = registrations[i]
    let is_attached = r.state == "enabled" || r.state == "disabled"
    let is_enabled = r.state == "enabled"
    let is_online = is_enabled && r.machineOnline
    let is_manual = is_online && r.hasAutoAssignFalse
    if is_attached {
      registered = registered + 1
    }
    if is_enabled {
      enabled = enabled + 1
    }
    if is_online {
      online_enabled = online_enabled + 1
    }
    if is_manual {
      manual_only = manual_only + 1
    }
  }
  {
    kind: "loaded",
    registeredCount: registered,
    enabledCount: enabled,
    onlineEnabledCount: online_enabled,
    manualOnlyOnlineCount: manual_only,
  }
}

///|
#export_name("dssBuildStandbyQuerySnapshot")
pub fn dss_build_standby_query_snapshot(
  collaborator : MbtStandbyCollaborator?,
  candidates : FixedArray[MbtStandbyCollaborator],
  loading : Bool,
  error : Bool,
  loaded : Bool,
) -> MbtStandbyQuerySnapshot {
  match collaborator {
    Some(c) =>
      {
        kind: "loaded_active",
        collaborator: Some(c),
        candidates: dss_normalize_active_candidates(c, candidates),
      }
    None =>
      if loading {
        { kind: "loading", collaborator: None, candidates: [] }
      } else if error {
        { kind: "error", collaborator: None, candidates: [] }
      } else if !loaded {
        { kind: "idle", collaborator: None, candidates: [] }
      } else if candidates.length() > 0 {
        { kind: "error", collaborator: None, candidates: [] }
      } else {
        { kind: "loaded_empty", collaborator: None, candidates: [] }
      }
  }
}

///|
#export_name("dssProjectCollaboratorHint")
pub fn dss_project_collaborator_hint(
  collaborator : MbtStandbyCollaborator?,
) -> MbtStandbyCollaboratorHint? {
  match collaborator {
    None => None
    Some(c) => {
      let model = match c.model {
        Some(m) if m.length() > 0 => Some(m)
        _ => None
      }
      let effort = match c.effort {
        Some(e) if e.length() > 0 => Some(e)
        _ => None
      }
      Some({
        ownerUserId: c.ownerUserId,
        machineId: c.machineId,
        harness: c.harness,
        agentName: c.agentName,
        model,
        effort,
      })
    }
  }
}

///|
fn dss_simple_panel_state(kind : String) -> MbtDraftStandbyPanelState {
  {
    kind,
    collaborator: None,
    candidates: [],
    canSwitch: false,
    manualOnlyOnlineCount: 0,
    offlineCount: 0,
    registeredCount: 0,
    enabledCount: 0,
  }
}

///|
#export_name("dssResolvePanelState")
pub fn dss_resolve_panel_state(
  standby : MbtStandbyQuerySnapshot,
  catalog : MbtSpaceAgentCatalogSnapshot,
  allow_switch : Bool,
) -> MbtDraftStandbyPanelState {
  match standby.kind {
    "idle" => dss_simple_panel_state("hidden")
    "loading" => dss_simple_panel_state("loading")
    "error" => dss_simple_panel_state("error")
    "loaded_active" =>
      {
        kind: "active",
        collaborator: standby.collaborator,
        candidates: standby.candidates,
        canSwitch: allow_switch && standby.candidates.length() > 1,
        manualOnlyOnlineCount: 0,
        offlineCount: 0,
        registeredCount: 0,
        enabledCount: 0,
      }
    _ =>
      match catalog.kind {
        "loading" => dss_simple_panel_state("loading")
        "error" => dss_simple_panel_state("error")
        _ =>
          if catalog.registeredCount == 0 {
            dss_simple_panel_state("unconnected")
          } else if catalog.enabledCount > 0 &&
            catalog.manualOnlyOnlineCount > 0 &&
            catalog.manualOnlyOnlineCount == catalog.onlineEnabledCount {
            let offline = catalog.registeredCount - catalog.onlineEnabledCount
            {
              kind: "manual_mention_only",
              collaborator: None,
              candidates: [],
              canSwitch: false,
              manualOnlyOnlineCount: catalog.manualOnlyOnlineCount,
              offlineCount: if offline > 0 { offline } else { 0 },
              registeredCount: 0,
              enabledCount: 0,
            }
          } else {
            {
              kind: "registered_unavailable",
              collaborator: None,
              candidates: [],
              canSwitch: false,
              manualOnlyOnlineCount: 0,
              offlineCount: 0,
              registeredCount: catalog.registeredCount,
              enabledCount: catalog.enabledCount,
            }
          }
      }
  }
}

///|
#export_name("dssSnapshotHasReadySlot")
pub fn dss_snapshot_has_ready_slot(
  collaborator : MbtStandbyCollaborator?,
  candidates : FixedArray[MbtStandbyCollaborator],
) -> Bool {
  match collaborator {
    Some(c) if c.standbyState == "ready" => return true
    _ => ()
  }
  for i = 0; i < candidates.length(); i = i + 1 {
    if candidates[i].standbyState == "ready" {
      return true
    }
  }
  false
}

///|
#export_name("dssIsReadyExpired")
pub fn dss_is_ready_expired(
  has_ready_observed_at : Bool,
  ready_observed_at : Double,
  now_ms : Double,
  ttl_ms : Double,
) -> Bool {
  has_ready_observed_at && now_ms - ready_observed_at >= ttl_ms
}

///|
fn dss_with_state(
  c : MbtStandbyCollaborator,
  next_state : String,
) -> MbtStandbyCollaborator {
  {
    ownerUserId: c.ownerUserId,
    machineId: c.machineId,
    harness: c.harness,
    agentName: c.agentName,
    standbyState: next_state,
    warmCapable: c.warmCapable,
    spaceId: c.spaceId,
    machineName: c.machineName,
    model: c.model,
    effort: c.effort,
  }
}

///|
#export_name("dssDowngradeExpiredReady")
pub fn dss_downgrade_expired_ready(
  collaborator : MbtStandbyCollaborator?,
  candidates : FixedArray[MbtStandbyCollaborator],
) -> MbtDowngradedStandbySnapshot {
  let next_collab = match collaborator {
    Some(c) if c.standbyState == "ready" => Some(dss_with_state(c, "online"))
    other => other
  }
  let next_cands = FixedArray::makei(candidates.length(), fn(i) {
    let entry = candidates[i]
    if entry.standbyState == "ready" {
      dss_with_state(entry, "online")
    } else {
      entry
    }
  })
  { collaborator: next_collab, candidates: next_cands }
}

///|
#export_name("dssResolveCommittedRollback")
pub fn dss_resolve_committed_rollback(
  committed : MbtCommittedStandbySnapshot,
  now_ms : Double,
  ttl_ms : Double,
) -> MbtCommittedStandbySnapshot {
  if !dss_is_ready_expired(
      committed.hasReadyObservedAt,
      committed.readyObservedAt,
      now_ms,
      ttl_ms,
    ) {
    return committed
  }
  let downgraded = dss_downgrade_expired_ready(
    committed.collaborator,
    committed.candidates,
  )
  {
    collaborator: downgraded.collaborator,
    candidates: downgraded.candidates,
    preferredKey: committed.preferredKey,
    hasReadyObservedAt: false,
    readyObservedAt: 0.0,
  }
}

///|
#export_name("dssApplyOptimisticSwitch")
pub fn dss_apply_optimistic_switch(
  candidate : MbtStandbyCollaborator,
  candidates : FixedArray[MbtStandbyCollaborator],
) -> MbtOptimisticSwitchResult {
  let next_key = dss_collaborator_key_of(candidate)
  let optimistic_state = if candidate.standbyState == "ready" {
    "ready"
  } else if candidate.warmCapable {
    "warming"
  } else {
    "online"
  }
  let collaborator = dss_with_state(candidate, optimistic_state)
  let next_cands = FixedArray::makei(candidates.length(), fn(i) {
    let entry = candidates[i]
    if dss_key_equals(
        entry.ownerUserId,
        entry.machineId,
        entry.harness,
        next_key.ownerUserId,
        next_key.machineId,
        next_key.harness,
      ) {
      collaborator
    } else {
      entry
    }
  })
  { nextKey: next_key, collaborator, candidates: next_cands }
}

///|
#export_name("dssDecodeStandbyCommitJson")
pub fn dss_decode_standby_commit_json(
  raw_json : String,
  requested_preferred : MbtStandbyCollaboratorKey?,
  now_ms : Double,
) -> MbtDecodedStandbyCommit {
  let empty_committed : MbtCommittedStandbySnapshot = {
    collaborator: None,
    candidates: [],
    preferredKey: None,
    hasReadyObservedAt: false,
    readyObservedAt: 0.0,
  }
  let parsed = dss_parse_response_json(raw_json)
  if !parsed.ok {
    return { ok: false, committed: empty_committed }
  }
  let collaborator = if parsed.kind == "active" {
    parsed.collaborator
  } else {
    None
  }
  let candidates : FixedArray[MbtStandbyCollaborator] = if parsed.kind ==
    "active" {
    parsed.candidates
  } else {
    []
  }
  let preferred_key = match (requested_preferred, collaborator) {
    (Some(_), Some(c)) => Some(dss_collaborator_key_of(c))
    (req, _) => req
  }
  let has_ready = dss_snapshot_has_ready_slot(collaborator, candidates)
  {
    ok: true,
    committed: {
      collaborator,
      candidates,
      preferredKey: preferred_key,
      hasReadyObservedAt: has_ready,
      readyObservedAt: if has_ready { now_ms } else { 0.0 },
    },
  }
}

///|
#export_name("dssCreateEmptyScopedView")
pub fn dss_create_empty_scoped_view(
  scope_key : String,
  loading : Bool,
) -> MbtScopedStandbyView {
  {
    scopeKey: scope_key,
    collaborator: None,
    candidates: [],
    loading,
    switching: false,
    error: false,
    switchError: false,
    loaded: false,
  }
}

///|
#export_name("dssProjectScopedView")
pub fn dss_project_scoped_view(
  view : MbtScopedStandbyView,
  scope_key : String,
  will_fetch : Bool,
) -> MbtScopedStandbyView {
  if view.scopeKey == scope_key {
    view
  } else {
    dss_create_empty_scoped_view(scope_key, will_fetch)
  }
}
