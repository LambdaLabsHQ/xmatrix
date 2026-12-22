//! Guarded handoff sources for retained or evicted pool checkouts.

use std::path::{Path, PathBuf};
use std::time::Duration;

use super::lease::require_retained_slot;
use super::reclaim::pool_layouts_at;
use super::rehydrate::{RehydrateRecord, load_rehydrate_records};
use super::store::{ManifestTx, PoolGuard, load_manifest_at, validate_authority};
use super::types::{
    BindingAuthority, PoolError, PoolErrorCode as E, PoolResultExt, RepoPoolLayout, SlotState,
    canonical_repo_identity,
};
use super::worktree::{
    is_formal_linked_worktree, registered_base_repo_for_worktree, verify_base_matches_identity,
};
use crate::git::GitRepo;
use crate::run_worktree::HandoffWork;

const HANDOFF_POOL_SCAN_LOCK_TIMEOUT: Duration = Duration::from_secs(15);

async fn resolve_evicted_handoff_work(
    cwd: &Path,
    rec: &RehydrateRecord,
) -> Result<HandoffWork, PoolError> {
    let repo = GitRepo(cwd);
    let commit = repo
        .local(&[
            "rev-parse",
            "--verify",
            &format!("{}^{{commit}}", rec.head_oid),
        ])
        .await
        .pool_err(E::SnapshotCommitFailed, "retained snapshot unavailable")?;
    let base = if rec.dirty_snapshot {
        repo.local(&["rev-parse", "--verify", &format!("{}~1", rec.head_oid)])
            .await
            .pool_err(
                E::SnapshotCommitFailed,
                "retained snapshot parent unavailable",
            )?
    } else {
        commit.clone()
    };
    Ok(HandoffWork {
        commit,
        base,
        dirty: rec.dirty_snapshot,
    })
}

pub struct RetainedHandoffSource {
    pub cwd: PathBuf,
    pub captured: Option<HandoffWork>,
    _guard: PoolGuard,
}

pub async fn retained_handoff_source_at(
    layout: &RepoPoolLayout,
    authority: &BindingAuthority,
) -> Result<RetainedHandoffSource, PoolError> {
    validate_authority(authority)?;
    let tx = ManifestTx::open_required(layout).await?;
    let identity = canonical_repo_identity(&tx.manifest.canonical_repo_identity)?;
    if tx.manifest.has_session(&authority.session_key) {
        let binding = &tx.manifest.bindings[tx.manifest.find_authority_index(authority)?];
        if binding.state != Some(SlotState::Retained) {
            require_retained_slot(&tx.manifest, &binding.slot_id)?;
        }
        let (slot_id, cwd) = layout.parse_slot_path(&authority.slot_id)?;
        let base = registered_base_repo_for_worktree(&cwd).await?;
        tx.verify_base_and_slot(&base, &slot_id, &cwd).await?;
        return Ok(RetainedHandoffSource {
            cwd,
            captured: None,
            _guard: tx.into_guard(),
        });
    }
    let rec = load_rehydrate_records(layout)?
        .into_iter()
        .find(|r| r.matches_authority(authority))
        .pool_err(E::InvalidBinding, "exact retained handoff record missing")?;
    let cwd = tx
        .manifest
        .base_repo_path
        .as_deref()
        .map(PathBuf::from)
        .pool_err(E::InvalidBinding, "pool parent missing")?;
    verify_base_matches_identity(&cwd, &identity).await?;
    let work = resolve_evicted_handoff_work(&cwd, &rec).await?;
    Ok(RetainedHandoffSource {
        cwd,
        captured: Some(work),
        _guard: tx.into_guard(),
    })
}

pub struct RetainedSessionHandoffSource {
    pub canonical_repo_identity: String,
    pub cwd: PathBuf,
    pub captured: Option<HandoffWork>,
    _guard: PoolGuard,
}

fn trim_non_empty(v: Option<&str>) -> Option<&str> {
    v.map(str::trim).filter(|s| !s.is_empty())
}

fn matches_target(run_id: Option<&str>, session: Option<&str>, r: &str, s: &str) -> bool {
    run_id.is_some_and(|id| r == id) || session.is_some_and(|key| s == key)
}

fn pool_may_hold_session_handoff(
    layout: &RepoPoolLayout,
    run_id: Option<&str>,
    session: Option<&str>,
) -> bool {
    match load_manifest_at(layout.pool_root()) {
        Ok(Some(m))
            if m.bindings
                .iter()
                .any(|b| matches_target(run_id, session, &b.run_id, &b.session_key)) =>
        {
            return true;
        }
        Ok(None) => return false,
        Ok(Some(_)) => {}
        Err(_) => return true,
    }
    load_rehydrate_records(layout).map_or(true, |rs| {
        rs.iter()
            .any(|r| matches_target(run_id, session, &r.run_id, &r.session_key))
    })
}

pub fn handoff_candidate_pools_for_session_at(
    pools_root: &Path,
    run_id: Option<&str>,
    session_key: Option<&str>,
) -> Vec<RepoPoolLayout> {
    let (run_id, session_key) = (trim_non_empty(run_id), trim_non_empty(session_key));
    if run_id.is_none() && session_key.is_none() {
        return Vec::new();
    }
    pool_layouts_at(pools_root)
        .into_iter()
        .filter(|l| pool_may_hold_session_handoff(l, run_id, session_key))
        .collect()
}

pub async fn retained_handoff_source_for_session_in_pool_at(
    layout: &RepoPoolLayout,
    run_id: Option<&str>,
    session_key: Option<&str>,
) -> Option<RetainedSessionHandoffSource> {
    let (run_id, session_key) = (trim_non_empty(run_id), trim_non_empty(session_key));
    if run_id.is_none() && session_key.is_none() {
        return None;
    }
    let tx = ManifestTx::open_timeout(layout, HANDOFF_POOL_SCAN_LOCK_TIMEOUT)
        .await
        .ok()??;
    let identity = canonical_repo_identity(&tx.manifest.canonical_repo_identity).ok()?;
    let binding = tx
        .manifest
        .bindings
        .iter()
        .find(|b| run_id.is_some_and(|id| b.run_id == id))
        .or_else(|| {
            tx.manifest
                .bindings
                .iter()
                .find(|b| session_key.is_some_and(|k| b.session_key == k))
        });
    if let Some(b) = binding {
        let cwd = layout.slot_path_for_id(&b.slot_id).ok()?;
        return is_formal_linked_worktree(&cwd).then(|| RetainedSessionHandoffSource {
            canonical_repo_identity: identity.as_str().to_string(),
            cwd,
            captured: None,
            _guard: tx.into_guard(),
        });
    }
    let rec = load_rehydrate_records(layout)
        .ok()?
        .into_iter()
        .rev()
        .find(|r| matches_target(run_id, session_key, &r.run_id, &r.session_key))?;
    let cwd = tx.manifest.base_repo_path.as_deref().map(PathBuf::from)?;
    let work = resolve_evicted_handoff_work(&cwd, &rec).await.ok()?;
    Some(RetainedSessionHandoffSource {
        canonical_repo_identity: identity.as_str().to_string(),
        cwd,
        captured: Some(work),
        _guard: tx.into_guard(),
    })
}
