//! Lease, warm-spare, retain, claim, rebind/transfer, shared-session handoff,
//! and typed-abandon return operations.

use std::path::{Path, PathBuf};

use xmatrix_cli_core::fs::paths_equal_platform;
use xmatrix_cli_core::instant::now_utc_rfc3339_or_epoch as now_rfc3339;

use super::rehydrate::{load_rehydrate_records, record_lost_checkout};
use super::store::{
    ManifestTx, PoolGuard, WarmingSpare, allocate_slot_id, canonicalize_stripped,
    create_component_dir_checked, fresh_spawn_claim_token, load_manifest_at, validate_authority,
    validate_binding_field, validate_request, validate_spawn_claim_token,
};
use super::types::{
    BindingAuthority, BindingRecord, CanonicalRepoIdentity, LeaseRequest, LeaseResult,
    MANIFEST_FILE, POOL_DIR_KEY_CHARS, PoolError, PoolErrorCode, PoolResultExt, RepoKeyId,
    RepoPoolLayout, RepoPoolManifest, RetainedLease, SlotId, SlotRecord, SlotState,
    canonical_repo_identity,
};
use super::worktree::{
    ResolvedBase, create_linked_slot_required_fetch, fetch_repo_for_pool, fetched_for_pinned_base,
    finalize_create_failure, is_formal_linked_worktree, lock_pool_worktree, prepare_fresh_tree,
    registered_base_repo_for_worktree, required_fetch_and_resolve, resolve_pinned_pool_base,
    verify_base_matches_identity, verify_pool_worktree_ownership, verify_worktree_belongs_to_base,
};
use PoolErrorCode as E;

// --- shared handoff bindings ---

pub(super) fn validate_shared_binding(b: &BindingRecord) -> Result<(), PoolError> {
    match b.state {
        None if b.spawn_claim_token.is_none() => Ok(()),
        Some(SlotState::Starting) => {
            validate_spawn_claim_token(b.spawn_claim_token.as_deref().unwrap_or_default())
        }
        Some(SlotState::Leased | SlotState::Retained) if b.spawn_claim_token.is_none() => Ok(()),
        _ => Err(E::InvalidBinding.err("invalid shared session lifecycle")),
    }
}

pub(super) fn make_slot_shared(m: &mut RepoPoolManifest, slot_id: &str) -> Result<(), PoolError> {
    let (state, token) = {
        let s = m.slot(slot_id)?;
        (s.state, s.spawn_claim_token.clone())
    };
    for b in m.bindings.iter_mut().filter(|b| b.slot_id == slot_id) {
        if b.state.is_none() {
            b.state = Some(state);
            b.spawn_claim_token = token.clone();
        }
        validate_shared_binding(b)?;
    }
    Ok(())
}

fn shared_slot_lifecycle(m: &RepoPoolManifest, slot_id: &str) -> (SlotState, Option<String>) {
    let peers: Vec<_> = m.bindings_for_slot(slot_id).collect();
    let state = if peers.iter().any(|b| b.state == Some(SlotState::Leased)) {
        SlotState::Leased
    } else if peers.iter().any(|b| b.state == Some(SlotState::Starting)) {
        SlotState::Starting
    } else {
        SlotState::Retained
    };
    let tok = (state == SlotState::Starting)
        .then(|| peers.iter().find_map(|b| b.spawn_claim_token.clone()))
        .flatten();
    (state, tok)
}

pub(super) fn validate_shared_slot(
    m: &RepoPoolManifest,
    slot: &SlotRecord,
) -> Result<(), PoolError> {
    if slot.state.is_active()
        && m.bindings_for_slot(&slot.slot_id)
            .any(|b| b.state.is_some())
        && shared_slot_lifecycle(m, &slot.slot_id) != (slot.state, slot.spawn_claim_token.clone())
    {
        return Err(E::InvalidBinding.err("shared slot lifecycle disagrees with sessions"));
    }
    Ok(())
}

pub(super) fn refresh_shared_slot(
    m: &mut RepoPoolManifest,
    slot_id: &str,
) -> Result<(), PoolError> {
    let (state, tok) = shared_slot_lifecycle(m, slot_id);
    m.slot_mut(slot_id)?.transition(state, None, tok);
    Ok(())
}

