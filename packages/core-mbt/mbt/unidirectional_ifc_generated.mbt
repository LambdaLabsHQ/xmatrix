// Generated from packages/core-mbt/ifc/unidirectional_doc.ifc via `node scripts/compile-ifc-dsl.mjs --write`. Do not edit by hand.
//
// Pure, total, IFC-checked Unidirectional Document Kernel.
// Every reducer is statically checked against `L3 > L2 > L1 > L0` (explicit + implicit `pc` flow)
// AND formally verified by Z3 (`moon prove --deny-warn`) for Goguen-Meseguer non-interference.

///|
pub(all) struct IfcDocState {
  authored_body_hash : Int64
  pending_op_count : Int
  active_ticket_id : Int64
  committed_body_hash : Int64
  committed_version : Int64
  settled_op_count : Int
  preview_body_hash : Int64
  warmup_version : Int64
  acked_hint_seq : Int64
  runtime_chip_tag : Int
  low_branch_flag : Bool
  ime_candidate_hash : Int64
}

///|
/// Indivisible write plan output (`write_plan_kind`: 0 = NoWrite, 1 = AtomicCommitPlan).
pub(all) struct IfcStepOutcome {
  next : IfcDocState
  write_plan_kind : Int
  plan_body_hash : Int64
  plan_version : Int64
  plan_settled_count : Int
}

///|
#export_name("ifc_dsl_apply_authored_op")
pub fn ifc_dsl_apply_authored_op(
  s : IfcDocState,
  op_body_hash : Int64,
  op_commit_now : Bool,
) -> IfcStepOutcome where {
  proof_require: s.authored_body_hash >= 0L && s.authored_body_hash < 9007199254740990L && s.pending_op_count >= 0 && s.pending_op_count < 1000000000 && s.active_ticket_id >= 0L && s.active_ticket_id < 9007199254740990L && s.committed_body_hash >= 0L && s.committed_body_hash < 9007199254740990L && s.committed_version >= 0L && s.committed_version < 9007199254740990L && s.settled_op_count >= 0 && s.settled_op_count < 1000000000 && s.preview_body_hash >= 0L && s.preview_body_hash < 9007199254740990L && s.warmup_version >= 0L && s.warmup_version < 9007199254740990L && s.acked_hint_seq >= 0L && s.acked_hint_seq < 9007199254740990L && s.runtime_chip_tag >= 0 && s.runtime_chip_tag < 1000000000 && s.ime_candidate_hash >= 0L && s.ime_candidate_hash < 9007199254740990L && op_body_hash >= 0L && op_body_hash < 9007199254740990L,
  proof_ensure: out => out.next.authored_body_hash == (op_body_hash) && out.next.pending_op_count == (if op_commit_now { s.pending_op_count } else { (s.pending_op_count + 1) }) && out.next.active_ticket_id == (s.active_ticket_id) && out.next.committed_body_hash == (if op_commit_now { op_body_hash } else { s.committed_body_hash }) && out.next.committed_version == (if op_commit_now { (s.committed_version + 1L) } else { s.committed_version }) && out.next.settled_op_count == (if op_commit_now { (s.settled_op_count + 1) } else { s.settled_op_count }),
  proof_ensure: out => out.write_plan_kind == (if op_commit_now { 1 } else { 0 }) && out.plan_body_hash == (if op_commit_now { op_body_hash } else { 0L }) && out.plan_version == (if op_commit_now { if op_commit_now { (s.committed_version + 1L) } else { s.committed_version } } else { 0L }) && out.plan_settled_count == (if op_commit_now { if op_commit_now { (s.settled_op_count + 1) } else { s.settled_op_count } } else { 0 }),
} {
  let next_pending : Int = if op_commit_now { s.pending_op_count } else { (s.pending_op_count + 1) }
  let next_version : Int64 = if op_commit_now { (s.committed_version + 1L) } else { s.committed_version }
  let next_committed_hash : Int64 = if op_commit_now { op_body_hash } else { s.committed_body_hash }
  let next_settled : Int = if op_commit_now { (s.settled_op_count + 1) } else { s.settled_op_count }
  let next : IfcDocState = {
    authored_body_hash: op_body_hash,
    pending_op_count: next_pending,
    active_ticket_id: s.active_ticket_id,
    committed_body_hash: next_committed_hash,
    committed_version: next_version,
    settled_op_count: next_settled,
    preview_body_hash: s.preview_body_hash,
    warmup_version: s.warmup_version,
    acked_hint_seq: s.acked_hint_seq,
    runtime_chip_tag: s.runtime_chip_tag,
    low_branch_flag: s.low_branch_flag,
    ime_candidate_hash: s.ime_candidate_hash,
  }
  {
    next,
    write_plan_kind: if op_commit_now { 1 } else { 0 },
    plan_body_hash: if op_commit_now { op_body_hash } else { 0L },
    plan_version: if op_commit_now { next_version } else { 0L },
    plan_settled_count: if op_commit_now { next_settled } else { 0 },
  }
}

