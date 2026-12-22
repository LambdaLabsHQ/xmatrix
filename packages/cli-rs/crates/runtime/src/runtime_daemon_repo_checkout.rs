// --- repository checkouts a running Agent asks for (`xmatrix repo checkout`) ---
//
// A Run summoned without `repo:` starts in its xMatrix-managed working
// directory and decides itself when its work needs a repository, and which.
// It then asks its daemon for a checkout: a slot of the same repo-key pool a
// `repo:` launch leases, bound to the Run's session (repo_pool_checkout.rs).
// The fetch is authorized by the Space's GitHub connection exactly like a
// `repo:` launch's: a repository the Space cannot mint for is refused.

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DaemonRepoCheckoutPayload {
    repository: String,
}

const REPO_CHECKOUT_TOKEN_TIMEOUT: Duration = Duration::from_secs(30);
const REPO_CHECKOUT_SERVER_TIMEOUT: Duration = Duration::from_secs(240);
const REPO_CHECKOUT_SLOW_LOG_THRESHOLD: Duration = Duration::from_secs(5);

type SessionRepoCheckoutGates =
    Mutex<HashMap<(String, String), std::sync::Weak<AsyncMutex<()>>>>;

/// One checkout at a time per `(session_key, canonical_repo)`: two concurrent
/// requests of one session for one repository must not both find it unbound and
/// lease twice, while unrelated repositories or sessions proceed concurrently.
fn session_repo_checkout_gate(session_key: &str, canonical_repo: &str) -> Arc<AsyncMutex<()>> {
    static GATES: std::sync::OnceLock<SessionRepoCheckoutGates> = std::sync::OnceLock::new();
    let registry = GATES.get_or_init(|| Mutex::new(HashMap::new()));
    let mut gates = registry
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    gates.retain(|_, gate| gate.strong_count() > 0);
    let key = (session_key.to_string(), canonical_repo.to_string());
    if let Some(gate) = gates.get(&key).and_then(std::sync::Weak::upgrade) {
        return gate;
    }
    let gate = Arc::new(AsyncMutex::new(()));
    gates.insert(key, Arc::downgrade(&gate));
    gate
}

fn set_checkout_stage(stage: &Mutex<&'static str>, next: &'static str) {
    *stage
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner) = next;
}