fn attach_shared_starting(
    m: &mut RepoPoolManifest,
    slot_id: &SlotId,
    replace_idx: Option<usize>,
    request: &LeaseRequest,
) -> Result<String, PoolError> {
    make_slot_shared(m, slot_id.as_str())?;
    let token = fresh_spawn_claim_token();
    let mut next = BindingRecord::for_lease(slot_id, request);
    next.state = Some(SlotState::Starting);
    next.spawn_claim_token = Some(token.clone());
    match replace_idx {
        Some(idx) => m.bindings[idx] = next,
        None => m.bindings.push(next),
    }
    refresh_shared_slot(m, slot_id.as_str())?;
    Ok(token)
}

fn update_shared_binding(
    m: &mut RepoPoolManifest,
    req: &LeaseRequest,
    state: SlotState,
    tok: Option<String>,
) -> Result<bool, PoolError> {
    let exact = m.find_binding(req)?.authority();
    let idx = m.find_authority_index(&exact)?;
    if m.bindings[idx].state.is_none() {
        return Ok(false);
    }
    let slot_id = m.bindings[idx].slot_id.clone();
    if !m.slot(&slot_id)?.state.is_active() {
        return Err(E::InvalidBinding.err("shared slot is unavailable"));
    }
    m.bindings[idx].state = Some(state);
    m.bindings[idx].spawn_claim_token = tok;
    refresh_shared_slot(m, &slot_id)?;
    Ok(true)
}

pub async fn resume_handoff_lease_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    source_session: &str,
    source_instance: &str,
    slot_id: &str,
    request: &LeaseRequest,
) -> Result<LeaseResult, PoolError> {
    validate_request(request)?;
    let mut tx = ManifestTx::open_required(layout).await?;
    let existing = tx
        .manifest
        .bindings
        .iter()
        .position(|b| b.session_key == request.session_key);
    let slot = tx.manifest.slot(slot_id)?;
    if !slot.state.is_active() {
        return Err(E::InvalidBinding.err("handoff directory is not ready"));
    }
    let holder_ok = tx.manifest.bindings.iter().any(|b| {
        b.session_key == source_session && b.instance_id == source_instance && b.slot_id == slot_id
    });
    if existing.is_none() && !holder_ok {
        return Err(E::InvalidBinding.err("handoff directory holder changed"));
    }
    let base_ref = slot
        .last_base_ref
        .clone()
        .pool_err(E::ManifestCorrupt, "handoff slot has no base")?;
    let (slot_id, path) = layout.parse_slot_path(slot_id)?;
    tx.verify_base_and_slot(base_repo, &slot_id, &path).await?;
    if let Some(idx) = existing {
        let b = &tx.manifest.bindings[idx];
        if b.instance_id != request.instance_id
            || b.slot_id != slot_id.as_str()
            || b.state != Some(SlotState::Retained)
        {
            return Err(E::InvalidBinding.err("reborn session binding changed"));
        }
    }
    let token = attach_shared_starting(&mut tx.manifest, &slot_id, existing, request)?;
    tx.save()?;
    Ok(LeaseResult::starting(slot_id, path, base_ref, token))
}

// --- query / lease / warm spare ---

pub async fn exact_bound_slot_for_request_at(
    layout: &RepoPoolLayout,
    request: &LeaseRequest,
) -> Result<Option<SlotId>, PoolError> {
    validate_request(request)?;
    let Some(tx) = ManifestTx::open(layout).await? else {
        return Ok(None);
    };
    let Some(b) = tx
        .manifest
        .bindings
        .iter()
        .find(|b| b.matches_request(request))
    else {
        return Ok(None);
    };
    let slot_id = SlotId::parse(&b.slot_id)?;
    if tx.manifest.slot(slot_id.as_str())?.state == SlotState::Available {
        return Err(E::InvalidBinding.err("bound slot cannot be Available"));
    }
    Ok(Some(slot_id))
}

pub async fn lease_available_or_create_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    canonical_repo: &str,
    request: &LeaseRequest,
) -> Result<LeaseResult, PoolError> {
    validate_request(request)?;
    let identity = canonical_repo_identity(canonical_repo)?;
    layout.assert_identity(&identity)?;
    let fetch_repo = fetch_repo_for_pool(layout, base_repo);
    let fetched = required_fetch_and_resolve(&fetch_repo).await?;
    let mut tx = ManifestTx::open_or_init(layout, &identity).await?;
    lease_under_lock(&mut tx, base_repo, &identity, request, &fetched).await
}