///|
/// Auto-generated Z3 Goguen-Meseguer Non-Interference Lemma for 'apply_authored_op':
/// identical high inputs on any two high-equivalent states (with arbitrary differing low
/// state fields and low inputs) preserve high-equivalence and emit identical WritePlans.
#export_name("ifc_dsl_ni_apply_authored_op_holds")
pub fn ifc_dsl_ni_apply_authored_op_holds(
  s1 : IfcDocState,
  s2 : IfcDocState,
  op_body_hash : Int64,
  op_commit_now : Bool,
) -> Bool where {
  proof_require: s1.authored_body_hash == s2.authored_body_hash && s1.pending_op_count == s2.pending_op_count && s1.active_ticket_id == s2.active_ticket_id && s1.committed_body_hash == s2.committed_body_hash && s1.committed_version == s2.committed_version && s1.settled_op_count == s2.settled_op_count && s1.authored_body_hash >= 0L && s1.authored_body_hash < 9007199254740990L && s1.pending_op_count >= 0 && s1.pending_op_count < 1000000000 && s1.active_ticket_id >= 0L && s1.active_ticket_id < 9007199254740990L && s1.committed_body_hash >= 0L && s1.committed_body_hash < 9007199254740990L && s1.committed_version >= 0L && s1.committed_version < 9007199254740990L && s1.settled_op_count >= 0 && s1.settled_op_count < 1000000000 && s1.preview_body_hash >= 0L && s1.preview_body_hash < 9007199254740990L && s1.warmup_version >= 0L && s1.warmup_version < 9007199254740990L && s1.acked_hint_seq >= 0L && s1.acked_hint_seq < 9007199254740990L && s1.runtime_chip_tag >= 0 && s1.runtime_chip_tag < 1000000000 && s1.ime_candidate_hash >= 0L && s1.ime_candidate_hash < 9007199254740990L && s2.authored_body_hash >= 0L && s2.authored_body_hash < 9007199254740990L && s2.pending_op_count >= 0 && s2.pending_op_count < 1000000000 && s2.active_ticket_id >= 0L && s2.active_ticket_id < 9007199254740990L && s2.committed_body_hash >= 0L && s2.committed_body_hash < 9007199254740990L && s2.committed_version >= 0L && s2.committed_version < 9007199254740990L && s2.settled_op_count >= 0 && s2.settled_op_count < 1000000000 && s2.preview_body_hash >= 0L && s2.preview_body_hash < 9007199254740990L && s2.warmup_version >= 0L && s2.warmup_version < 9007199254740990L && s2.acked_hint_seq >= 0L && s2.acked_hint_seq < 9007199254740990L && s2.runtime_chip_tag >= 0 && s2.runtime_chip_tag < 1000000000 && s2.ime_candidate_hash >= 0L && s2.ime_candidate_hash < 9007199254740990L && op_body_hash >= 0L && op_body_hash < 9007199254740990L,
  proof_ensure: ok => ok == true,
} {
  let o1 = ifc_dsl_apply_authored_op(s1, op_body_hash, op_commit_now)
  let o2 = ifc_dsl_apply_authored_op(s2, op_body_hash, op_commit_now)
  o1.next.authored_body_hash == o2.next.authored_body_hash && o1.next.pending_op_count == o2.next.pending_op_count && o1.next.active_ticket_id == o2.next.active_ticket_id && o1.next.committed_body_hash == o2.next.committed_body_hash && o1.next.committed_version == o2.next.committed_version && o1.next.settled_op_count == o2.next.settled_op_count && o1.write_plan_kind == o2.write_plan_kind && o1.plan_body_hash == o2.plan_body_hash && o1.plan_version == o2.plan_version && o1.plan_settled_count == o2.plan_settled_count
}

