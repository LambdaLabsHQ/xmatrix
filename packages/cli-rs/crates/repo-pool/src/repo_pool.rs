//! Repo-key warm worktree pool (S1 + L1).
//!
//! Explicit remote-repo runs use this API for exact lease, retain, reborn,
//! rehydrate, handoff, checkout, and typed-abandon transitions.

mod baseline;
mod checkout;
mod handoff;
mod lease;
mod reclaim;
mod rehydrate;
mod store;
mod types;
mod worktree;

pub use baseline::{
    BaseRelationship, ConfirmedRemoteBase, RepositoryBaseline, acknowledge_baseline_warning_at,
    observe_lease_baseline_at,
};
pub use checkout::{
    CheckoutOutcome, CheckoutResult, bindings_where_at, checkout_for_session_at,
    prune_rehydrate_records_where_at,
};
pub use handoff::{
    RetainedHandoffSource, RetainedSessionHandoffSource, handoff_candidate_pools_for_session_at,
    retained_handoff_source_at, retained_handoff_source_for_session_in_pool_at,
};
pub use lease::{
    claim_starting_lease_at, completed_return_receipt_matches_at, ensure_warm_spare_at,
    exact_bound_slot_for_request_at, lease_available_or_create_at, mark_retained_at,
    rebind_retained_lease_at, resume_handoff_lease_at, retain_exited_at,
    retained_binding_for_session_at, retained_binding_for_unissued_reborn_at,
    return_abandoned_authority_at, return_abandoned_slot_at,
    return_retained_authority_without_base_at, transfer_retained_lease_at,
};
pub use reclaim::PoolLiveness;
pub(crate) use reclaim::{
    default_idle_keep, log_pool_reclaim_outcome, pool_base_repos_at, reclaim_pool_slots,
    slot_idle_for,
};
pub use rehydrate::{
    RehydrateRecord, record_lost_retained_checkout_at, rehydrate_record_for_session_at,
    rehydrate_retained_lease_at,
};
pub use types::{
    BindingAuthority, CanonicalRepoIdentity, LeaseRequest, LeaseResult, PoolError, PoolErrorCode,
    RepoKeyId, RepoPoolLayout, RetainedLease, SlotId, canonical_repo_identity,
    default_repo_pools_root, repo_key_id,
};

#[cfg(test)]
mod tests;
