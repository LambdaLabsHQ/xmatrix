//! Rehydration of reclaimed resting sessions and recovery of lost checkouts.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use xmatrix_cli_core::fs::paths_equal_platform;
use xmatrix_cli_core::instant::now_utc_rfc3339_or_epoch as now_rfc3339;

use super::lease::bind_new_starting_slot;
use super::store::{
    ManifestTx, load_pool_json, save_pool_json, validate_base_ref, validate_binding_field,
    validate_oid, validate_quad, validate_request, validate_updated_at,
};
use super::types::{
    BindingAuthority, BindingRecord, LeaseRequest, LeaseResult, MAX_ID_CHARS, PoolError,
    PoolErrorCode as E, PoolResultExt, RepoPoolLayout, RepoPoolManifest, SlotId, SlotRecord,
    SlotState, canonical_repo_identity,
};
use super::worktree::{
    SnapshotOutcome, add_linked_worktree, is_formal_linked_worktree, lock_pool_worktree,
    pool_worktree_lock_reason, remove_leftover_idle_slot_directory, verify_base_matches_identity,
    verify_worktree_belongs_to_base,
};
use crate::git::{GitRepo, parse_worktree_porcelain};

const REHYDRATE_FILE: &str = "rehydrate.json";
const REHYDRATE_VERSION: u8 = 1;
const MAX_REHYDRATE_RECORDS: usize = 256;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RehydrateRecord {
    pub session_key: String,
    pub instance_id: String,
    pub run_id: String,
    pub execution_key: String,
    pub slot_id: String,
    pub head_oid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub branch: Option<String>,
    #[serde(default)]
    pub dirty_snapshot: bool,
    pub last_base_ref: String,
    pub last_base_oid: String,
    pub evicted_at: String,
}

impl RehydrateRecord {
    pub(super) fn quad(&self) -> [&str; 4] {
        [
            &self.session_key,
            &self.instance_id,
            &self.run_id,
            &self.execution_key,
        ]
    }

    pub(super) fn authority(&self) -> BindingAuthority {
        BindingAuthority::new(
            &self.session_key,
            &self.instance_id,
            &self.run_id,
            &self.execution_key,
            &self.slot_id,
        )
    }

    pub(super) fn matches_authority(&self, a: &BindingAuthority) -> bool {
        self.quad() == a.quad() && self.slot_id == a.slot_id
    }