///|
#export_name("ifc_dsl_apply_verified_checkpoint")
pub fn ifc_dsl_apply_verified_checkpoint(
  s : IfcDocState,
  checkpoint_body_hash : Int64,
  checkpoint_version : Int64,
  checkpoint_settled_count : Int,
) -> IfcStepOutcome where {
  proof_ensure: out => out.next.authored_body_hash == (s.authored_body_hash) && out.next.pending_op_count == (s.pending_op_count) && out.next.active_ticket_id == (s.active_ticket_id) && out.next.committed_body_hash == (if (checkpoint_version > s.committed_version) { checkpoint_body_hash } else { s.committed_body_hash }) && out.next.committed_version == (if (checkpoint_version > s.committed_version) { checkpoint_version } else { s.committed_version }) && out.next.settled_op_count == (if (checkpoint_version > s.committed_version) { checkpoint_settled_count } else { s.settled_op_count }),
  proof_ensure: out => out.write_plan_kind == (0) && out.plan_body_hash == (0L) && out.plan_version == (0L) && out.plan_settled_count == (0),
} {
  let advance : Bool = (checkpoint_version > s.committed_version)
  let next_committed_hash : Int64 = if advance { checkpoint_body_hash } else { s.committed_body_hash }
  let next_committed_version : Int64 = if advance { checkpoint_version } else { s.committed_version }
  let next_settled : Int = if advance { checkpoint_settled_count } else { s.settled_op_count }
  let next : IfcDocState = {
    authored_body_hash: s.authored_body_hash,
    pending_op_count: s.pending_op_count,
    active_ticket_id: s.active_ticket_id,
    committed_body_hash: next_committed_hash,
    committed_version: next_committed_version,
    settled_op_count: next_settled,
    preview_body_hash: s.preview_body_hash,
    warmup_version: s.warmup_version,
    acked_hint_seq: s.acked_hint_seq,
    runtime_chip_tag: s.runtime_chip_tag,
    low_branch_flag: s.low_branch_flag,
    ime_candidate_hash: s.ime_candidate_hash,
  }
  {
    next,
    write_plan_kind: 0,
    plan_body_hash: 0L,
    plan_version: 0L,
    plan_settled_count: 0,
  }
}