pub async fn ensure_warm_spare_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    canonical_repo: &str,
) -> Result<bool, PoolError> {
    let identity = canonical_repo_identity(canonical_repo)?;
    layout.assert_identity(&identity)?;
    let fetch_repo = fetch_repo_for_pool(layout, base_repo);
    let fetched = required_fetch_and_resolve(&fetch_repo).await?;
    let (slot_id, path, pinned_base, warming) = {
        let Some(mut tx) = ManifestTx::open(layout).await? else {
            return Ok(false);
        };
        if tx.manifest.canonical_repo_identity != identity.as_str() {
            return Err(E::ManifestMismatch.err("pool identity mismatch"));
        }
        let has_spare = tx
            .manifest
            .slots
            .values()
            .any(|s| matches!(s.state, SlotState::Available | SlotState::Preparing));
        if has_spare
            || crate::run_worktree::new_worktree_storage_denied_reason(tx.pool_root()).is_some()
        {
            return Ok(false);
        }
        verify_base_matches_identity(base_repo, &identity).await?;
        let pinned = resolve_pinned_pool_base(&mut tx.manifest, base_repo, &identity).await?;
        let (slot_id, path) = insert_preparing_slot(layout, &mut tx.manifest)?;
        let warming = WarmingSpare::begin(tx.pool_root(), &slot_id);
        tx.save()?;
        (slot_id, path, pinned, warming)
    };
    let built = async {
        let on_pin = fetched_for_pinned_base(&fetch_repo, &pinned_base, &fetched).await?;
        create_and_lock_slot(layout, &pinned_base, &path, &slot_id, &on_pin).await
    }
    .await;
    let mut tx = ManifestTx::open_required(layout).await?;
    drop(warming);
    match built {
        Ok((base_ref, base_oid)) => {
            let slot = tx.manifest.slot_mut(slot_id.as_str())?;
            slot.set_base(base_ref, base_oid);
            slot.transition(SlotState::Available, None, None);
            tx.save()?;
            Ok(true)
        }
        Err(err) => tx
            .fail_slot_create(&pinned_base, &path, &slot_id, err, true)
            .await
            .map(|_| false),
    }
}

// --- retain & retained lookup ---

pub async fn mark_retained_at(
    layout: &RepoPoolLayout,
    req: &LeaseRequest,
) -> Result<(), PoolError> {
    validate_request(req)?;
    let mut tx = ManifestTx::open_required(layout).await?;
    retain_bound_slot(&mut tx, req)
}

pub async fn retain_exited_at(
    layout: &RepoPoolLayout,
    req: &LeaseRequest,
) -> Result<bool, PoolError> {
    validate_request(req)?;
    let mut tx = ManifestTx::open_required(layout).await?;
    if tx.manifest.find_binding(req).is_err() {
        return Ok(false);
    }
    retain_bound_slot(&mut tx, req).map(|()| true)
}

fn retain_bound_slot(tx: &mut ManifestTx<'_>, req: &LeaseRequest) -> Result<(), PoolError> {
    let slot_id = tx.manifest.find_binding(req)?.slot_id.clone();
    if update_shared_binding(&mut tx.manifest, req, SlotState::Retained, None)? {
        return tx.save();
    }
    let slot = tx.manifest.slot_mut(&slot_id)?;
    if !slot.state.is_active() {
        return Err(E::InvalidBinding.err("slot cannot retain from current state"));
    }
    slot.transition(SlotState::Retained, None, None);
    tx.save()
}

pub async fn retained_binding_for_session_at(
    layout: &RepoPoolLayout,
    session_key: &str,
) -> Result<RetainedLease, PoolError> {
    let retained = retained_authority_for_session_at(layout, session_key).await?;
    if !is_formal_linked_worktree(&layout.slot_path_for_id(&retained.authority.slot_id)?) {
        return Err(E::WorktreeMissing.err("retained worktree missing"));
    }
    Ok(retained)
}

pub(super) fn require_retained_slot(m: &RepoPoolManifest, slot_id: &str) -> Result<(), PoolError> {
    if m.slot(slot_id)?.state != SlotState::Retained {
        return Err(E::InvalidBinding.err("session binding is not retained"));
    }
    Ok(())
}

