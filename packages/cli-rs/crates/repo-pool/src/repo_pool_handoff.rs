async fn resolve_evicted_handoff_work(
    cwd: &Path,
    record: &RehydrateRecord,
) -> Result<crate::run_worktree::HandoffWork, PoolError> {
    let commit = git(
        cwd,
        &[
            "rev-parse",
            "--verify",
            &format!("{}^{{commit}}", record.head_oid),
        ],
        GIT_LOCAL_TIMEOUT,
    )
    .await
    .map_err(|_| {
        PoolError::new(
            PoolErrorCode::SnapshotCommitFailed,
            "retained snapshot unavailable",
        )
    })?;
    let base = if record.dirty_snapshot {
        git(
            cwd,
            &["rev-parse", "--verify", &format!("{}~1", record.head_oid)],
            GIT_LOCAL_TIMEOUT,
        )
        .await
        .map_err(|_| {
            PoolError::new(
                PoolErrorCode::SnapshotCommitFailed,
                "retained snapshot parent unavailable",
            )
        })?
    } else {
        commit.clone()
    };
    Ok(crate::run_worktree::HandoffWork {
        commit,
        base,
        dirty: record.dirty_snapshot,
    })
}

/// Exact sleeping checkout or its eviction snapshot. The guard prevents a
/// concurrent reclaim, return or rebind until the handoff export finishes.
pub struct RetainedHandoffSource {
    pub cwd: PathBuf,
    pub captured: Option<crate::run_worktree::HandoffWork>,
    _guard: PoolGuard,
}

pub async fn retained_handoff_source_at(
    layout: &RepoPoolLayout,
    authority: &BindingAuthority,
) -> Result<RetainedHandoffSource, PoolError> {
    validate_authority(authority)?;
    let guard = acquire_pool_guard(layout).await?;
    let manifest = load_manifest_required(layout, "pool manifest missing")?;
    let identity = canonical_repo_identity(&manifest.canonical_repo_identity)?;
    if manifest
        .bindings
        .iter()
        .any(|b| b.session_key == authority.session_key)
    {
        let index = find_exact_authority_index(&manifest, authority)?;
        let binding = &manifest.bindings[index];
        if binding.state != Some(SlotState::Retained) {
            require_retained_slot(&manifest, &binding.slot_id)?;
        }
        let slot_id = SlotId::parse(&authority.slot_id)?;
        let cwd = layout.slot_path(&slot_id)?;
        let base = registered_base_repo_for_worktree(&cwd).await?;
        verify_base_matches_identity(&base, &identity).await?;
        verify_pool_worktree_ownership(layout, &base, &cwd, &slot_id).await?;
        return Ok(RetainedHandoffSource {
            cwd,
            captured: None,
            _guard: guard,
        });
    }
    // Eviction preserves dirty work as a pinned commit. Export it directly
    // from the recorded parent without creating a new lease or substituting
    // the current main checkout for the sleeping session's work.
    let record = load_rehydrate_records(layout)?
        .into_iter()
        .find(|record| {
            record.session_key == authority.session_key
                && record.instance_id == authority.instance_id
                && record.run_id == authority.run_id
                && record.execution_key == authority.execution_key
                && record.slot_id == authority.slot_id
        })
        .ok_or_else(|| {
            PoolError::new(
                PoolErrorCode::InvalidBinding,
                "exact retained handoff record missing",
            )
        })?;
    let cwd = manifest
        .base_repo_path
        .as_deref()
        .map(PathBuf::from)
        .ok_or_else(|| PoolError::new(PoolErrorCode::InvalidBinding, "pool parent missing"))?;
    verify_base_matches_identity(&cwd, &identity).await?;
    let work = resolve_evicted_handoff_work(&cwd, &record).await?;
    Ok(RetainedHandoffSource {
        cwd,
        captured: Some(work),
        _guard: guard,
    })
}

/// Every checkout (active, retained, or evicted snapshot) held by a Run or its
/// session across all repo pools on this machine. The pool guard stays held
/// until the caller finishes capturing the bundle.
pub struct RetainedSessionHandoffSource {
    pub canonical_repo_identity: String,
    pub cwd: PathBuf,
    pub captured: Option<crate::run_worktree::HandoffWork>,
    _guard: PoolGuard,
}

const HANDOFF_POOL_SCAN_LOCK_TIMEOUT: Duration = Duration::from_secs(15);

