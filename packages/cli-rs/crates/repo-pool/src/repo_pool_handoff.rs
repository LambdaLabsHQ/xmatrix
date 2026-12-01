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
    let manifest = load_for_update(layout)?
        .ok_or_else(|| PoolError::new(PoolErrorCode::ManifestCorrupt, "pool manifest missing"))?;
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
    let commit = git(
        &cwd,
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
            &cwd,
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
    Ok(RetainedHandoffSource {
        cwd,
        captured: Some(crate::run_worktree::HandoffWork {
            commit,
            base,
            dirty: record.dirty_snapshot,
        }),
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

/// Scan every pool under `pools_root` for checkouts held by `run_id` or
/// `session_key` (including `xmatrix repo checkout` slots and evicted
/// snapshots). Pools that cannot be locked or read are skipped so one broken
/// pool never blocks exporting the rest.
pub async fn retained_handoff_sources_for_session_at(
    pools_root: &Path,
    run_id: Option<&str>,
    session_key: Option<&str>,
) -> Vec<RetainedSessionHandoffSource> {
    let run_id = run_id.map(str::trim).filter(|value| !value.is_empty());
    let session_key = session_key.map(str::trim).filter(|value| !value.is_empty());
    if run_id.is_none() && session_key.is_none() {
        return Vec::new();
    }
    let matches = |candidate_run: &str, candidate_session: &str| {
        run_id.is_some_and(|id| candidate_run == id)
            || session_key.is_some_and(|key| candidate_session == key)
    };
    let mut found = Vec::new();
    for layout in pool_layouts_at(pools_root) {
        let Ok(guard) = acquire_pool_guard(&layout).await else {
            continue;
        };
        let Ok(Some(manifest)) = load_for_update(&layout) else {
            continue;
        };
        let Ok(identity) = canonical_repo_identity(&manifest.canonical_repo_identity) else {
            continue;
        };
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
            let Ok(slot_id) = SlotId::parse(&binding.slot_id) else {
                continue;
            };
            let Ok(cwd) = layout.slot_path(&slot_id) else {
                continue;
            };
            if !is_formal_linked_worktree(&cwd) {
                continue;
            }
            found.push(RetainedSessionHandoffSource {
                canonical_repo_identity: identity.as_str().to_string(),
                cwd,
                captured: None,
                _guard: guard,
            });
            continue;
        }
        // Check evicted rehydrate records if the slot was already reclaimed.
        let Ok(records) = load_rehydrate_records(&layout) else {
            continue;
        };
        let Some(record) = records
            .into_iter()
            .rev()
            .find(|record| matches(&record.run_id, &record.session_key))
        else {
            continue;
        };
        let Some(cwd) = manifest.base_repo_path.as_deref().map(PathBuf::from) else {
            continue;
        };
        let Ok(commit) = git(
            &cwd,
            &["rev-parse", "--verify", &format!("{}^{{commit}}", record.head_oid)],
            GIT_LOCAL_TIMEOUT,
        )
        .await
        else {
            continue;
        };
        let base = if record.dirty_snapshot {
            let Ok(parent) = git(
                &cwd,
                &["rev-parse", "--verify", &format!("{}~1", record.head_oid)],
                GIT_LOCAL_TIMEOUT,
            )
            .await
            else {
                continue;
            };
            parent
        } else {
            commit.clone()
        };
        found.push(RetainedSessionHandoffSource {
            canonical_repo_identity: identity.as_str().to_string(),
            cwd,
            captured: Some(crate::run_worktree::HandoffWork {
                commit,
                base,
                dirty: record.dirty_snapshot,
            }),
            _guard: guard,
        });
    }
    found
}