async fn retained_authority_for_session_at(
    layout: &RepoPoolLayout,
    session_key: &str,
) -> Result<RetainedLease, PoolError> {
    validate_binding_field("sessionKey", session_key)?;
    let tx = ManifestTx::open_required(layout).await?;
    let mut matches = tx
        .manifest
        .bindings
        .iter()
        .filter(|b| b.session_key == session_key);
    let binding = matches
        .next()
        .pool_err(E::InvalidBinding, "retained session missing")?;
    if matches.next().is_some() {
        return Err(E::ManifestCorrupt.err("retained session is not unique"));
    }
    if binding.state != Some(SlotState::Retained) {
        require_retained_slot(&tx.manifest, &binding.slot_id)?;
    }
    SlotId::parse(&binding.slot_id)?;
    Ok(RetainedLease {
        authority: binding.authority(),
        canonical_repo_identity: tx.manifest.canonical_repo_identity,
    })
}

pub async fn retained_binding_for_unissued_reborn_at(
    trusted_pools_root: &Path,
    repo_key: &RepoKeyId,
    session_key: &str,
) -> Result<Option<RetainedLease>, PoolError> {
    let pooled = [repo_key.as_str(), &repo_key.as_str()[..POOL_DIR_KEY_CHARS]]
        .iter()
        .any(|name| trusted_pools_root.join(name).join(MANIFEST_FILE).is_file());
    if !pooled {
        return Ok(None);
    }
    let layout = RepoPoolLayout::for_session(trusted_pools_root, repo_key.clone(), &[session_key])?;
    {
        let Some(tx) = ManifestTx::open(&layout).await? else {
            return Ok(None);
        };
        if !tx.manifest.has_session(session_key) {
            return Ok(load_rehydrate_records(&layout)?
                .into_iter()
                .find(|r| r.session_key == session_key)
                .map(|r| RetainedLease {
                    authority: r.authority(),
                    canonical_repo_identity: tx.manifest.canonical_repo_identity,
                }));
        }
    }
    retained_authority_for_session_at(&layout, session_key)
        .await
        .map(Some)
}

// --- spawn claim, rebind & handoff transfer ---

pub async fn claim_starting_lease_at(
    layout: &RepoPoolLayout,
    authority: &BindingAuthority,
    spawn_claim_token: &str,
    daemon_spawn_cwd: &Path,
) -> Result<(), PoolError> {
    validate_authority(authority)?;
    validate_spawn_claim_token(spawn_claim_token)?;
    let mut tx = ManifestTx::open_required(layout).await?;
    let idx = tx.manifest.find_authority_index(authority)?;
    let binding = tx.manifest.bindings[idx].clone();
    let (slot_id, expected_wt) = layout.parse_slot_path(&binding.slot_id)?;
    let slot = tx.manifest.slot(&binding.slot_id)?;
    if binding.effective_state(slot) != SlotState::Starting
        || binding
            .spawn_claim_token
            .as_deref()
            .or(slot.spawn_claim_token.as_deref())
            != Some(spawn_claim_token)
    {
        return Err(E::InvalidBinding.err("daemon spawn claim is stale or already consumed"));
    }
    let expected_cwd = canonicalize_stripped(
        &expected_wt,
        E::WorktreeMissing,
        "spawn worktree unavailable",
    )?;
    let actual_cwd =
        canonicalize_stripped(daemon_spawn_cwd, E::PathEscape, "spawn cwd unavailable")?;
    if !paths_equal_platform(&expected_cwd, &actual_cwd) {
        return Err(E::PathEscape.err("daemon spawn cwd does not match its leased slot"));
    }
    let base_repo = registered_base_repo_for_worktree(&expected_wt).await?;
    tx.verify_base_and_slot(&base_repo, &slot_id, &expected_wt)
        .await?;
    if update_shared_binding(
        &mut tx.manifest,
        &LeaseRequest::from_authority(authority),
        SlotState::Leased,
        None,
    )? {
        return tx.save();
    }
    tx.manifest
        .slot_mut(&binding.slot_id)?
        .transition(SlotState::Leased, None, None);
    tx.save()
}

pub async fn rebind_retained_lease_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    expected: &BindingAuthority,
    replacement: &LeaseRequest,
) -> Result<LeaseResult, PoolError> {
    validate_authority(expected)?;
    validate_request(replacement)?;
    if replacement.session_key != expected.session_key {
        return Err(E::InvalidBinding.err("replacement sessionKey must equal expected sessionKey"));
    }
    transfer_retained_binding(layout, base_repo, expected, replacement, false).await
}