/// Lock-free peek over atomically replaced pool files so scanning all pools
/// skips unrelated repositories without contending on their pool locks.
fn pool_may_hold_session_handoff(
    layout: &RepoPoolLayout,
    run_id: Option<&str>,
    session_key: Option<&str>,
) -> bool {
    let matches = |candidate_run: &str, candidate_session: &str| {
        run_id.is_some_and(|id| candidate_run == id)
            || session_key.is_some_and(|key| candidate_session == key)
    };
    let binding_match = match load_manifest_at(layout.pool_root()) {
        Ok(Some(manifest)) => manifest
            .bindings
            .iter()
            .any(|binding| matches(&binding.run_id, &binding.session_key)),
        Ok(None) => return false,
        Err(_) => return true,
    };
    if binding_match {
        return true;
    }
    match load_rehydrate_records(layout) {
        Ok(records) => records
            .iter()
            .any(|record| matches(&record.run_id, &record.session_key)),
        Err(_) => true,
    }
}

/// Deterministically ordered candidate pools under `pools_root` whose manifest
/// or rehydrate records may hold checkouts for `run_id` or `session_key`.
/// Callers resolve each pool one at a time via
/// [`retained_handoff_source_for_session_in_pool_at`] so no task ever holds
/// more than one pool guard simultaneously.
pub fn handoff_candidate_pools_for_session_at(
    pools_root: &Path,
    run_id: Option<&str>,
    session_key: Option<&str>,
) -> Vec<RepoPoolLayout> {
    let run_id = run_id.map(str::trim).filter(|value| !value.is_empty());
    let session_key = session_key.map(str::trim).filter(|value| !value.is_empty());
    if run_id.is_none() && session_key.is_none() {
        return Vec::new();
    }
    pool_layouts_at(pools_root)
        .into_iter()
        .filter(|layout| pool_may_hold_session_handoff(layout, run_id, session_key))
        .collect()
}

/// Resolve one pool's active, retained, or evicted-snapshot checkout for
/// `run_id` or `session_key`, holding only that single pool's guard until the
/// returned [`RetainedSessionHandoffSource`] is dropped. Returns `None` if the
/// pool has no matching checkout or cannot be locked within the scan budget.
pub async fn retained_handoff_source_for_session_in_pool_at(
    layout: &RepoPoolLayout,
    run_id: Option<&str>,
    session_key: Option<&str>,
) -> Option<RetainedSessionHandoffSource> {
    let run_id = run_id.map(str::trim).filter(|value| !value.is_empty());
    let session_key = session_key.map(str::trim).filter(|value| !value.is_empty());
    if run_id.is_none() && session_key.is_none() {
        return None;
    }
    let matches = |candidate_run: &str, candidate_session: &str| {
        run_id.is_some_and(|id| candidate_run == id)
            || session_key.is_some_and(|key| candidate_session == key)
    };
    let guard =
        acquire_pool_guard_with_timeout(layout, HANDOFF_POOL_SCAN_LOCK_TIMEOUT)
            .await
            .ok()?;
    let manifest = load_for_update(layout).ok().flatten()?;
    let identity = canonical_repo_identity(&manifest.canonical_repo_identity).ok()?;
    // Prefer an exact Run binding over an older session binding in the same pool.
    let binding = manifest
        .bindings
        .iter()
        .find(|b| run_id.is_some_and(|id| b.run_id == id))
        .or_else(|| {
            manifest
                .bindings
                .iter()
                .find(|b| session_key.is_some_and(|key| b.session_key == key))
        });
    if let Some(binding) = binding {
        let slot_id = SlotId::parse(&binding.slot_id).ok()?;
        let cwd = layout.slot_path(&slot_id).ok()?;
        if !is_formal_linked_worktree(&cwd) {
            return None;
        }
        return Some(RetainedSessionHandoffSource {
            canonical_repo_identity: identity.as_str().to_string(),
            cwd,
            captured: None,
            _guard: guard,
        });
    }
    // Check evicted rehydrate records if the slot was already reclaimed.
    let records = load_rehydrate_records(layout).ok()?;
    let record = records
        .into_iter()
        .rev()
        .find(|record| matches(&record.run_id, &record.session_key))?;
    let cwd = manifest.base_repo_path.as_deref().map(PathBuf::from)?;
    let work = resolve_evicted_handoff_work(&cwd, &record).await.ok()?;
    Some(RetainedSessionHandoffSource {
        canonical_repo_identity: identity.as_str().to_string(),
        cwd,
        captured: Some(work),
        _guard: guard,
    })
}
