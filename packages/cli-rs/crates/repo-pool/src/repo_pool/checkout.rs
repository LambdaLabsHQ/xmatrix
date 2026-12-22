//! Checkouts requested by a running Agent (`xmatrix repo checkout`) and
//! cross-pool binding/rehydrate-record scans.

use std::path::{Path, PathBuf};
use std::time::Duration;

use super::lease::{
    claim_starting_lease_at, exact_bound_slot_for_request_at, lease_available_or_create_at,
    rebind_retained_lease_at, retained_binding_for_session_at,
};
use super::reclaim::pool_layouts_at;
use super::rehydrate::{
    RehydrateRecord, load_rehydrate_records, record_lost_retained_checkout_at,
    rehydrate_record_for_session_at, rehydrate_retained_lease_at, save_rehydrate_records,
};
use super::store::{ManifestTx, PoolGuard, load_manifest_at, validate_request};
use super::types::{
    BindingAuthority, BindingRecord, LeaseRequest, PoolError, PoolErrorCode as E, RepoPoolLayout,
    SlotId,
};
use super::worktree::is_formal_linked_worktree;
use crate::git::str_enum;

const BINDINGS_SCAN_LOCK_TIMEOUT: Duration = Duration::from_secs(15);

str_enum! {
    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum CheckoutOutcome {
        Held => "held",
        Reborn => "reborn",
        Rehydrated => "rehydrated",
        Reused => "reused",
        Created => "created",
    }
}

impl CheckoutOutcome {
    pub fn label(self) -> &'static str {
        self.as_str()
    }
}

#[derive(Debug, Clone)]
pub struct CheckoutResult {
    pub slot_id: SlotId,
    pub worktree_path: PathBuf,
    pub outcome: CheckoutOutcome,
}

pub async fn checkout_for_session_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    canonical_repo: &str,
    request: &LeaseRequest,
) -> Result<CheckoutResult, PoolError> {
    validate_request(request)?;
    if let Some(slot_id) = exact_bound_slot_for_request_at(layout, request).await? {
        let worktree_path = layout.slot_path(&slot_id)?;
        if !is_formal_linked_worktree(&worktree_path) {
            return Err(E::WorktreeMissing.err("this Run's checkout is missing"));
        }
        return Ok(CheckoutResult {
            slot_id,
            worktree_path,
            outcome: CheckoutOutcome::Held,
        });
    }
    let session_bound = ManifestTx::open(layout)
        .await?
        .is_some_and(|tx| tx.manifest.has_session(&request.session_key));
    if session_bound {
        record_lost_retained_checkout_at(layout, base_repo, &request.session_key).await?;
    }
    let (lease, outcome) =
        if let Some(rec) = rehydrate_record_for_session_at(layout, &request.session_key).await? {
            (
                rehydrate_retained_lease_at(layout, base_repo, &rec, request).await?,
                CheckoutOutcome::Rehydrated,
            )
        } else if session_bound {
            let ret = retained_binding_for_session_at(layout, &request.session_key).await?;
            (
                rebind_retained_lease_at(layout, base_repo, &ret.authority, request).await?,
                CheckoutOutcome::Reborn,
            )
        } else {
            let lease =
                lease_available_or_create_at(layout, base_repo, canonical_repo, request).await?;
            let out = if lease.reused_available {
                CheckoutOutcome::Reused
            } else {
                CheckoutOutcome::Created
            };
            (lease, out)
        };
    let auth = BindingRecord::for_lease(&lease.slot_id, request).authority();
    claim_starting_lease_at(
        layout,
        &auth,
        &lease.spawn_claim_token,
        &lease.worktree_path,
    )
    .await?;
    Ok(CheckoutResult {
        slot_id: lease.slot_id,
        worktree_path: lease.worktree_path,
        outcome,
    })
}

pub async fn bindings_where_at(
    pools_root: &Path,
    wanted: impl Fn(&BindingAuthority) -> bool,
) -> Vec<(RepoPoolLayout, BindingAuthority)> {
    let mut found = Vec::new();
    for layout in pool_layouts_at(pools_root) {
        if let Ok(Some(m)) = load_manifest_at(layout.pool_root())
            && !m.bindings.iter().any(|b| wanted(&b.authority()))
        {
            continue;
        }
        let Ok(_guard) = PoolGuard::acquire_timeout(&layout, BINDINGS_SCAN_LOCK_TIMEOUT).await
        else {
            eprintln!(
                "repo pool: skipped busy pool {} while scanning bindings",
                layout.repo_key().as_str()
            );
            continue;
        };
        let Ok(Some(m)) = load_manifest_at(layout.pool_root()) else {
            continue;
        };
        found.extend(
            m.bindings
                .iter()
                .map(BindingRecord::authority)
                .filter(|a| wanted(a))
                .map(|a| (layout.clone(), a)),
        );
    }
    found
}

pub async fn prune_rehydrate_records_where_at(
    pools_root: &Path,
    should_remove: impl Fn(&RehydrateRecord) -> bool,
) -> usize {
    let mut removed_total = 0;
    for layout in pool_layouts_at(pools_root) {
        if !load_rehydrate_records(&layout).is_ok_and(|rs| rs.iter().any(&should_remove)) {
            continue;
        }
        let Ok(_guard) = PoolGuard::acquire_timeout(&layout, BINDINGS_SCAN_LOCK_TIMEOUT).await
        else {
            continue;
        };
        let Ok(mut rs) = load_rehydrate_records(&layout) else {
            continue;
        };
        let before = rs.len();
        rs.retain(|r| !should_remove(r));
        let removed = before.saturating_sub(rs.len());
        if removed > 0 && save_rehydrate_records(&layout, &rs).is_ok() {
            removed_total += removed;
        }
    }
    removed_total
}