///|
/// Auto-generated Z3 Goguen-Meseguer Non-Interference Lemma for 'apply_verified_checkpoint':
/// identical high inputs on any two high-equivalent states (with arbitrary differing low
/// state fields and low inputs) preserve high-equivalence and emit identical WritePlans.
#export_name("ifc_dsl_ni_apply_verified_checkpoint_holds")
pub fn ifc_dsl_ni_apply_verified_checkpoint_holds(
  s1 : IfcDocState,
  s2 : IfcDocState,
  checkpoint_body_hash : Int64,
  checkpoint_version : Int64,
  checkpoint_settled_count : Int,
) -> Bool where {
  proof_require: s1.authored_body_hash == s2.authored_body_hash && s1.pending_op_count == s2.pending_op_count && s1.active_ticket_id == s2.active_ticket_id && s1.committed_body_hash == s2.committed_body_hash && s1.committed_version == s2.committed_version && s1.settled_op_count == s2.settled_op_count,
  proof_ensure: ok => ok == true,
} {
  let o1 = ifc_dsl_apply_verified_checkpoint(s1, checkpoint_body_hash, checkpoint_version, checkpoint_settled_count)
  let o2 = ifc_dsl_apply_verified_checkpoint(s2, checkpoint_body_hash, checkpoint_version, checkpoint_settled_count)
  o1.next.authored_body_hash == o2.next.authored_body_hash && o1.next.pending_op_count == o2.next.pending_op_count && o1.next.active_ticket_id == o2.next.active_ticket_id && o1.next.committed_body_hash == o2.next.committed_body_hash && o1.next.committed_version == o2.next.committed_version && o1.next.settled_op_count == o2.next.settled_op_count && o1.write_plan_kind == o2.write_plan_kind && o1.plan_body_hash == o2.plan_body_hash && o1.plan_version == o2.plan_version && o1.plan_settled_count == o2.plan_settled_count
}

///|
#export_name("ifc_dsl_ingest_history_warmup")
pub fn ifc_dsl_ingest_history_warmup(
  s : IfcDocState,
  page_body_hash : Int64,
  page_version : Int64,
) -> IfcStepOutcome where {
  proof_ensure: out => out.write_plan_kind == 0 && out.plan_body_hash == 0L && out.plan_version == 0L && out.plan_settled_count == 0 && out.next.authored_body_hash == s.authored_body_hash && out.next.pending_op_count == s.pending_op_count && out.next.active_ticket_id == s.active_ticket_id && out.next.committed_body_hash == s.committed_body_hash && out.next.committed_version == s.committed_version && out.next.settled_op_count == s.settled_op_count,
} {
  let take_page : Bool = (page_version > s.warmup_version)
  let next_preview : Int64 = if take_page { page_body_hash } else { s.preview_body_hash }
  let next_warmup_ver : Int64 = if take_page { page_version } else { s.warmup_version }
  let next : IfcDocState = {
    authored_body_hash: s.authored_body_hash,
    pending_op_count: s.pending_op_count,
    active_ticket_id: s.active_ticket_id,
    committed_body_hash: s.committed_body_hash,
    committed_version: s.committed_version,
    settled_op_count: s.settled_op_count,
    preview_body_hash: next_preview,
    warmup_version: next_warmup_ver,
    acked_hint_seq: s.acked_hint_seq,
    runtime_chip_tag: s.runtime_chip_tag,
    low_branch_flag: s.low_branch_flag,
    ime_candidate_hash: s.ime_candidate_hash,
  }
  {
    next,
    write_plan_kind: 0,
    plan_body_hash: 0L,
    plan_version: 0L,
    plan_settled_count: 0,
  }
}