pub async fn transfer_retained_lease_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    expected: &BindingAuthority,
    replacement: &LeaseRequest,
) -> Result<LeaseResult, PoolError> {
    validate_authority(expected)?;
    validate_request(replacement)?;
    transfer_retained_binding(layout, base_repo, expected, replacement, true).await
}

async fn transfer_retained_binding(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    expected: &BindingAuthority,
    replacement: &LeaseRequest,
    is_handoff: bool,
) -> Result<LeaseResult, PoolError> {
    let mut tx = ManifestTx::open_required(layout).await?;
    let idx = tx.manifest.find_authority_index(expected)?;
    let (slot_id, path) = layout.parse_slot_path(&expected.slot_id)?;
    if tx.manifest.bindings[idx].effective_state(tx.manifest.slot(slot_id.as_str())?)
        != SlotState::Retained
    {
        return Err(E::InvalidBinding.err("transfer only allowed from Retained"));
    }
    let identity = canonical_repo_identity(&tx.manifest.canonical_repo_identity)?;
    tx.quarantine_on_err(
        verify_base_matches_identity(base_repo, &identity).await,
        &slot_id,
    )?;
    if !path.join(".git").is_file() {
        return Err(E::WorktreeMissing.err("retained worktree missing"));
    }
    tx.quarantine_on_err(
        verify_pool_worktree_ownership(layout, base_repo, &path, &slot_id).await,
        &slot_id,
    )?;
    let base_ref = tx
        .manifest
        .slot(slot_id.as_str())?
        .last_base_ref
        .clone()
        .pool_err(E::ManifestCorrupt, "retained slot missing lastBaseRef")?;
    let spawn_claim_token = if is_handoff || tx.manifest.bindings[idx].state.is_some() {
        let replace = (!is_handoff).then_some(idx);
        attach_shared_starting(&mut tx.manifest, &slot_id, replace, replacement)?
    } else {
        let tok = fresh_spawn_claim_token();
        tx.manifest.bindings[idx] = BindingRecord::for_lease(&slot_id, replacement);
        tx.manifest.slot_mut(slot_id.as_str())?.transition(
            SlotState::Starting,
            None,
            Some(tok.clone()),
        );
        tok
    };
    tx.save()?;
    Ok(LeaseResult::starting(
        slot_id,
        path,
        base_ref,
        spawn_claim_token,
    ))
}

// --- abandon / return ---

pub async fn return_abandoned_slot_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    request: &LeaseRequest,
) -> Result<(), PoolError> {
    validate_request(request)?;
    fetch_and_return_slot(layout, base_repo, request, None, false, true).await
}

pub async fn return_abandoned_authority_at(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    authority: &BindingAuthority,
) -> Result<(), PoolError> {
    validate_authority(authority)?;
    let req = LeaseRequest::from_authority(authority);
    fetch_and_return_slot(layout, base_repo, &req, Some(authority), false, true).await
}

pub async fn return_retained_authority_without_base_at(
    layout: &RepoPoolLayout,
    authority: &BindingAuthority,
) -> Result<(), PoolError> {
    validate_authority(authority)?;
    let req = LeaseRequest::from_authority(authority);
    let wt = layout.slot_path_for_id(&authority.slot_id)?;
    let base_repo = registered_base_repo_for_worktree(&wt).await?;
    fetch_and_return_slot(layout, &base_repo, &req, Some(authority), true, false).await
}

pub async fn completed_return_receipt_matches_at(
    layout: &RepoPoolLayout,
    authority: &BindingAuthority,
) -> Result<bool, PoolError> {
    validate_authority(authority)?;
    let _guard = PoolGuard::acquire(layout).await?;
    let Some(m) = load_manifest_at(layout.pool_root())? else {
        return Ok(false);
    };
    if m.repo_key_id != layout.repo_key().as_str() {
        return Err(E::ManifestMismatch.err("pool identity mismatch"));
    }
    Ok(m.receipt_matches(authority))
}