fn current_checkout_stage(stage: &Mutex<&'static str>) -> &'static str {
    *stage
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

async fn serve_repo_checkout(
    broker: &DaemonRequestBroker,
    context: &DaemonRequestAgentContext,
    payload: DaemonRepoCheckoutPayload,
) -> error::Result<String> {
    let started = Instant::now();
    let stage = Arc::new(Mutex::new("validating checkout request"));
    let repo_label = payload.repository.trim().to_string();
    let run_label = context.run_id.as_deref().unwrap_or("unknown");
    let result = tokio::time::timeout(
        REPO_CHECKOUT_SERVER_TIMEOUT,
        serve_repo_checkout_inner(broker, context, payload, &stage),
    )
    .await;
    match result {
        Ok(Ok(body)) => {
            let elapsed = started.elapsed();
            if elapsed >= REPO_CHECKOUT_SLOW_LOG_THRESHOLD {
                eprintln!(
                    "{} repo checkout {repo_label} for run {run_label} completed in {:.1}s",
                    "○".cyan().bold(),
                    elapsed.as_secs_f64()
                );
            }
            Ok(body)
        }
        Ok(Err(error)) => {
            let failed_stage = current_checkout_stage(&stage);
            append_daemon_registry_audit(&format!(
                "repo_checkout_failed run={run_label} repo={repo_label} stage={failed_stage:?} elapsed_ms={} error={error}",
                started.elapsed().as_millis()
            ));
            eprintln!(
                "{} repo checkout {repo_label} for run {run_label} failed during {failed_stage} ({:.1}s): {error}",
                "⚠".yellow().bold(),
                started.elapsed().as_secs_f64()
            );
            Err(error)
        }
        Err(_) => {
            let stuck_stage = current_checkout_stage(&stage);
            let message = format!(
                "{repo_label} checkout timed out after {}s during {stuck_stage}",
                REPO_CHECKOUT_SERVER_TIMEOUT.as_secs()
            );
            append_daemon_registry_audit(&format!(
                "repo_checkout_timeout run={run_label} repo={repo_label} stage={stuck_stage:?} timeout_secs={}",
                REPO_CHECKOUT_SERVER_TIMEOUT.as_secs()
            ));
            eprintln!("{} {message} (run {run_label})", "⚠".yellow().bold());
            Err(CliError::Launch(message))
        }
    }
}

async fn serve_repo_checkout_inner(
    broker: &DaemonRequestBroker,
    context: &DaemonRequestAgentContext,
    payload: DaemonRepoCheckoutPayload,
    stage: &Mutex<&'static str>,
) -> error::Result<String> {
    let (Some(run_id), Some(execution_key)) =
        (context.run_id.as_deref(), context.execution_key.as_deref())
    else {
        return Err(CliError::Launch(
            "only an Agent Run started by this machine's daemon can check out a repository".into(),
        ));
    };
    set_checkout_stage(stage, "reading daemon run registry");
    let (instance_id, session_key) = broker
        .run_registry
        .lock()
        .await
        .values()
        .find(|child| {
            child.run_id.as_deref() == Some(run_id)
                && child.execution_key.as_deref() == Some(execution_key)
        })
        .and_then(|child| Some((child.instance_id.clone()?, child.resume_session_key.clone()?)))
        .ok_or_else(|| {
            CliError::Launch("this Run has no resumable session on this machine to bind a checkout to".into())
        })?;
    let repository = payload.repository.trim();
    let canonical = repo_pool::canonical_repo_identity(repository).map_err(|error| {
        CliError::Launch(format!("{repository} is not a repository reference ({error}); write owner/repo"))
    })?;
    let pools_root = repo_pool::default_repo_pools_root()
        .map_err(|error| CliError::Launch(format!("repo pool root unavailable ({error})")))?;
    let layout = repo_pool::RepoPoolLayout::for_session(
        &pools_root,
        repo_pool::repo_key_id(&canonical),
        &[session_key.as_str()],
    )
    .map_err(|error| CliError::Launch(format!("repo pool layout unavailable ({error})")))?;
    // The same grant a `repo:` launch's fetch uses: the Space's connector, or
    // for a repository that is not on GitHub, the machine's own Git login.
    set_checkout_stage(stage, "authorizing Space GitHub repository token");
    let scoped_capability = match (
        broker.git_credentials.as_ref(),
        broker.relay.as_ref(),
        broker.hub_url.as_deref(),
        github_repository_of_pool_identity(canonical.as_str()),
    ) {
        (Some(grants), Some(relay), Some(hub_url), Some(github)) => {
            let grant = DaemonGitCredentialGrantState {
                channel_id: context.channel_id.clone(),
                run_id: run_id.to_string(),
                execution_key: execution_key.to_string(),
                repository: github.clone(),
            };
            tokio::time::timeout(
                REPO_CHECKOUT_TOKEN_TIMEOUT,
                mint_repository_token_deferred(hub_url, relay, &grant),
            )
            .await
            .map_err(|_| {
                CliError::Launch(format!(
                    "timed out after {}s authorizing {github} with this Space's GitHub connector",
                    REPO_CHECKOUT_TOKEN_TIMEOUT.as_secs()
                ))
            })?
            .map_err(|error| {
                CliError::Launch(format!(
                    "this Space's GitHub connector could not authorize {github} ({error})"
                ))
            })?;
            issue_git_credential_grant(grants, grant)
        }
        _ => None,
    };
    let request = repo_pool::LeaseRequest {
        session_key,
        instance_id,
        run_id: run_id.to_string(),
        execution_key: execution_key.to_string(),
    };
    set_checkout_stage(stage, "waiting for session repository checkout lock");
    let gate = session_repo_checkout_gate(&request.session_key, canonical.as_str());
    let _gate = gate.lock().await;
    let checkout = git_credential::with_scoped_capability(scoped_capability, async {
        set_checkout_stage(stage, "preparing base repository");
        let base_repo = run_worktree::prepare_repo_pool_base(repository)
            .await
            .map_err(|error| CliError::Launch(format!("{repository} could not be fetched ({error})")))?;
        set_checkout_stage(stage, "checking out repo pool slot");
        repo_pool::checkout_for_session_at(&layout, &base_repo, canonical.as_str(), &request)
            .await
            .map_err(|error| CliError::Launch(format!("{repository} could not be checked out ({error})")))
    })
    .await?;
    // Confirm the completed checkout with Hub AFTER local git checkout succeeded
    // (covers both GitHub and non-GitHub repositories without polluting metadata on failure).
    if let (Some(relay), Some(hub_url)) = (broker.relay.as_ref(), broker.hub_url.as_deref()) {
        let reported_repo = github_repository_of_pool_identity(canonical.as_str())
            .unwrap_or_else(|| repository.to_string());
        let _ = tokio::time::timeout(
            Duration::from_secs(10),
            confirm_run_checkout(
                hub_url,
                relay,
                &context.channel_id,
                run_id,
                execution_key,
                &reported_repo,
            ),
        )
        .await;
    }
    let mut handoff_restored: Option<serde_json::Value> = None;
    let mut handoff_restore_error: Option<String> = None;
    if matches!(
        checkout.outcome,
        repo_pool::CheckoutOutcome::Created | repo_pool::CheckoutOutcome::Reused
    ) {
        set_checkout_stage(stage, "restoring inherited handoff bundle");
        match restore_inherited_handoff_into_worktree(
            &request.session_key,
            canonical.as_str(),
            &checkout.worktree_path,
        )
        .await
        {
            Ok(Some(restored)) => handoff_restored = Some(restored),
            Ok(None) => {}
            Err(error) => handoff_restore_error = Some(error),
        }
    }
    append_daemon_registry_audit(&format!(
        "repo_checkout run={run_id} repo={} slot={} outcome={} handoff_restored={}",
        canonical.as_str(),
        checkout.slot_id.as_str(),
        checkout.outcome.label(),
        handoff_restored.is_some()
    ));
    Ok(serde_json::json!({
        "repository": repository,
        "path": checkout.worktree_path.display().to_string(),
        "outcome": checkout.outcome.label(),
        "handoffRestored": handoff_restored,
        "handoffRestoreError": handoff_restore_error,
    })
    .to_string())
}

/// If this session inherited an unapplied P2P handoff bundle for `canonical_repo`,
/// restore it cleanly into `worktree_path` and mark it applied so neither a
/// second checkout nor a later nested handoff reapplies stale state.
async fn restore_inherited_handoff_into_worktree(
    session_key: &str,
    canonical_repo: &str,
    worktree_path: &Path,
) -> Result<Option<serde_json::Value>, String> {
    let Some((store_dir, mut state)) =
        runtime_handoff_p2p::load_inherited_handoff_state(session_key)
    else {
        return Ok(None);
    };
    let Some(idx) = state.workspaces.iter().position(|ws| {
        !ws.applied
            && ws
                .meta
                .canonical_repo_identity
                .eq_ignore_ascii_case(canonical_repo)
    }) else {
        return Ok(None);
    };
    let ws = state.workspaces[idx].clone();
    let bundle_path = store_dir.join(&ws.bundle_file);
    if !bundle_path.is_file() {
        return Err("inherited handoff bundle file is missing on disk".into());
    }
    let restored = run_worktree::restore_handoff_bundle(
        worktree_path,
        &bundle_path,
        ws.meta.branch.as_deref(),
        ws.meta.dirty,
    )
    .await?;
    state.workspaces[idx].applied = true;
    runtime_handoff_p2p::save_inherited_handoff_state(session_key, &state)
        .map_err(|error| format!("failed to persist applied handoff state: {error}"))?;
    let _ = std::fs::remove_file(&bundle_path);
    Ok(Some(serde_json::json!({
        "branch": restored.branch,
        "headCommit": restored.head_commit,
        "dirtyRestored": restored.dirty_restored,
        "unpushedCommits": ws.meta.unpushed_commits.len(),
        "changedFiles": ws.meta.changed_files.len(),
    })))
}

/// What happens to the checkouts a Run asked for when it ends.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum RunCheckoutsSettle {
    /// The Run ended or was stopped: its checkouts wait for its session's next Run.
    Retain,
    /// The Instance is gone: every checkout its session holds is returned.
    Abandon,
}

/// Settle the checkouts beyond the launch slot (`launch_slot`) that this Run
/// (or, on abandon, its session) holds. The launch slot keeps its own typed
/// path. Returns how many were settled; the first failure is returned after
/// the rest were tried.
async fn settle_run_checkouts(
    run_id: Option<&str>,
    session_key: Option<&str>,
    launch_slot: Option<&str>,
    settle: RunCheckoutsSettle,
) -> error::Result<usize> {
    let Ok(pools_root) = repo_pool::default_repo_pools_root() else {
        return Ok(0);
    };
    let held = repo_pool::bindings_where_at(&pools_root, |authority| {
        Some(authority.slot_id.as_str()) != launch_slot
            && match settle {
                RunCheckoutsSettle::Retain => Some(authority.run_id.as_str()) == run_id,
                RunCheckoutsSettle::Abandon => {
                    Some(authority.session_key.as_str()) == session_key
                        || Some(authority.run_id.as_str()) == run_id
                }
            }
    })
    .await;
    let mut first_error = None;
    let mut count = held.len();
    for (layout, authority) in held {
        // Its Run has stopped by now, so a Leased checkout is retained first:
        // a return consumes only a retained binding (the stop evidence).
        let retained = repo_pool::retain_exited_at(&layout, &repo_pool::LeaseRequest {
            session_key: authority.session_key.clone(),
            instance_id: authority.instance_id.clone(),
            run_id: authority.run_id.clone(),
            execution_key: authority.execution_key.clone(),
        })
        .await
        .map(|_| ());
        let result = match (settle, retained) {
            (RunCheckoutsSettle::Abandon, Ok(())) => {
                repo_pool::return_retained_authority_without_base_at(&layout, &authority).await
            }
            (_, retained) => retained,
        };
        if let Err(error) = result {
            append_daemon_registry_audit(&format!(
                "repo_checkout_settle_failed slot={} settle={settle:?} error={error}",
                authority.slot_id
            ));
            first_error.get_or_insert(error);
        }
    }
    if settle == RunCheckoutsSettle::Abandon {
        let pruned = repo_pool::prune_rehydrate_records_where_at(&pools_root, |record| {
            Some(record.slot_id.as_str()) != launch_slot
                && (Some(record.session_key.as_str()) == session_key
                    || Some(record.run_id.as_str()) == run_id)
        })
        .await;
        count += pruned;
    }
    match first_error {
        Some(error) => Err(CliError::Launch(format!("repo checkout could not be settled ({error})"))),
        None => Ok(count),
    }
}