///|
/// Auto-generated Z3 Goguen-Meseguer Non-Interference Lemma for 'ingest_history_warmup':
/// identical high inputs on any two high-equivalent states (with arbitrary differing low
/// state fields and low inputs) preserve high-equivalence and emit identical WritePlans.
#export_name("ifc_dsl_ni_ingest_history_warmup_holds")
pub fn ifc_dsl_ni_ingest_history_warmup_holds(
  s1 : IfcDocState,
  s2 : IfcDocState,
  page_body_hash_a : Int64,
  page_version_a : Int64,
  page_body_hash_b : Int64,
  page_version_b : Int64,
) -> Bool where {
  proof_require: s1.authored_body_hash == s2.authored_body_hash && s1.pending_op_count == s2.pending_op_count && s1.active_ticket_id == s2.active_ticket_id && s1.committed_body_hash == s2.committed_body_hash && s1.committed_version == s2.committed_version && s1.settled_op_count == s2.settled_op_count,
  proof_ensure: ok => ok == true,
} {
  let o1 = ifc_dsl_ingest_history_warmup(s1, page_body_hash_a, page_version_a)
  let o2 = ifc_dsl_ingest_history_warmup(s2, page_body_hash_b, page_version_b)
  o1.next.authored_body_hash == o2.next.authored_body_hash && o1.next.pending_op_count == o2.next.pending_op_count && o1.next.active_ticket_id == o2.next.active_ticket_id && o1.next.committed_body_hash == o2.next.committed_body_hash && o1.next.committed_version == o2.next.committed_version && o1.next.settled_op_count == o2.next.settled_op_count && o1.write_plan_kind == o2.write_plan_kind && o1.plan_body_hash == o2.plan_body_hash && o1.plan_version == o2.plan_version && o1.plan_settled_count == o2.plan_settled_count
}

///|
#export_name("ifc_dsl_ingest_persistence_ack")
pub fn ifc_dsl_ingest_persistence_ack(
  s : IfcDocState,
  ack_seq : Int64,
) -> IfcStepOutcome where {
  proof_ensure: out => out.write_plan_kind == 0 && out.plan_body_hash == 0L && out.plan_version == 0L && out.plan_settled_count == 0 && out.next.authored_body_hash == s.authored_body_hash && out.next.pending_op_count == s.pending_op_count && out.next.active_ticket_id == s.active_ticket_id && out.next.committed_body_hash == s.committed_body_hash && out.next.committed_version == s.committed_version && out.next.settled_op_count == s.settled_op_count,
} {
  let next_ack : Int64 = if (ack_seq > s.acked_hint_seq) { ack_seq } else { s.acked_hint_seq }
  let next : IfcDocState = {
    authored_body_hash: s.authored_body_hash,
    pending_op_count: s.pending_op_count,
    active_ticket_id: s.active_ticket_id,
    committed_body_hash: s.committed_body_hash,
    committed_version: s.committed_version,
    settled_op_count: s.settled_op_count,
    preview_body_hash: s.preview_body_hash,
    warmup_version: s.warmup_version,
    acked_hint_seq: next_ack,
    runtime_chip_tag: s.runtime_chip_tag,
    low_branch_flag: s.low_branch_flag,
    ime_candidate_hash: s.ime_candidate_hash,
  }
  {
    next,
    write_plan_kind: 0,
    plan_body_hash: 0L,
    plan_version: 0L,
    plan_settled_count: 0,
  }
}

///|
/// Auto-generated Z3 Goguen-Meseguer Non-Interference Lemma for 'ingest_persistence_ack':
/// identical high inputs on any two high-equivalent states (with arbitrary differing low
/// state fields and low inputs) preserve high-equivalence and emit identical WritePlans.
#export_name("ifc_dsl_ni_ingest_persistence_ack_holds")
pub fn ifc_dsl_ni_ingest_persistence_ack_holds(
  s1 : IfcDocState,
  s2 : IfcDocState,
  ack_seq_a : Int64,
  ack_seq_b : Int64,
) -> Bool where {
  proof_require: s1.authored_body_hash == s2.authored_body_hash && s1.pending_op_count == s2.pending_op_count && s1.active_ticket_id == s2.active_ticket_id && s1.committed_body_hash == s2.committed_body_hash && s1.committed_version == s2.committed_version && s1.settled_op_count == s2.settled_op_count,
  proof_ensure: ok => ok == true,
} {
  let o1 = ifc_dsl_ingest_persistence_ack(s1, ack_seq_a)
  let o2 = ifc_dsl_ingest_persistence_ack(s2, ack_seq_b)
  o1.next.authored_body_hash == o2.next.authored_body_hash && o1.next.pending_op_count == o2.next.pending_op_count && o1.next.active_ticket_id == o2.next.active_ticket_id && o1.next.committed_body_hash == o2.next.committed_body_hash && o1.next.committed_version == o2.next.committed_version && o1.next.settled_op_count == o2.next.settled_op_count && o1.write_plan_kind == o2.write_plan_kind && o1.plan_body_hash == o2.plan_body_hash && o1.plan_version == o2.plan_version && o1.plan_settled_count == o2.plan_settled_count
}