async fn fetch_and_return_slot(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    request: &LeaseRequest,
    expected: Option<&BindingAuthority>,
    require_retained: bool,
    prefer_pool_base: bool,
) -> Result<(), PoolError> {
    let fetch_repo = if prefer_pool_base {
        fetch_repo_for_pool(layout, base_repo)
    } else {
        base_repo.to_path_buf()
    };
    let fetched = required_fetch_and_resolve(&fetch_repo).await;
    let Some(mut tx) = ManifestTx::open(layout).await? else {
        return fetched.and_then(|_| Err(E::ManifestCorrupt.err("pool manifest missing")));
    };
    let binding = match tx.manifest.find_binding(request) {
        Ok(b) => {
            if expected.is_some_and(|exp| !b.matches_authority(exp)) {
                return Err(E::InvalidBinding.err("abandon authority does not match slot binding"));
            }
            if !tx.manifest.slot(&b.slot_id)?.state.is_active() {
                return Err(
                    E::InvalidBinding.err("return only allowed from Starting/Leased/Retained")
                );
            }
            b.clone()
        }
        Err(err) => {
            if fetched.is_ok() && expected.is_some_and(|exp| tx.manifest.receipt_matches(exp)) {
                return Ok(());
            }
            return fetched.and(Err(err));
        }
    };

    if tx.manifest.bindings_for_slot(&binding.slot_id).count() >= 2 {
        if require_retained && binding.state != Some(SlotState::Retained) {
            return Err(E::InvalidBinding.err("shared return requires retained session"));
        }
        let sid = binding.slot_id.clone();
        tx.manifest
            .bindings
            .retain(|p| !p.matches_authority(&binding.authority()));
        tx.manifest.slot_mut(&sid)?.last_returned_binding = Some(binding);
        refresh_shared_slot(&mut tx.manifest, &sid)?;
        return tx.save();
    }

    let fetched = match fetched {
        Ok(f) => f,
        Err(err) => {
            tx.quarantine_and_save(&binding.slot_id, err.code)?;
            return Err(err);
        }
    };

    let (slot_id, path) = layout.parse_slot_path(&binding.slot_id)?;
    if require_retained
        && binding.effective_state(tx.manifest.slot(slot_id.as_str())?) != SlotState::Retained
    {
        return Err(
            E::InvalidBinding.err("return without registry requires retained stop evidence")
        );
    }
    let identity = canonical_repo_identity(&tx.manifest.canonical_repo_identity)?;
    tx.quarantine_on_err(
        verify_base_matches_identity(base_repo, &identity).await,
        &slot_id,
    )?;
    let pinned = resolve_pinned_pool_base(&mut tx.manifest, base_repo, &identity).await?;
    let on_pin = fetched_for_pinned_base(base_repo, &pinned, &fetched).await?;
    tx.quarantine_on_err(
        verify_pool_worktree_ownership(layout, &pinned, &path, &slot_id).await,
        &slot_id,
    )?;

    tx.manifest
        .slot_mut(slot_id.as_str())?
        .transition(SlotState::Returning, None, None);
    tx.save()?;
    let (base_ref, base_oid) = tx
        .prepare_and_verify_slot(&pinned, &slot_id, &path, on_pin.as_ref())
        .await?;
    let slot = tx.manifest.slot_mut(slot_id.as_str())?;
    slot.set_base(base_ref, base_oid);
    slot.transition(SlotState::Available, None, None);
    slot.last_returned_binding = Some(binding);
    tx.manifest
        .bindings
        .retain(|b| b.session_key != request.session_key);
    tx.save()
}

// --- lock-held lease helpers ---