    fn from_binding(
        b: &BindingRecord,
        head_oid: String,
        branch: Option<String>,
        dirty_snapshot: bool,
        last_base_ref: String,
        last_base_oid: String,
    ) -> Result<Self, PoolError> {
        let rec = Self {
            session_key: b.session_key.clone(),
            instance_id: b.instance_id.clone(),
            run_id: b.run_id.clone(),
            execution_key: b.execution_key.clone(),
            slot_id: b.slot_id.clone(),
            head_oid,
            branch,
            dirty_snapshot,
            last_base_ref,
            last_base_oid,
            evicted_at: now_rfc3339(),
        };
        validate_rehydrate_record(&rec)?;
        Ok(rec)
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RehydrateFile {
    version: u8,
    records: Vec<RehydrateRecord>,
}

pub(super) fn load_rehydrate_records(
    layout: &RepoPoolLayout,
) -> Result<Vec<RehydrateRecord>, PoolError> {
    let Some(file) =
        load_pool_json::<RehydrateFile>(layout.pool_root(), REHYDRATE_FILE, "rehydrate records")?
    else {
        return Ok(Vec::new());
    };
    if file.version != REHYDRATE_VERSION {
        return Err(E::ManifestCorrupt.err("rehydrate records version unsupported"));
    }
    for r in &file.records {
        validate_rehydrate_record(r)?;
    }
    Ok(file.records)
}

pub(super) fn save_rehydrate_records(
    layout: &RepoPoolLayout,
    records: &[RehydrateRecord],
) -> Result<(), PoolError> {
    let file = RehydrateFile {
        version: REHYDRATE_VERSION,
        records: records.to_vec(),
    };
    save_pool_json(layout.pool_root(), REHYDRATE_FILE, &file, "rehydrate", true)
}

fn validate_rehydrate_record(r: &RehydrateRecord) -> Result<(), PoolError> {
    validate_quad("", r.quad())?;
    SlotId::parse(&r.slot_id)?;
    validate_oid(&r.head_oid)?;
    validate_oid(&r.last_base_oid)?;
    validate_base_ref(&r.last_base_ref)?;
    if let Some(b) = r.branch.as_deref()
        && (b.is_empty()
            || b.len() > MAX_ID_CHARS
            || b.starts_with('-')
            || b.chars().any(|c| c.is_control() || c.is_whitespace()))
    {
        return Err(E::InvalidBinding.err("rehydrate branch invalid"));
    }
    validate_updated_at(&r.evicted_at)
}

pub(super) fn remember_shared_rehydrate_records(
    records: &mut Vec<RehydrateRecord>,
    m: &RepoPoolManifest,
    template: RehydrateRecord,
) -> Result<(), PoolError> {
    let peers: Vec<_> = m.bindings_for_slot(&template.slot_id).collect();
    if peers.len() > MAX_REHYDRATE_RECORDS {
        return Err(E::InvalidBinding.err("shared resume group exceeds snapshot capacity"));
    }
    for peer in peers {
        let rec = RehydrateRecord {
            session_key: peer.session_key.clone(),
            instance_id: peer.instance_id.clone(),
            run_id: peer.run_id.clone(),
            execution_key: peer.execution_key.clone(),
            ..template.clone()
        };
        records.retain(|e| e.session_key != rec.session_key);
        records.push(rec);
        if records.len() > MAX_REHYDRATE_RECORDS {
            records.drain(..records.len() - MAX_REHYDRATE_RECORDS);
        }
    }
    Ok(())
}

pub(super) async fn capture_rehydrate_record(
    wt: &Path,
    binding: &BindingRecord,
    slot: &SlotRecord,
    snapshot: SnapshotOutcome,
) -> Result<RehydrateRecord, PoolError> {
    let repo = GitRepo(wt);
    let head_oid = repo
        .local(&["rev-parse", "--verify", "HEAD"])
        .await
        .pool_err(E::SnapshotCommitFailed, "rehydrate HEAD unreadable")?;
    validate_oid(&head_oid)?;
    let branch = repo
        .local(&["symbolic-ref", "--quiet", "--short", "HEAD"])
        .await
        .ok()
        .filter(|v| !v.is_empty());
    let (base_ref, base_oid) = slot.base_pair("rehydrate slot missing its base")?;
    RehydrateRecord::from_binding(
        binding,
        head_oid,
        branch,
        snapshot.dirty_commit,
        base_ref,
        base_oid,
    )
}

pub async fn rehydrate_record_for_session_at(
    layout: &RepoPoolLayout,
    session_key: &str,
) -> Result<Option<RehydrateRecord>, PoolError> {
    validate_binding_field("sessionKey", session_key)?;
    let Some(tx) = ManifestTx::open(layout).await? else {
        return Ok(None);
    };
    if tx.manifest.has_session(session_key) {
        return Ok(None);
    }
    Ok(load_rehydrate_records(layout)?
        .into_iter()
        .find(|r| r.session_key == session_key))
}

pub async fn rehydrate_retained_lease_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    record: &RehydrateRecord,
    request: &LeaseRequest,
) -> Result<LeaseResult, PoolError> {
    validate_rehydrate_record(record)?;
    validate_request(request)?;
    if request.session_key != record.session_key || request.instance_id != record.instance_id {
        return Err(E::InvalidBinding.err("rehydrate must continue recorded session and Instance"));
    }
    let mut tx = ManifestTx::open_required(layout).await?;
    let mut records = load_rehydrate_records(layout)?;
    if !records.iter().any(|e| e == record) {
        return Err(E::InvalidBinding.err("rehydrate record changed"));
    }
    if tx.manifest.has_session(&record.session_key) {
        return Err(E::InvalidBinding.err("rehydrate session is still bound"));
    }
    let (slot_id, path) = layout.parse_slot_path(&record.slot_id)?;
    let comp = layout.slot_component(&slot_id);
    if tx
        .manifest
        .slots
        .keys()
        .any(|k| layout.same_slot_component(k, comp))
        || std::fs::symlink_metadata(&path).is_ok()
    {
        return Err(E::InvalidSlotId.err("rehydrate path is no longer free"));
    }
    let identity = canonical_repo_identity(&tx.manifest.canonical_repo_identity)?;
    verify_base_matches_identity(base_repo, &identity).await?;
    tx.manifest.slots.insert(
        slot_id.as_str().to_string(),
        SlotRecord::preparing(&slot_id),
    );
    tx.save()?;
    if let Err(err) = recreate_rehydrated_tree(layout, base_repo, &path, &slot_id, record).await {
        return tx
            .fail_slot_create(base_repo, &path, &slot_id, err, true)
            .await;
    }
    for peer in records
        .iter()
        .filter(|p| p.slot_id == record.slot_id && p.session_key != record.session_key)
    {
        let mut b =
            BindingRecord::for_lease(&slot_id, &LeaseRequest::from_authority(&peer.authority()));
        b.state = Some(SlotState::Retained);
        tx.manifest.bindings.push(b);
    }
    let token = bind_new_starting_slot(
        &mut tx,
        &slot_id,
        request,
        &record.last_base_ref,
        &record.last_base_oid,
    )?;
    records.retain(|e| e.slot_id != record.slot_id);
    save_rehydrate_records(layout, &records)?;
    Ok(LeaseResult::starting(
        slot_id,
        path,
        record.last_base_ref.clone(),
        token,
    ))
}

async fn recreate_rehydrated_tree(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    path: &Path,
    slot_id: &SlotId,
    record: &RehydrateRecord,
) -> Result<(), PoolError> {
    add_linked_worktree(base_repo, path, &record.head_oid, "rehydrate").await?;
    verify_worktree_belongs_to_base(base_repo, path).await?;
    lock_pool_worktree(base_repo, path, layout, slot_id).await?;
    let repo = GitRepo(path);
    if let Some(branch) = record.branch.as_deref() {
        let tip = repo
            .local(&[
                "rev-parse",
                "--verify",
                "--quiet",
                &format!("refs/heads/{branch}"),
            ])
            .await
            .ok();
        if tip.as_deref() == Some(record.head_oid.as_str()) {
            let _ = repo.mutate(&["checkout", "--quiet", branch]).await;
        }
    }
    if record.dirty_snapshot {
        repo.mutate(&["reset", "--quiet", "--soft", "HEAD~1"])
            .await
            .pool_err(E::ResetFailed, "rehydrate unsnapshot failed")?;
        repo.mutate(&["reset", "--quiet"])
            .await
            .pool_err(E::ResetFailed, "rehydrate unstage failed")?;
    }
    Ok(())
}

// --- lost checkout recovery ---

#[derive(Debug, Default, PartialEq, Eq)]
pub(super) struct LostCheckoutHead {
    pub(super) head_oid: String,
    pub(super) branch: Option<String>,
}

pub(super) fn parse_lost_checkout_head(
    porcelain: &str,
    lock_reason: &str,
    path: &Path,
) -> Option<LostCheckoutHead> {
    parse_worktree_porcelain(porcelain)
        .into_iter()
        .find_map(|e| {
            (e.locked.as_deref() == Some(lock_reason) || paths_equal_platform(&e.path, path))
                .then_some(LostCheckoutHead {
                    head_oid: e.head_oid,
                    branch: e.branch,
                })
        })
}

async fn lost_checkout_head(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    slot_id: &SlotId,
    path: &Path,
) -> Option<LostCheckoutHead> {
    let repo = GitRepo(base_repo);
    let porcelain = repo
        .local(&["worktree", "list", "--porcelain"])
        .await
        .ok()?;
    let head = parse_lost_checkout_head(
        &porcelain,
        &pool_worktree_lock_reason(layout, slot_id),
        path,
    )?;
    validate_oid(&head.head_oid).ok()?;
    repo.local(&["cat-file", "-e", &format!("{}^{{commit}}", head.head_oid)])
        .await
        .ok()?;
    Some(head)
}

pub(super) async fn record_lost_checkout(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    m: &mut RepoPoolManifest,
    slot_id: &str,
) -> Result<bool, PoolError> {
    let (parsed, path) = layout.parse_slot_path(slot_id)?;
    if is_formal_linked_worktree(&path) {
        return Ok(false);
    }
    let Some(slot) = m
        .slots
        .get(slot_id)
        .filter(|s| s.state == SlotState::Retained)
    else {
        return Ok(false);
    };
    let Some(binding) = m.bindings_for_slot(slot_id).next() else {
        return Ok(false);
    };
    let (last_base_ref, last_base_oid) = slot.base_pair("lost checkout slot missing its base")?;
    let mut records = load_rehydrate_records(layout)?;
    let evicted = records
        .iter()
        .any(|r| r.session_key == binding.session_key && r.slot_id == slot_id);
    if path.join(".git").is_file() && !evicted {
        return Err(E::WorktreeCleanupFailed.err(format!(
            "slot tree {} lost git registration with no eviction record; keeping it",
            path.display()
        )));
    }
    if !evicted {
        let head = lost_checkout_head(layout, base_repo, &parsed, &path)
            .await
            .unwrap_or(LostCheckoutHead {
                head_oid: last_base_oid.clone(),
                branch: None,
            });
        let rec = RehydrateRecord::from_binding(
            binding,
            head.head_oid,
            head.branch,
            false,
            last_base_ref,
            last_base_oid,
        )?;
        remember_shared_rehydrate_records(&mut records, m, rec)?;
        save_rehydrate_records(layout, &records)?;
    }
    let _ = GitRepo(base_repo).worktree_unlock(&path).await;
    remove_leftover_idle_slot_directory(layout, base_repo, &path).await?;
    m.drop_slot(slot_id);
    Ok(true)
}

pub(super) fn lost_checkout_base(m: &RepoPoolManifest, provided: Option<&Path>) -> Option<PathBuf> {
    m.base_repo_path
        .as_deref()
        .map(PathBuf::from)
        .filter(|p| p.is_absolute() && p.is_dir())
        .or_else(|| provided.map(Path::to_path_buf))
}

pub async fn record_lost_retained_checkout_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    session_key: &str,
) -> Result<bool, PoolError> {
    validate_binding_field("sessionKey", session_key)?;
    let Some(mut tx) = ManifestTx::open(layout).await? else {
        return Ok(false);
    };
    let Some(slot_id) = tx
        .manifest
        .bindings
        .iter()
        .find(|b| b.session_key == session_key)
        .map(|b| b.slot_id.clone())
    else {
        return Ok(false);
    };
    let base = lost_checkout_base(&tx.manifest, Some(base_repo)).expect("provided base resolves");
    if !record_lost_checkout(layout, &base, &mut tx.manifest, &slot_id).await? {
        return Ok(false);
    }
    tx.save()?;
    Ok(true)
}