///|
#export_name("ifc_dsl_ingest_runtime_projection")
pub fn ifc_dsl_ingest_runtime_projection(
  s : IfcDocState,
  chip_tag : Int,
  branch_flag : Bool,
  candidate_hash : Int64,
) -> IfcStepOutcome where {
  proof_ensure: out => out.write_plan_kind == 0 && out.plan_body_hash == 0L && out.plan_version == 0L && out.plan_settled_count == 0 && out.next.authored_body_hash == s.authored_body_hash && out.next.pending_op_count == s.pending_op_count && out.next.active_ticket_id == s.active_ticket_id && out.next.committed_body_hash == s.committed_body_hash && out.next.committed_version == s.committed_version && out.next.settled_op_count == s.settled_op_count,
} {
  let next : IfcDocState = {
    authored_body_hash: s.authored_body_hash,
    pending_op_count: s.pending_op_count,
    active_ticket_id: s.active_ticket_id,
    committed_body_hash: s.committed_body_hash,
    committed_version: s.committed_version,
    settled_op_count: s.settled_op_count,
    preview_body_hash: s.preview_body_hash,
    warmup_version: s.warmup_version,
    acked_hint_seq: s.acked_hint_seq,
    runtime_chip_tag: chip_tag,
    low_branch_flag: branch_flag,
    ime_candidate_hash: candidate_hash,
  }
  {
    next,
    write_plan_kind: 0,
    plan_body_hash: 0L,
    plan_version: 0L,
    plan_settled_count: 0,
  }
}

///|
/// Auto-generated Z3 Goguen-Meseguer Non-Interference Lemma for 'ingest_runtime_projection':
/// identical high inputs on any two high-equivalent states (with arbitrary differing low
/// state fields and low inputs) preserve high-equivalence and emit identical WritePlans.
#export_name("ifc_dsl_ni_ingest_runtime_projection_holds")
pub fn ifc_dsl_ni_ingest_runtime_projection_holds(
  s1 : IfcDocState,
  s2 : IfcDocState,
  chip_tag_a : Int,
  branch_flag_a : Bool,
  candidate_hash_a : Int64,
  chip_tag_b : Int,
  branch_flag_b : Bool,
  candidate_hash_b : Int64,
) -> Bool where {
  proof_require: s1.authored_body_hash == s2.authored_body_hash && s1.pending_op_count == s2.pending_op_count && s1.active_ticket_id == s2.active_ticket_id && s1.committed_body_hash == s2.committed_body_hash && s1.committed_version == s2.committed_version && s1.settled_op_count == s2.settled_op_count,
  proof_ensure: ok => ok == true,
} {
  let o1 = ifc_dsl_ingest_runtime_projection(s1, chip_tag_a, branch_flag_a, candidate_hash_a)
  let o2 = ifc_dsl_ingest_runtime_projection(s2, chip_tag_b, branch_flag_b, candidate_hash_b)
  o1.next.authored_body_hash == o2.next.authored_body_hash && o1.next.pending_op_count == o2.next.pending_op_count && o1.next.active_ticket_id == o2.next.active_ticket_id && o1.next.committed_body_hash == o2.next.committed_body_hash && o1.next.committed_version == o2.next.committed_version && o1.next.settled_op_count == o2.next.settled_op_count && o1.write_plan_kind == o2.write_plan_kind && o1.plan_body_hash == o2.plan_body_hash && o1.plan_version == o2.plan_version && o1.plan_settled_count == o2.plan_settled_count
}