async fn lease_under_lock(
    tx: &mut ManifestTx<'_>,
    base_repo: &Path,
    identity: &CanonicalRepoIdentity,
    request: &LeaseRequest,
    fetched: &ResolvedBase,
) -> Result<LeaseResult, PoolError> {
    verify_base_matches_identity(base_repo, identity).await?;
    let pinned = resolve_pinned_pool_base(&mut tx.manifest, base_repo, identity).await?;
    let on_pin = fetched_for_pinned_base(base_repo, &pinned, fetched).await?;
    let fetched = on_pin.as_ref();
    let base_repo = pinned.as_path();
    tx.readmit_quarantined(base_repo).await?;

    if let Some(existing) = tx
        .manifest
        .bindings
        .iter()
        .find(|b| b.session_key == request.session_key)
        .cloned()
    {
        let exact_retry = existing.matches_request(request);
        let (slot_id, path) = tx.layout.parse_slot_path(&existing.slot_id)?;
        if exact_retry && tx.manifest.slot(slot_id.as_str())?.state == SlotState::Starting {
            verify_pool_worktree_ownership(tx.layout, base_repo, &path, &slot_id).await?;
            let token = fresh_spawn_claim_token();
            let slot = tx.manifest.slot_mut(slot_id.as_str())?;
            let base_ref = slot
                .last_base_ref
                .clone()
                .pool_err(E::ManifestCorrupt, "missing lastBaseRef")?;
            slot.spawn_claim_token = Some(token.clone());
            slot.updated_at = now_rfc3339();
            tx.save()?;
            return Ok(LeaseResult::starting(slot_id, path, base_ref, token));
        }
        return Err(E::InvalidBinding.err(if exact_retry {
            "exact session is already claimed by a daemon spawn"
        } else {
            "session already bound; use rebind for reborn"
        }));
    }

    for slot_id in broken_retained_slots(tx.layout, &tx.manifest) {
        match record_lost_checkout(tx.layout, base_repo, &mut tx.manifest, &slot_id).await {
            Ok(true) => {
                tx.save()?;
                continue;
            }
            Ok(false) => {}
            Err(err) => {
                eprintln!("repo pool: keeping lost retained slot {slot_id} ({err})");
                continue;
            }
        }
        let (parsed, path) = tx.layout.parse_slot_path(&slot_id)?;
        tx.discard_broken_idle(base_repo, &parsed, &path).await?;
    }

    loop {
        let storage_denied =
            crate::run_worktree::new_worktree_storage_denied_reason(tx.pool_root());
        if let Some(slot_id) = pick_idle_pool_slot(&tx.manifest) {
            let (parsed, path) = tx.layout.parse_slot_path(&slot_id)?;
            if !is_formal_linked_worktree(&path) {
                tx.discard_broken_idle(base_repo, &parsed, &path).await?;
                continue;
            }
            if let Err(err) =
                verify_pool_worktree_ownership(tx.layout, base_repo, &path, &parsed).await
            {
                if tx
                    .discard_foreign_parent_idle(base_repo, &parsed, &path)
                    .await?
                {
                    continue;
                }
                tx.quarantine_and_save(parsed.as_str(), err.code)?;
                continue;
            }
            return refresh_idle_slot(tx, base_repo, &parsed, &path, request, fetched).await;
        }
        if let Some(reason) = storage_denied {
            return Err(E::DiskExhausted.err(reason));
        }
        let (slot_id, path) = insert_preparing_slot(tx.layout, &mut tx.manifest)?;
        tx.save()?;
        return match create_and_lock_slot(tx.layout, base_repo, &path, &slot_id, fetched).await {
            Ok((base_ref, base_oid)) => {
                let tok = bind_new_starting_slot(tx, &slot_id, request, &base_ref, &base_oid)?;
                let res = LeaseResult::starting(slot_id, path, base_ref, tok);
                Ok(res.with_baseline(false, fetched.baseline()))
            }
            Err(err) => {
                tx.fail_slot_create(base_repo, &path, &slot_id, err, false)
                    .await
            }
        };
    }
}

async fn create_and_lock_slot(
    layout: &RepoPoolLayout,
    base_repo: &Path,
    path: &Path,
    slot_id: &SlotId,
    fetched: &ResolvedBase,
) -> Result<(String, String), PoolError> {
    let base = create_linked_slot_required_fetch(base_repo, path, fetched).await?;
    verify_worktree_belongs_to_base(base_repo, path).await?;
    lock_pool_worktree(base_repo, path, layout, slot_id).await?;
    Ok(base)
}

impl ManifestTx<'_> {
    pub(super) async fn fail_slot_create(
        &mut self,
        base_repo: &Path,
        path: &Path,
        slot_id: &SlotId,
        err: PoolError,
        drop_if_missing: bool,
    ) -> Result<LeaseResult, PoolError> {
        if path.exists() {
            return finalize_create_failure(
                self.layout,
                &mut self.manifest,
                base_repo,
                path,
                slot_id,
                err,
            )
            .await;
        }
        if drop_if_missing {
            self.manifest.drop_slot(slot_id.as_str());
            self.save()?;
        } else {
            self.quarantine_and_save(slot_id.as_str(), err.code)?;
        }
        Err(err)
    }

    async fn prepare_and_verify_slot(
        &mut self,
        base_repo: &Path,
        slot_id: &SlotId,
        path: &Path,
        fetched: &ResolvedBase,
    ) -> Result<(String, String), PoolError> {
        let base = match prepare_fresh_tree(path, slot_id.as_str(), fetched).await {
            Ok(base) => base,
            Err(err) => {
                self.quarantine_and_save(slot_id.as_str(), err.code)?;
                return Err(err);
            }
        };
        self.quarantine_on_err(
            verify_pool_worktree_ownership(self.layout, base_repo, path, slot_id).await,
            slot_id,
        )?;
        Ok(base)
    }
}

fn insert_preparing_slot(
    layout: &RepoPoolLayout,
    manifest: &mut RepoPoolManifest,
) -> Result<(SlotId, PathBuf), PoolError> {
    let slot_id = allocate_slot_id(layout, manifest, SlotId::generate)?;
    let path = layout.slot_path(&slot_id)?;
    if let Some(parent) = path.parent() {
        create_component_dir_checked(layout.trusted_pools_root(), parent)?;
    }
    manifest.slots.insert(
        slot_id.as_str().to_string(),
        SlotRecord::preparing(&slot_id),
    );
    Ok((slot_id, path))
}

fn pick_idle_pool_slot(m: &RepoPoolManifest) -> Option<String> {
    m.slots
        .iter()
        .filter(|(_, s)| s.state == SlotState::Available)
        .min_by(|a, b| {
            a.1.updated_at
                .cmp(&b.1.updated_at)
                .then_with(|| a.0.cmp(b.0))
        })
        .map(|(id, _)| id.clone())
}

pub(super) fn bind_new_starting_slot(
    tx: &mut ManifestTx<'_>,
    slot_id: &SlotId,
    request: &LeaseRequest,
    base_ref: &str,
    base_oid: &str,
) -> Result<String, PoolError> {
    let token = fresh_spawn_claim_token();
    let slot = tx.manifest.slot_mut(slot_id.as_str())?;
    slot.set_base(base_ref.to_string(), base_oid.to_string());
    slot.transition(SlotState::Starting, None, Some(token.clone()));
    tx.manifest
        .bindings
        .push(BindingRecord::for_lease(slot_id, request));
    if tx.manifest.bindings_for_slot(slot_id.as_str()).count() > 1 {
        make_slot_shared(&mut tx.manifest, slot_id.as_str())?;
        refresh_shared_slot(&mut tx.manifest, slot_id.as_str())?;
    }
    if let Err(err) = tx.save() {
        let _ = tx.quarantine_and_save(slot_id.as_str(), err.code);
        return Err(err);
    }
    Ok(token)
}

fn broken_retained_slots(layout: &RepoPoolLayout, m: &RepoPoolManifest) -> Vec<String> {
    m.slots
        .iter()
        .filter(|(id, s)| {
            s.state == SlotState::Retained
                && layout
                    .slot_path_for_id(id)
                    .ok()
                    .is_some_and(|p| p.exists() && !is_formal_linked_worktree(&p))
        })
        .map(|(id, _)| id.clone())
        .collect()
}

async fn refresh_idle_slot(
    tx: &mut ManifestTx<'_>,
    base_repo: &Path,
    slot_id: &SlotId,
    path: &Path,
    request: &LeaseRequest,
    fetched: &ResolvedBase,
) -> Result<LeaseResult, PoolError> {
    tx.quarantine_on_err(
        verify_pool_worktree_ownership(tx.layout, base_repo, path, slot_id).await,
        slot_id,
    )?;
    tx.manifest
        .slot_mut(slot_id.as_str())?
        .transition(SlotState::Preparing, None, None);
    tx.manifest
        .bindings
        .retain(|b| b.slot_id != slot_id.as_str());
    tx.manifest
        .bindings
        .push(BindingRecord::for_lease(slot_id, request));
    tx.save()?;
    let (base_ref, base_oid) = tx
        .prepare_and_verify_slot(base_repo, slot_id, path, fetched)
        .await?;
    let tok = fresh_spawn_claim_token();
    let slot = tx.manifest.slot_mut(slot_id.as_str())?;
    slot.set_base(base_ref.clone(), base_oid);
    slot.transition(SlotState::Starting, None, Some(tok.clone()));
    tx.save()?;
    let res = LeaseResult::starting(slot_id.clone(), path.to_path_buf(), base_ref, tok);
    Ok(res.with_baseline(true, fetched.baseline()))
}
