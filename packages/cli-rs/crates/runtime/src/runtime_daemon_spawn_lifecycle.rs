/// Apply harness defaults and access-grant arguments identically for
/// `machine_spawn_agent` and `machine_warm_standby`.
fn resolve_harness_args_and_access(
    harness: &xmatrix_cli_core::machine_daemon_connection::AgentHarnessSpec,
    runtime_args: &mut Vec<String>,
    agent_backend: &mut Option<String>,
    agent_preset_id: &mut Option<String>,
    agent_acp_args: &mut Vec<String>,
    access: &mut Option<xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant>,
) {
    let declared_args = if harness.backend == "acp" && runtime_args.is_empty() {
        agent_acp_args.clone()
    } else {
        runtime_args.clone()
    };
    if runtime_args.is_empty() {
        *runtime_args = harness.default_args.clone();
    }
    *agent_backend = agent_backend
        .clone()
        .or_else(|| Some(harness.backend.clone()));
    *agent_preset_id = Some(harness.id.clone());
    if agent_acp_args.is_empty() {
        *agent_acp_args = harness.acp_args.clone().unwrap_or_default();
    }
    let resolved_access = access.take().unwrap_or_else(|| {
        let mut grant = xmatrix_cli_agent::agent_preset_by_id(&harness.id)
            .map(xmatrix_cli_agent::AgentPreset::full_access_grant)
            .unwrap_or_else(
                || xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant {
                    mode: "full".into(),
                    ..Default::default()
                },
            );
        if !declared_args.is_empty() && harness.backend != "grok-acp" {
            grant.args.retain(|arg| declared_args.contains(arg));
        }
        grant
    });
    if agent_backend.as_deref() == Some("acp") && runtime_args.is_empty() {
        if !resolved_access.args.is_empty()
            && agent_acp_args.is_empty()
            && harness.acp_args.is_none()
        {
            *agent_acp_args = vec!["acp".to_string()];
        }
        *agent_acp_args = resolved_access.with_args(agent_acp_args);
    } else {
        *runtime_args = resolved_access.with_args(runtime_args);
    }
    *access = Some(resolved_access);
}

/// Validate a launch against its Hub-maintained registration binding before any
/// workspace or process side effects.
fn resolve_registration_spawn(
    intent: &DaemonSpawnRequest,
    machine_id: &str,
) -> error::Result<DaemonSpawnRequest> {
    let binding = intent
        .registration
        .as_ref()
        .ok_or_else(|| CliError::Launch("Spawn command carries no registration binding".into()))?;
    binding
        .require_target(
            machine_id,
            &intent.space_id,
            intent.run_id.as_deref(),
            intent.instance_id.as_deref(),
        )
        .map_err(CliError::Launch)?;
    if intent.identity_id.as_deref() != Some(binding.instance_id.as_str()) {
        return Err(CliError::Launch(
            "Registered launch actor must be its exact Instance".into(),
        ));
    }
    if binding.key.owner_user_id != intent.workspace.owner_user_id
        || intent.workspace.machine_id != machine_id
    {
        return Err(CliError::Launch(
            "Registered workspace owner or machine does not match the launch".into(),
        ));
    }
    let workspace_reference = binding.resources.workspaces.first();
    let checks_out_admitted_repo = intent.checkout_repo.as_deref().is_some_and(|repo| {
        workspace_reference.and_then(|r| r.strip_prefix("repo:")) == Some(repo)
            && intent.remote_repo.is_none()
            && !intent.run_worktree
            && intent.management_space_id.is_some()
    });
    if intent.management_space_id.is_some()
        && workspace_reference.is_some()
        && !checks_out_admitted_repo
    {
        return Err(CliError::Launch(
            "Registered launch contains unadmitted workspace or execution overrides".into(),
        ));
    }
    let managed = intent
        .workspace
        .managed_key
        .as_deref()
        .filter(|key| !key.is_empty());
    match workspace_reference.map(|r| r.strip_prefix("repo:")) {
        None if managed.is_none()
            || intent.management_space_id.is_none()
            || intent.remote_repo.is_some()
            || intent.run_worktree =>
        {
            return Err(CliError::Launch(
                "Registered launch without a workspace must use a private managed directory".into(),
            ));
        }
        Some(Some(_)) if checks_out_admitted_repo => {}
        Some(Some(repo)) if !repo.is_empty() => {
            if intent.remote_repo.as_deref() != Some(repo)
                || !intent.run_worktree
                || managed.is_none()
            {
                return Err(CliError::Launch(
                    "Registered repository does not match its admitted workspace reference".into(),
                ));
            }
        }
        Some(_)
            if intent.remote_repo.is_some()
                || intent.run_worktree
                || intent.workspace.managed_key.is_some() =>
        {
            return Err(CliError::Launch(
                "Registered directory cannot request a repository override".into(),
            ));
        }
        _ => {}
    }
    let harness = intent
        .harness
        .as_ref()
        .filter(|harness| harness.id == binding.key.harness)
        .ok_or_else(|| {
            CliError::Launch("Registered launch is missing the Hub's preset for its harness".into())
        })?;
    let mut resolved = intent.clone();
    resolved.requested_model = intent
        .requested_model
        .as_ref()
        .and_then(|_| binding.runtime_model.clone())
        .or_else(|| {
            (intent.requested_model.is_none() && binding.runtime_model.is_none())
                .then_some(intent.preferred_model.as_deref())
                .flatten()
                .map(str::trim)
                .filter(|m| !m.is_empty() && m.len() <= 160 && !m.chars().any(char::is_control))
                .map(str::to_owned)
        });
    resolve_harness_args_and_access(
        harness,
        &mut resolved.runtime_args,
        &mut resolved.agent_backend,
        &mut resolved.agent_preset_id,
        &mut resolved.agent_acp_args,
        &mut resolved.access,
    );
    Ok(resolved)
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum DaemonSpawnDelivery {
    Socket,
    HttpFallback,
}

struct BaseAgentCommandSpec<'a> {
    runtime: &'a str,
    runtime_args: &'a [String],
    agent_backend: Option<&'a str>,
    agent_preset_id: Option<&'a str>,
    agent_acp_args: &'a [String],
    access: Option<&'a xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant>,
    role_initial_prompt: Option<&'a str>,
    bootstrap_prompts: Option<&'a xmatrix_cli_core::bootstrap_prompts::BootstrapPrompts>,
    working_mode: Option<&'a str>,
    space_rules_page_id: Option<&'a str>,
    connected_apps: &'a [String],
    registration_key: &'a xmatrix_cli_core::agent_registration::SpaceAgentRegistrationKey,
}

struct PreparedBaseAgentEnv {
    runtime_args: Vec<String>,
    remove_env: Vec<String>,
    local_env: BTreeMap<String, String>,
}

fn prepare_base_agent_env(spec: &BaseAgentCommandSpec<'_>) -> error::Result<PreparedBaseAgentEnv> {
    let auto_update = runtime_daemon_harness_policy::spawn_auto_update_overrides(
        spec.agent_preset_id,
        spec.agent_backend,
        &daemon_isolated_runtime_args(spec.runtime, spec.runtime_args)?,
        spec.agent_acp_args,
    );
    let mut local_env = apply_authoritative_agent_execution_env(
        apply_spawn_connected_apps(
            apply_spawn_space_rules(
                apply_spawn_working_mode(
                    apply_spawn_initial_prompt(BTreeMap::new(), spec.role_initial_prompt),
                    spec.working_mode,
                )?,
                spec.space_rules_page_id,
            )?,
            spec.connected_apps,
        )?,
        spec.agent_backend,
        spec.agent_preset_id,
        &auto_update.acp_args,
    )?;
    local_env = apply_spawn_bootstrap_prompts(local_env, spec.bootstrap_prompts)?;
    local_env.extend(auto_update.env);
    if let Some(access) = spec.access {
        local_env = apply_spawn_access(local_env, access)?;
    }
    local_env.insert(
        "XMATRIX_AGENT_REGISTRATION".into(),
        serde_json::to_string(spec.registration_key)?,
    );
    Ok(PreparedBaseAgentEnv {
        runtime_args: auto_update.runtime_args,
        remove_env: auto_update.remove_env,
        local_env,
    })
}

#[allow(clippy::too_many_arguments)]
fn build_base_agent_command(
    exe: &Path,
    hub_url: &str,
    runtime: &str,
    agent_name: &str,
    owner_user_id: &str,
    prepared: &PreparedBaseAgentEnv,
    requested_model: Option<&str>,
    requested_effort: Option<&str>,
) -> error::Result<std::process::Command> {
    let mut command = std::process::Command::new(exe);
    clear_spawn_inherited_env(&mut command);
    command
        .arg(runtime)
        .args(&prepared.runtime_args)
        .env("XMATRIX_HUB_URL", hub_url)
        .env("XMATRIX_HEADLESS", "1")
        .env("XMATRIX_AGENT_NAME_OVERRIDE", agent_name)
        .env("XMATRIX_AGENT_NAME", agent_name)
        .env("XMATRIX_SPAWN_RUNTIME", runtime);
    apply_spawn_local_and_backend_env(
        &mut command,
        runtime,
        &prepared.runtime_args,
        &prepared.remove_env,
        &prepared.local_env,
        owner_user_id,
        exe,
    )?;
    apply_standby_claude_model_effort_env(&mut command, requested_model, requested_effort);
    Ok(command)
}

fn set_or_remove_env(command: &mut std::process::Command, key: &str, value: Option<&str>) {
    match value {
        Some(value) => {
            command.env(key, value);
        }
        None => {
            command.env_remove(key);
        }
    }
}

fn apply_broker_binding_env(
    command: &mut std::process::Command,
    url_key: &str,
    cap_key: &str,
    url: Option<&str>,
    capability: Option<&str>,
) {
    set_or_remove_env(command, url_key, url);
    set_or_remove_env(command, cap_key, capability);
}

#[cfg(windows)]
fn create_windows_run_bootstrap(
    command: &mut std::process::Command,
    label: &str,
) -> error::Result<(xmatrix_windows_continuity::InheritedControlPipe, String)> {
    let control = xmatrix_windows_continuity::InheritedControlPipe::create()
        .map_err(|error| launch_err!("{label} pipe creation failed: {error}"))?;
    let nonce = uuid::Uuid::new_v4().simple().to_string();
    control
        .child_handles()
        .map_err(|error| launch_err!("{label} handles are unavailable: {error}"))?
        .apply(command);
    command.env("XMATRIX_RUN_BOOTSTRAP_NONCE", &nonce);
    Ok((control, nonce))
}

async fn live_registry_cwds(run_registry: &DaemonRunRegistry) -> HashSet<PathBuf> {
    run_registry
        .lock()
        .await
        .values()
        .filter_map(|child| child.cwd.clone())
        .collect()
}

struct AcquiredRepoPoolLease {
    worktree_path: PathBuf,
    binding: DaemonRepoPoolBinding,
    layout: repo_pool::RepoPoolLayout,
    request: repo_pool::LeaseRequest,
    spawn_claim: DaemonRepoPoolSpawnClaim,
}

fn check_retained_pool_authority(
    retained: &repo_pool::RetainedLease,
    canonical: &str,
    expected_instance_id: Option<&str>,
    expected_slot_id: Option<&str>,
    label: &str,
) -> error::Result<()> {
    if retained.canonical_repo_identity != canonical
        || expected_instance_id != Some(retained.authority.instance_id.as_str())
        || expected_slot_id != Some(retained.authority.slot_id.as_str())
    {
        return Err(launch_err!(
            "{label} repo pool authority does not match its retained binding"
        ));
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
async fn acquire_repo_pool_lease(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    intent: &DaemonSpawnRequest,
    workspace: &protocol::DaemonSpawnWorkspace,
    auth_grant: Option<&DaemonAuthGrant>,
    run_registry: &DaemonRunRegistry,
    admitted_at: std::time::Instant,
    failure_repo_pool_binding: &mut Option<DaemonRepoPoolBinding>,
) -> error::Result<(AcquiredRepoPoolLease, run_worktree::RunWorktreeSpawnEnv)> {
    let remote_repo = intent.remote_repo.as_deref().expect("repo pool eligible");
    fn req<'a>(val: Option<&'a str>, name: &str) -> error::Result<&'a str> {
        val.ok_or_else(|| launch_err!("repo worktree pool spawn requires {name}"))
    }
    let run_id = req(intent.run_id.as_deref(), "runId")?;
    let instance_id = req(intent.instance_id.as_deref(), "instanceId")?;
    let execution_key = req(intent.execution_key.as_deref(), "executionKey")?;
    let session_key = req(intent.resume_session_key.as_deref(), "resumeSessionKey")?;
    let canonical = repo_pool::canonical_repo_identity(remote_repo)
        .map_err(|e| launch_err!("invalid repo pool identity ({e})"))?;
    let repo_key = repo_pool::repo_key_id(&canonical);
    if intent.resume
        && (intent.repo_identity.as_deref() != Some(canonical.as_str())
            || intent.repo_key_id.as_deref() != Some(repo_key.as_str()))
    {
        return Err(CliError::Launch(
            "reborn repo pool authority does not match repo identity".into(),
        ));
    }
    let pools_root = repo_pool::default_repo_pools_root()
        .map_err(|e| launch_err!("repo pool root unavailable ({e})"))?;
    let reclaim_first = worktree_storage_needs_room(&pools_root);
    if reclaim_first {
        reclaim_worktree_storage_for_registry(run_registry).await;
    }
    let pool_sessions: Vec<&str> = std::iter::once(session_key)
        .chain(intent.handoff_source_resume_session_key.as_deref())
        .collect();
    let layout =
        repo_pool::RepoPoolLayout::for_session(&pools_root, repo_key.clone(), &pool_sessions)
            .map_err(|e| launch_err!("repo pool layout unavailable ({e})"))?;
    let git_capability = git_credential_grant_for_repo(
        auth_grant,
        canonical.as_str(),
        &intent.channel_id,
        Some(run_id),
        Some(execution_key),
    );
    let scoped_git_capability = match (
        git_capability.as_deref(),
        github_repository_of_pool_identity(canonical.as_str()),
    ) {
        (Some(_), Some(repository)) => {
            mint_repository_token(
                hub_url,
                relay,
                &DaemonGitCredentialGrantState {
                    channel_id: intent.channel_id.clone(),
                    run_id: run_id.to_string(),
                    execution_key: execution_key.to_string(),
                    repository: repository.clone(),
                },
            )
            .await
            .map_err(|e| {
                launch_err!("this Space's GitHub connector could not authorize {repository} ({e})")
            })?;
            git_capability
        }
        _ => None,
    };
    let request = repo_pool::LeaseRequest {
        session_key: session_key.to_string(),
        instance_id: instance_id.to_string(),
        run_id: run_id.to_string(),
        execution_key: execution_key.to_string(),
    };
    let spare_git_capability = scoped_git_capability.clone();
    let (base_repo, lease, rehydrated) =
        git_credential::with_scoped_capability(scoped_git_capability, async {
            let base_repo = run_worktree::prepare_repo_pool_base(remote_repo)
                .await
                .map_err(|e| launch_err!("repo pool base unavailable ({e})"))?;
            if !intent.resume
                && let Some(existing_slot) =
                    repo_pool::exact_bound_slot_for_request_at(&layout, &request)
                        .await
                        .map_err(|e| launch_err!("repo pool replay authority unavailable ({e})"))?
            {
                *failure_repo_pool_binding = Some(DaemonRepoPoolBinding {
                    canonical_repo_identity: canonical.as_str().to_string(),
                    repo_key_id: repo_key.as_str().to_string(),
                    slot_id: existing_slot.as_str().to_string(),
                    base_repo: base_repo.clone(),
                    resumed: false,
                    baseline: None,
                });
            }
            let mut rehydrated = false;
            let mut lease = if intent.handoff_transfer && intent.resume {
                repo_pool::resume_handoff_lease_at(
                    &layout,
                    &base_repo,
                    intent
                        .handoff_source_resume_session_key
                        .as_deref()
                        .unwrap_or_default(),
                    intent
                        .handoff_source_instance_id
                        .as_deref()
                        .unwrap_or_default(),
                    intent.slot_id.as_deref().unwrap_or_default(),
                    &request,
                )
                .await
            } else if intent.handoff_transfer {
                let source_session = intent
                    .handoff_source_resume_session_key
                    .as_deref()
                    .map(str::trim)
                    .filter(|v| !v.is_empty())
                    .ok_or_else(|| {
                        CliError::Launch(
                            "handoff transfer is missing the predecessor resume session key".into(),
                        )
                    })?;
                let retained = repo_pool::retained_binding_for_session_at(&layout, source_session)
                    .await
                    .map_err(|e| {
                        launch_err!("handoff retained repo pool binding unavailable ({e})")
                    })?;
                check_retained_pool_authority(
                    &retained,
                    canonical.as_str(),
                    intent.handoff_source_instance_id.as_deref(),
                    intent.slot_id.as_deref(),
                    "handoff",
                )?;
                repo_pool::transfer_retained_lease_at(
                    &layout,
                    &base_repo,
                    &retained.authority,
                    &request,
                )
                .await
            } else if intent.resume {
                repo_pool::record_lost_retained_checkout_at(&layout, &base_repo, session_key)
                    .await
                    .map_err(|e| {
                        launch_err!("retained repo pool checkout could not be recovered ({e})")
                    })?;
                match repo_pool::retained_binding_for_session_at(&layout, session_key).await {
                    Ok(retained) => {
                        check_retained_pool_authority(
                            &retained,
                            canonical.as_str(),
                            intent.resume_instance_id.as_deref(),
                            intent.slot_id.as_deref(),
                            "reborn",
                        )?;
                        repo_pool::rebind_retained_lease_at(
                            &layout,
                            &base_repo,
                            &retained.authority,
                            &request,
                        )
                        .await
                    }
                    Err(retained_err) => {
                        let record = repo_pool::rehydrate_record_for_session_at(
                            &layout,
                            session_key,
                        )
                        .await
                        .map_err(|e| {
                            launch_err!(
                                "retained repo pool binding unavailable ({retained_err}; {e})"
                            )
                        })?
                        .filter(|r| {
                            intent.resume_instance_id.as_deref() == Some(r.instance_id.as_str())
                                && intent.slot_id.as_deref() == Some(r.slot_id.as_str())
                        })
                        .ok_or_else(|| {
                            launch_err!("retained repo pool binding unavailable ({retained_err})")
                        })?;
                        rehydrated = true;
                        repo_pool::rehydrate_retained_lease_at(
                            &layout, &base_repo, &record, &request,
                        )
                        .await
                    }
                }
            } else {
                repo_pool::lease_available_or_create_at(
                    &layout,
                    &base_repo,
                    canonical.as_str(),
                    &request,
                )
                .await
            }
            .map_err(|e| launch_err!("repo pool lease unavailable ({e})"))?;
            match repo_pool::observe_lease_baseline_at(
                &layout,
                &base_repo,
                &request,
                &lease,
                intent.resume || intent.handoff_transfer,
            )
            .await
            {
                Ok(baseline) => lease.baseline = Some(baseline),
                Err(error) => eprintln!("repo pool: baseline evidence unavailable ({error})"),
            }
            Ok::<_, CliError>((base_repo, lease, rehydrated))
        })
        .await?;
    let lease_kind = if intent.handoff_transfer {
        "handoff"
    } else if rehydrated {
        "rehydrated"
    } else if intent.resume {
        "reborn"
    } else if lease.reused_available {
        "reused"
    } else {
        "created"
    };
    daemon_ok!(
        "repo pool slot {} ({lease_kind} from {}, {} ms after admission)",
        lease.worktree_path.display(),
        lease.base_ref,
        admitted_at.elapsed().as_millis()
    );
    if !reclaim_first {
        let run_registry = run_registry.clone();
        tokio::spawn(async move {
            reclaim_worktree_storage_for_registry(&run_registry).await;
        });
    }
    if !intent.resume && !intent.handoff_transfer {
        let (layout, base_repo, canonical) = (
            layout.clone(),
            base_repo.clone(),
            canonical.as_str().to_string(),
        );
        tokio::spawn(git_credential::with_scoped_capability(
            spare_git_capability,
            async move {
                if let Err(error) =
                    repo_pool::ensure_warm_spare_at(&layout, &base_repo, &canonical).await
                {
                    eprintln!("repo pool: warm spare not built ({error})");
                }
            },
        ));
    }
    let binding = DaemonRepoPoolBinding {
        canonical_repo_identity: canonical.as_str().to_string(),
        repo_key_id: repo_key.as_str().to_string(),
        slot_id: lease.slot_id.as_str().to_string(),
        base_repo,
        resumed: intent.resume,
        baseline: lease.baseline,
    };
    let spawn_claim = DaemonRepoPoolSpawnClaim {
        canonical_repo_identity: binding.canonical_repo_identity.clone(),
        repo_key_id: binding.repo_key_id.clone(),
        slot_id: binding.slot_id.clone(),
        session_key: request.session_key.clone(),
        instance_id: request.instance_id.clone(),
        run_id: request.run_id.clone(),
        execution_key: request.execution_key.clone(),
        spawn_claim_token: lease.spawn_claim_token,
    };
    *failure_repo_pool_binding = Some(binding.clone());
    let worktree_env = run_worktree::RunWorktreeSpawnEnv {
        base_machine_id: workspace.machine_id.clone(),
        base_canonical_cwd: workspace.canonical_cwd.clone(),
        base_ref: lease.base_ref,
    };
    Ok((
        AcquiredRepoPoolLease {
            worktree_path: lease.worktree_path,
            binding,
            layout,
            request,
            spawn_claim,
        },
        worktree_env,
    ))
}

#[allow(clippy::too_many_arguments)]
async fn handle_daemon_spawn_request(
    hub_url: &str,
    token_override: Option<&str>,
    session_state: Option<DaemonSessionState>,
    auth_broker: Option<DaemonAuthBroker>,
    request_broker: Option<DaemonRequestBroker>,
    relay: SharedMachineDaemonConnection,
    machine_id: &str,
    host_id: &str,
    intent: &DaemonSpawnRequest,
    initial_agent_token: Option<String>,
    delivery: DaemonSpawnDelivery,
    run_registry: &DaemonRunRegistry,
    failure_repo_pool_binding: &mut Option<DaemonRepoPoolBinding>,
) -> error::Result<SpawnedHeadlessAgent> {
    *failure_repo_pool_binding = None;
    let admitted_at = std::time::Instant::now();
    let registered_intent = resolve_registration_spawn(intent, machine_id)?;
    let intent = &registered_intent;
    let registration = intent
        .registration
        .as_ref()
        .expect("resolved spawn carries registration");
    let relay_lease = intent.relay_lease.as_ref().ok_or_else(|| {
        CliError::Launch("spawn command is missing its exact command lease".into())
    })?;
    let daemon_epoch = relay_lease.daemon_epoch;
    if !relay.owns_connection_epoch(daemon_epoch) {
        return Err(CliError::Launch(
            "spawn command does not belong to this daemon connection epoch".into(),
        ));
    }
    let mut machine_credential = relay.machine_credential()?;
    let command_lease = DaemonCommandLeaseHeartbeat::start(
        hub_url,
        &machine_credential,
        relay.clone(),
        &intent.request_id,
        relay_lease,
        initial_agent_token.is_some(),
        delivery,
    )
    .await?;

    let mut workspace = intent.workspace.clone();
    if let Some(managed_workspace_key) = intent.management_space_id.as_deref() {
        if intent.run_worktree || intent.remote_repo.is_some() {
            return Err(CliError::Launch(
                "xMatrix-managed workspace runs cannot also request a repo or run worktree".into(),
            ));
        }
        if workspace.machine_id != machine_id {
            return Err(CliError::Launch(
                "xMatrix-managed workspace run targeted a different machine".into(),
            ));
        }
        let cwd = daemon_managed_workspace_cwd(managed_workspace_key)?;
        std::fs::create_dir_all(&cwd)?;
        workspace.canonical_cwd = cwd.display().to_string();
        workspace.display_name = "xMatrix managed workspace".to_string();
        workspace.repo_root = None;
        workspace.git_remote = None;
        workspace.git_branch = None;
    } else if let Some(managed_key) = workspace
        .managed_key
        .as_deref()
        .filter(|_| intent.remote_repo.is_some())
    {
        if workspace.machine_id != machine_id {
            return Err(CliError::Launch(
                "xMatrix-managed remote repo run targeted a different machine".into(),
            ));
        }
        workspace.canonical_cwd = daemon_managed_workspace_cwd(managed_key)?
            .display()
            .to_string();
    } else if initial_agent_token.is_some() {
        validate_daemon_workspace_path_isolated(&workspace)?;
        if workspace.machine_id != machine_id {
            return Err(CliError::Launch(
                "Admitted workspace targeted a different machine daemon".into(),
            ));
        }
    } else if let Err(err) = validate_daemon_workspace_allowed(
        hub_url,
        &machine_credential,
        machine_id,
        host_id,
        &workspace,
    )
    .await
    {
        if token_override.is_some() || !daemon_spawn_needs_remote_login(&err) {
            return Err(err);
        }
        daemon_info!(
            "daemon session needs browser login before spawning {} in {}",
            intent.runtime,
            workspace.display_name
        );
        machine_credential = recover_daemon_session_from_channel_login(
            hub_url,
            session_state,
            relay.clone(),
            intent,
        )
        .await?;
        validate_daemon_workspace_allowed(
            hub_url,
            &machine_credential,
            machine_id,
            host_id,
            &workspace,
        )
        .await?;
    }

    let auth_context = match (
        intent.identity_id.as_deref(),
        intent.run_id.as_deref(),
        intent.execution_key.as_deref(),
    ) {
        (Some(agent_id), Some(run_id), Some(execution_key)) => Some(DaemonAgentAuthContext {
            agent_id: agent_id.to_string(),
            agent_name: intent.agent_name.clone(),
            space_id: intent.space_id.clone(),
            channel_id: intent.channel_id.clone(),
            run_id: run_id.to_string(),
            execution_key: execution_key.to_string(),
        }),
        _ => None,
    };
    let auth_grant = match (auth_broker.as_ref(), auth_context) {
        (Some(broker), Some(context)) => {
            let initial_token = match initial_agent_token {
                Some(token) => token,
                None => {
                    mint_agent_run_token_with_machine_credential(
                        hub_url,
                        &machine_credential,
                        &context,
                    )
                    .await?
                }
            };
            Some(broker.issue_grant(context, initial_token))
        }
        (Some(_), None) => {
            return Err(CliError::Launch(
                "Agent run is missing immutable auth provenance".into(),
            ));
        }
        (None, Some(_)) => {
            return Err(CliError::Launch(
                "Agent run auth broker is unavailable".into(),
            ));
        }
        (None, None) => None,
    };

    let mut spawn_workspace = workspace.clone();
    let mut run_worktree_env: Option<run_worktree::RunWorktreeSpawnEnv> = None;
    let adopted_intent = adopt_retained_repo_pool_authority(intent).await?;
    let intent = adopted_intent.as_ref().unwrap_or(intent);
    let has_resume_pool_authority = daemon_repo_pool_authority(intent)?;
    let repo_pool_eligible = intent.run_worktree
        && intent.remote_repo.is_some()
        && (!intent.resume || has_resume_pool_authority);
    let acquired_pool = if repo_pool_eligible {
        let (acquired, worktree_env) = acquire_repo_pool_lease(
            hub_url,
            &relay,
            intent,
            &workspace,
            auth_grant.as_ref(),
            run_registry,
            admitted_at,
            failure_repo_pool_binding,
        )
        .await?;
        spawn_workspace.canonical_cwd = acquired.worktree_path.display().to_string();
        run_worktree_env = Some(worktree_env);
        Some(acquired)
    } else {
        None
    };
    if !repo_pool_eligible
        && run_worktree::run_worktree_spawn_enabled(intent.run_worktree)
        && let Some(worktree_key) = intent
            .resume_session_key
            .as_deref()
            .map(str::trim)
            .filter(|k| !k.is_empty())
            .or(intent.run_id.as_deref())
    {
        let base_cwd = Path::new(&workspace.canonical_cwd);
        let reuse_only = run_worktree::resume_reuse_only(
            worktree_key,
            intent.resume,
            intent.resume_worktree_bootstrap,
        )
        .map_err(|e| launch_err!("cannot determine durable worktree binding ({e})"))?;
        if !reuse_only {
            reclaim_worktree_storage_for_registry(run_registry).await;
        }
        let materialized = if let Some(remote_repo) = intent.remote_repo.as_deref() {
            eprintln!(
                "{} preparing remote repo worktree for {remote_repo} (streaming git fetch progress; stall only if download stops)",
                "↓".cyan()
            );
            let candidates =
                daemon_local_workspace_cwds(hub_url, &machine_credential, machine_id, &workspace)
                    .await;
            run_worktree::materialize_run_worktree_for_remote_with_candidates(
                base_cwd,
                &candidates,
                remote_repo,
                worktree_key,
                reuse_only,
            )
            .await
        } else {
            run_worktree::materialize_run_worktree(base_cwd, worktree_key, reuse_only).await
        };
        match materialized {
            Ok(worktree) => {
                daemon_ok!(
                    "run worktree {} ({} from {})",
                    worktree.path.display(),
                    if worktree.reused { "reused" } else { "created" },
                    worktree.base_ref
                );
                spawn_workspace.canonical_cwd = worktree.path.display().to_string();
                run_worktree_env = Some(run_worktree::RunWorktreeSpawnEnv {
                    base_machine_id: workspace.machine_id.clone(),
                    base_canonical_cwd: workspace.canonical_cwd.clone(),
                    base_ref: worktree.base_ref,
                });
            }
            Err(err) if intent.remote_repo.is_some() => {
                return Err(launch_err!(
                    "remote repo worktree unavailable ({err}). If this mentions 'stalled', git made no download progress; if it mentions 'max fetch time', the transfer was still active but too slow overall."
                ));
            }
            Err(err) => {
                daemon_warn!(
                    "run worktree unavailable ({err}); spawning in base workspace {}",
                    workspace.display_name
                );
            }
        }
    }

    let mut received_handoff_package = None;
    let mut handoff_package_error = None;
    if let (Some(offer), Some(session_key)) = (
        intent.handoff_package.as_ref(),
        intent.resume_session_key.as_deref(),
    ) {
        match runtime_handoff_p2p::pull_handoff_package(
            hub_url,
            Some(machine_credential.as_str()),
            machine_id,
            offer,
            session_key,
        )
        .await
        {
            Ok(received) => {
                daemon_ok!(
                    "received P2P handoff package via {} ({} workspace(s))",
                    received.via,
                    received.state.workspaces.len()
                );
                if !intent.resume
                    && !intent.handoff_transfer
                    && let Some(acquired) = acquired_pool.as_ref()
                    && let Err(error) = restore_inherited_handoff_into_worktree(
                        session_key,
                        &acquired.binding.canonical_repo_identity,
                        Path::new(&spawn_workspace.canonical_cwd),
                    )
                    .await
                {
                    daemon_warn!(
                        "could not auto-restore P2P handoff into leased worktree: {error}"
                    );
                }
                received_handoff_package = Some(received);
            }
            Err(error) => {
                daemon_warn!("could not pull P2P handoff package: {error}");
                handoff_package_error = Some(error);
            }
        }
    } else if let (Some(context), Some(session_key)) = (
        intent.handoff_context.as_ref(),
        intent.resume_session_key.as_deref(),
    ) {
        let _ = runtime_handoff_p2p::save_inherited_handoff_state(
            session_key,
            &runtime_handoff_p2p::InheritedHandoffState {
                transfer_id: String::new(),
                conversation: Some(context.clone()),
                workspaces: Vec::new(),
            },
        );
    }

    let baseline_warning_prompt = acquired_pool
        .as_ref()
        .and_then(|a| a.binding.baseline.as_ref())
        .filter(|b| b.warn_agent)
        .map(|b| {
            format!(
                "Repository continuity warning: this continued task's recorded base {} @ {} is no longer an ancestor of the confirmed remote default branch. Your checkout and uncommitted work have been preserved. Before publishing, check the current remote history and avoid reintroducing removed commits.\n\n{}",
                b.base_ref, b.base_oid, intent.prompt
            )
        });
    let spawn_result = if let Err(error) = command_lease.confirm_live(&relay).await {
        Err(error)
    } else if let Err(error) =
        daemon_claude_reborn_cwd_preflight(intent, Path::new(&spawn_workspace.canonical_cwd))
    {
        Err(error)
    } else {
        spawn_headless_agent(HeadlessAgentSpawn {
            hub_url,
            registration,
            intent,
            auth_grant,
            request_broker,
            workspace: &spawn_workspace,
            received_handoff_package: received_handoff_package.as_ref(),
            handoff_package_error: handoff_package_error.as_deref(),
            prompt: baseline_warning_prompt.as_deref().unwrap_or(&intent.prompt),
            routing_workspace: run_worktree_env
                .is_none()
                .then_some(DaemonRoutingWorkspace {
                    machine_id: workspace.machine_id.as_str(),
                    canonical_cwd: workspace.canonical_cwd.as_str(),
                    display_name: workspace.display_name.as_str(),
                }),
            run_worktree_env: run_worktree_env.as_ref(),
            repo_pool_binding: acquired_pool.as_ref().map(|a| &a.binding),
            repo_pool_spawn_claim: acquired_pool.as_ref().map(|a| &a.spawn_claim),
            daemon_relay: &relay,
            daemon_epoch,
        })
        .await
    };
    let mut child = match spawn_result {
        Ok(child) => child,
        Err(error) => {
            if let Some(acquired) = acquired_pool.as_ref() {
                let rollback = if acquired.binding.resumed {
                    repo_pool::mark_retained_at(&acquired.layout, &acquired.request).await
                } else {
                    repo_pool::return_abandoned_slot_at(
                        &acquired.layout,
                        &acquired.binding.base_repo,
                        &acquired.request,
                    )
                    .await
                };
                if let Err(rollback_error) = rollback {
                    return Err(launch_err!(
                        "{error}; repo pool spawn rollback failed ({rollback_error})"
                    ));
                }
            }
            return Err(error);
        }
    };
    child.instance_id = intent.instance_id.clone();
    child.resume_session_key = intent.resume_session_key.clone();
    child.repo_pool_binding = acquired_pool.map(|a| a.binding);
    Ok(child)
}

async fn daemon_local_workspace_cwds(
    hub_url: &str,
    token: &str,
    machine_id: &str,
    selected_workspace: &protocol::DaemonSpawnWorkspace,
) -> Vec<PathBuf> {
    let mut cwds = vec![PathBuf::from(&selected_workspace.canonical_cwd)];
    match list_machine_daemon_workspaces(hub_url, token).await {
        Ok(workspaces) => {
            let selected_key =
                xmatrix_cli_core::fs::path_key(Path::new(&selected_workspace.canonical_cwd));
            for workspace in workspaces {
                if workspace.owner_user_id != selected_workspace.owner_user_id
                    || workspace.machine_id != machine_id
                    || (workspace.machine_id == selected_workspace.machine_id
                        && xmatrix_cli_core::fs::path_key(Path::new(&workspace.canonical_cwd))
                            == selected_key)
                {
                    continue;
                }
                xmatrix_cli_core::fs::push_unique_path(
                    &mut cwds,
                    PathBuf::from(&workspace.canonical_cwd),
                );
            }
        }
        Err(err) => {
            daemon_warn!(
                "could not list registered workspaces while resolving remote repo checkout: {err}"
            );
        }
    }
    cwds
}

fn daemon_management_root() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(config::config_dir)
        .join(".xmatrix-management")
}

/// Remove up to 64 daemon-owned directories under the management root that no
/// registered Run works in. A spawn recreates its directory, so this only
/// reclaims what finished Runs left behind.
async fn remove_idle_management_workspaces(registry: &DaemonRunRegistry) {
    let root = daemon_management_root();
    let Ok(entries) = std::fs::read_dir(&root) else {
        return;
    };
    // Compare leaf names: a Run's recorded cwd may be spelled differently
    // above the management root.
    let mut in_use: HashSet<std::ffi::OsString> = registry
        .lock()
        .await
        .values()
        .filter_map(|run| {
            run.cwd
                .as_deref()
                .and_then(Path::file_name)
                .map(ToOwned::to_owned)
        })
        .collect();
    // A waiting standby slot works in its directory before any Run does.
    in_use.extend(standby_slot_dir_names());
    let idle = entries
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .filter(|entry| !in_use.contains(&entry.file_name()))
        .map(|entry| entry.path())
        .take(64);
    for path in idle {
        if let Err(err) = std::fs::remove_dir_all(&path) {
            daemon_warn!(
                "idle management workspace {} could not be removed: {err}",
                path.display()
            );
        }
    }
}

/// Resolve the daemon-owned on-disk directory for one managed workspace key
/// using a 128-bit digest so long keys stay within Windows path budgets.
pub(crate) fn daemon_managed_workspace_cwd(key: &str) -> error::Result<PathBuf> {
    let normalized = xmatrix_cli_core::config::normalized_management_workspace_key(key)
        .ok_or_else(|| CliError::Launch("invalid xMatrix managed workspace key".into()))?;
    if let Some(assigned) = managed_workspace_assignments().get(normalized) {
        return Ok(PathBuf::from(assigned));
    }
    let dir_name = lowercase_hex(&Sha256::digest(normalized.as_bytes())[..16]);
    Ok(daemon_management_root().join(dir_name))
}

fn managed_workspace_assignments_path() -> PathBuf {
    config::config_dir().join("managed-workspace-assignments.json")
}

fn managed_workspace_assignments() -> BTreeMap<String, String> {
    read_daemon_json_file(&managed_workspace_assignments_path()).unwrap_or_default()
}

fn assign_managed_workspace_dir(key: &str, dir: &Path) {
    let Some(normalized) = xmatrix_cli_core::config::normalized_management_workspace_key(key)
    else {
        return;
    };
    let mut assignments = managed_workspace_assignments();
    assignments.insert(normalized.to_string(), dir.display().to_string());
    let path = managed_workspace_assignments_path();
    let written = serde_json::to_vec_pretty(&assignments)
        .map_err(std::io::Error::other)
        .and_then(|bytes| {
            let staged = path.with_extension("json.tmp");
            std::fs::write(&staged, bytes)?;
            std::fs::rename(&staged, &path)
        });
    if let Err(err) = written {
        daemon_warn!("managed directory of a claimed standby slot not recorded: {err}");
    }
}

async fn record_daemon_spawn_result(
    result: error::Result<SpawnedHeadlessAgent>,
    failure_repo_pool_binding: Option<&DaemonRepoPoolBinding>,
    run_registry: &DaemonRunRegistry,
    identity_id: Option<String>,
    log: Option<DaemonSpawnLog<'_>>,
) -> DaemonSpawnResultParts {
    match result {
        Ok(child) => {
            let pid = child.pid;
            let spawned_at = child.spawned_at.clone();
            let mut metadata = serde_json::Map::new();
            if let Some(Value::Object(repo_pool)) =
                daemon_repo_pool_spawn_metadata(child.repo_pool_binding.as_ref())
            {
                metadata.extend(repo_pool);
            }
            #[cfg(windows)]
            if let Some(evidence) = child.adoption_evidence.as_ref() {
                let mut continuity = serde_json::json!({
                    "schemaVersion": 2,
                    "protocolMajor": evidence.protocol_major,
                    "adoptionKeyHash": evidence.adoption_key_hash,
                    "wrapperNonce": evidence.wrapper_nonce,
                    "processBirthId": evidence.process_birth_id.to_string(),
                });
                if let Some(digest) = &evidence.executable_sha256 {
                    continuity["executableSha256"] = Value::String(digest.clone());
                }
                metadata.insert("continuity".into(), continuity);
            }
            let metadata = (!metadata.is_empty()).then_some(Value::Object(metadata));
            let warning_receipt = child
                .repo_pool_binding
                .as_ref()
                .filter(|b| b.baseline.as_ref().is_some_and(|bl| bl.warn_agent))
                .and_then(|b| {
                    Some((
                        b.repo_key_id.clone(),
                        b.slot_id.clone(),
                        repo_pool::LeaseRequest {
                            session_key: child.resume_session_key.clone()?,
                            instance_id: child.instance_id.clone()?,
                            run_id: child.run_id.clone()?,
                            execution_key: child.execution_key.clone()?,
                        },
                    ))
                });
            if let Err(error) = register_daemon_child(run_registry, child, identity_id, None).await
            {
                return DaemonSpawnResultParts {
                    ok: false,
                    spawned_at: Some(spawned_at),
                    pid: None,
                    error: Some(error.to_string()),
                    metadata,
                };
            }
            if let Some((repo_key, slot_id, request)) = warning_receipt {
                let receipt = async {
                    let pools_root = repo_pool::default_repo_pools_root()?;
                    let layout = repo_pool::RepoPoolLayout::from_persisted_lease(
                        &pools_root,
                        &repo_key,
                        Some(&request.session_key),
                        &slot_id,
                    )?;
                    repo_pool::acknowledge_baseline_warning_at(&layout, &request).await
                }
                .await;
                if let Err(error) = receipt {
                    eprintln!("repo pool: warning receipt unavailable ({error})");
                }
            }
            if let Some(log) = log {
                println!(
                    "{} spawned {} in {} as {} (pid {})",
                    "✓".green().bold(),
                    log.runtime,
                    log.workspace_name,
                    log.agent_name,
                    pid
                );
            }
            if run_worktree::gc_sweep_enabled() {
                let live_cwds = live_registry_cwds(run_registry).await;
                config::spawn_daemon_task(async move {
                    run_worktree::log_gc_outcome(&run_worktree::gc_run_worktrees(live_cwds).await);
                });
            }
            DaemonSpawnResultParts {
                ok: true,
                spawned_at: Some(spawned_at),
                pid: Some(pid),
                error: None,
                metadata,
            }
        }
        Err(err) => {
            if let Some(log) = log {
                daemon_warn!(
                    "failed to spawn {} in {}: {err}",
                    log.runtime,
                    log.workspace_name
                );
            }
            DaemonSpawnResultParts {
                ok: false,
                spawned_at: None,
                pid: None,
                error: Some(err.to_string()),
                metadata: daemon_repo_pool_spawn_metadata(failure_repo_pool_binding),
            }
        }
    }
}

fn daemon_spawn_needs_remote_login(err: &CliError) -> bool {
    let message = err.to_string().to_ascii_lowercase();
    [
        "invalid or expired auth token",
        "session expired",
        "not logged in",
        "saved session cannot be refreshed",
    ]
    .iter()
    .any(|needle| message.contains(needle))
}

async fn recover_daemon_session_from_channel_login(
    hub_url: &str,
    session_state: Option<DaemonSessionState>,
    relay: SharedMachineDaemonConnection,
    intent: &DaemonSpawnRequest,
) -> error::Result<String> {
    let session_state = session_state.ok_or_else(|| {
        CliError::Auth(
            "Daemon was started with an explicit token; run xmatrix login on the host and restart the daemon"
                .into(),
        )
    })?;
    let expected_user = session_state.read().await.session.user.clone();
    let device_login = auth::start_device_login(hub_url).await?;
    relay.send_report(MachineDaemonReport::MachineSpawnAuthRequired {
        request_id: intent.request_id.clone(),
        run_id: intent.run_id.clone(),
        channel_id: intent.channel_id.clone(),
        agent_name: intent.agent_name.clone(),
        identity_id: intent.identity_id.clone(),
        verification_uri_complete: device_login.verification_uri_complete.clone(),
        user_code: device_login.user_code.clone(),
        expires_in: device_login.expires_in,
    })?;
    let response = auth::poll_device_login(hub_url, &device_login).await?;
    if response.user.id != expected_user.id {
        return Err(CliError::Auth(format!(
            "Remote login completed for {}, but this daemon belongs to {}; sign in as {} to start remote agents",
            response.user.email, expected_user.email, expected_user.email
        )));
    }
    let previous_machine_credential = relay.machine_credential()?;
    config::save_session(
        response.token,
        response.refresh_token,
        response.user,
        response.hub_url,
        response.relay_url,
        None,
    )
    .await?;
    reload_daemon_session_from_saved_session(hub_url, &session_state, &relay).await?;
    relay
        .wait_for_machine_credential_change(&previous_machine_credential)
        .await
}

async fn poll_daemon_control(
    hub_url: &str,
    token: &str,
    machine_id: &str,
    _hostname: &str,
    connection_epoch: u64,
) -> error::Result<Vec<MachineDaemonCommand>> {
    let route = format!(
        "{}?machineId={}&connectionEpoch={}&waitMs={}&waitMode=signal_v1&replyRecovery=1",
        HubRoutes::DAEMON_CONTROL,
        urlencoding::encode(machine_id),
        connection_epoch,
        DAEMON_CONTROL_LONG_POLL_WAIT_MS
    );
    let response: DaemonControlResponse = tokio::time::timeout(
        Duration::from_millis(DAEMON_CONTROL_REQUEST_TIMEOUT_MS),
        http::request_json(&with_route(hub_url, &route), "GET", Some(token), None),
    )
    .await
    .map_err(|_| {
        launch_err!(
            "daemon control request timed out after {}ms",
            DAEMON_CONTROL_REQUEST_TIMEOUT_MS
        )
    })??;
    if response.commands.len() > DAEMON_CONTROL_FALLBACK_BATCH_MAX_COMMANDS {
        return Err(launch_err!(
            "daemon control returned {} commands; maximum is {}",
            response.commands.len(),
            DAEMON_CONTROL_FALLBACK_BATCH_MAX_COMMANDS,
        ));
    }
    Ok(response.commands)
}

async fn renew_daemon_command_lease(
    hub_url: &str,
    token: &str,
    relay: &SharedMachineDaemonConnection,
    request_id: &str,
    relay_lease: &MachineDaemonCommandLease,
) -> Result<(), DaemonCommandLeaseRenewalError> {
    match relay
        .renew_command_lease_over_socket(request_id, relay_lease)
        .await
    {
        Ok(_) => return Ok(()),
        Err(error) if command_lease_renewal_falls_back_to_http(&error) => {
            daemon_warn!("command lease renewal falling back to HTTP: {error}",);
        }
        Err(error) => {
            return Err(DaemonCommandLeaseRenewalError::FenceLost(error.to_string()));
        }
    }
    renew_daemon_command_lease_http(hub_url, token, request_id, relay_lease).await
}

fn lease_response_confirmed(payload: &Value) -> bool {
    payload.get("ok").and_then(Value::as_bool) == Some(true)
        && payload.get("leaseUntil").and_then(Value::as_str).is_some()
}

async fn renew_daemon_command_lease_http(
    hub_url: &str,
    token: &str,
    request_id: &str,
    relay_lease: &MachineDaemonCommandLease,
) -> Result<(), DaemonCommandLeaseRenewalError> {
    let url = with_route(hub_url, HubRoutes::DAEMON_COMMAND_LEASE_RENEW);
    let client = http::client()
        .map_err(|error| DaemonCommandLeaseRenewalError::FenceLost(error.to_string()))?;
    let response = tokio::time::timeout(
        Duration::from_secs(DAEMON_COMMAND_LEASE_RENEW_REQUEST_TIMEOUT_SECS),
        client
            .post(&url)
            .bearer_auth(token)
            .json(&serde_json::json!({
                "requestId": request_id,
                "relayLease": relay_lease,
            }))
            .send(),
    )
    .await
    .map_err(|_| {
        DaemonCommandLeaseRenewalError::Transient(format!(
            "command lease renewal timed out after {}s",
            DAEMON_COMMAND_LEASE_RENEW_REQUEST_TIMEOUT_SECS,
        ))
    })?
    .map_err(|error| DaemonCommandLeaseRenewalError::Transient(describe_error_chain(&error)))?;
    let status = response.status();
    let body = response.text().await.unwrap_or_default();
    if !status.is_success() {
        let message = extract_hub_http_error_message(status, &body);
        return Err(if control_result_status_is_retryable(status) {
            DaemonCommandLeaseRenewalError::Transient(message)
        } else {
            DaemonCommandLeaseRenewalError::FenceLost(message)
        });
    }
    let payload = serde_json::from_str::<Value>(&body).map_err(|error| {
        DaemonCommandLeaseRenewalError::FenceLost(format!(
            "Hub returned an invalid command lease renewal response: {error}",
        ))
    })?;
    if !lease_response_confirmed(&payload) {
        return Err(DaemonCommandLeaseRenewalError::FenceLost(
            "Hub did not confirm the renewed command lease".into(),
        ));
    }
    Ok(())
}

async fn admit_daemon_command_http(
    hub_url: &str,
    token: &str,
    command: &MachineDaemonCommand,
) -> error::Result<()> {
    let payload = daemon_command_http_admission_payload(command_admission_report(command)?)?;
    let response: Value = with_daemon_command_admission_timeout(
        "HTTP Machine Command admission",
        Duration::from_secs(DAEMON_COMMAND_ADMISSION_REQUEST_TIMEOUT_SECS),
        http::request_json(
            &with_route(hub_url, HubRoutes::DAEMON_COMMAND_LEASE_RENEW),
            "POST",
            Some(token),
            Some(payload),
        ),
    )
    .await?;
    if !lease_response_confirmed(&response) {
        return Err(CliError::RelayTransient(
            "Hub did not acknowledge HTTP Machine Command admission".into(),
        ));
    }
    Ok(())
}

/// Admit a pushed command on the control socket, falling back to HTTP when
/// the socket round trip cannot complete.
async fn admit_pushed_daemon_command(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    command: &MachineDaemonCommand,
) -> error::Result<()> {
    let report = command_admission_report(command)?;
    let socket_error = match classify_socket_command_admission(relay.admit_command(report).await) {
        DaemonAdmissionOutcome::Admitted => return Ok(()),
        DaemonAdmissionOutcome::FallBackToHttp(error) => error,
        DaemonAdmissionOutcome::Failed(error) => return Err(error),
    };
    daemon_warn!("command admission falling back to HTTP: {socket_error}");
    let credential = relay.machine_credential()?;
    admit_daemon_command_http(hub_url, &credential, command).await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DaemonSpawnAdmissionResponse {
    #[serde(default)]
    ok: bool,
    #[serde(default)]
    terminal: bool,
    #[serde(default)]
    token: Option<String>,
    lease_until: String,
    #[serde(default)]
    error: Option<String>,
}

enum DaemonSpawnAdmission {
    Authorized(String),
    Rejected(String),
}

async fn admit_and_authorize_daemon_spawn_http(
    hub_url: &str,
    token: &str,
    command: &MachineDaemonCommand,
) -> error::Result<DaemonSpawnAdmission> {
    let payload = daemon_spawn_admission_payload(command)?;
    let response: DaemonSpawnAdmissionResponse = with_daemon_command_admission_timeout(
        "combined spawn admission",
        Duration::from_secs(DAEMON_COMMAND_ADMISSION_REQUEST_TIMEOUT_SECS),
        http::request_json(
            &with_route(hub_url, HubRoutes::DAEMON_COMMAND_ADMIT_AUTHORIZE),
            "POST",
            Some(token),
            Some(payload),
        ),
    )
    .await?;
    if response.lease_until.trim().is_empty() {
        return Err(CliError::RelayTransient(
            "Hub returned an invalid combined spawn admission".into(),
        ));
    }
    if response.ok {
        let token = response
            .token
            .filter(|value| !value.trim().is_empty())
            .ok_or_else(|| {
                CliError::RelayTransient(
                    "Hub returned combined admission without a Run token".into(),
                )
            })?;
        return Ok(DaemonSpawnAdmission::Authorized(token));
    }
    if response.terminal {
        return Ok(DaemonSpawnAdmission::Rejected(
            response
                .error
                .unwrap_or_else(|| "Machine spawn admission was rejected".into()),
        ));
    }
    Err(CliError::RelayTransient(
        "Hub returned an invalid combined spawn admission".into(),
    ))
}

async fn with_daemon_command_admission_timeout<T>(
    label: &str,
    timeout: Duration,
    request: impl std::future::Future<Output = error::Result<T>>,
) -> error::Result<T> {
    tokio::time::timeout(timeout, request)
        .await
        .map_err(|_| CliError::RelayTransient(format!("{label} timed out after {timeout:?}")))?
}

/// A Hub that supports `machine_spawn_inline_auth_v1` attaches the preflighted
/// lease and Run token directly on the pushed spawn command. Fall back to the
/// HTTP combined-admission endpoint whenever absent or incomplete.
fn inline_spawn_admission_token(command: &MachineDaemonCommand) -> Option<String> {
    let MachineDaemonCommand::MachineSpawnAgent {
        inline_admission: Some(admission),
        ..
    } = command
    else {
        return None;
    };
    if admission.lease_until.trim().is_empty() || admission.token.trim().is_empty() {
        return None;
    }
    Some(admission.token.clone())
}

/// A Run is admitted only by this lease-proving preflight of its registration
/// binding; its token route is a continuation. A reborn successor carries the
/// binding but no Launch, so the binding, not the Launch, selects this path.
fn daemon_spawn_has_combined_admission_authority(command: &MachineDaemonCommand) -> bool {
    matches!(
        command,
        MachineDaemonCommand::MachineSpawnAgent {
            run_id: Some(_),
            instance_id: Some(_),
            execution_key: Some(_),
            identity_id: Some(_),
            relay_lease: Some(_),
            registration: Some(_),
            ..
        }
    )
}

fn daemon_spawn_admission_payload(command: &MachineDaemonCommand) -> error::Result<Value> {
    let MachineDaemonCommand::MachineSpawnAgent {
        request_id,
        launch_id,
        run_id: Some(run_id),
        instance_id: Some(instance_id),
        execution_key: Some(execution_key),
        identity_id: Some(agent_id),
        registration: Some(registration),
        space_id,
        channel_id,
        workspace,
        management_space_id,
        remote_repo,
        relay_lease: Some(relay_lease),
        ..
    } = command
    else {
        return Err(CliError::Launch(
            "Spawn command is missing immutable admission authority".into(),
        ));
    };
    let mut payload = serde_json::json!({
        "requestId": request_id,
        "admittedAt": daemon_event_at_rfc3339(),
        "runId": run_id,
        "instanceId": instance_id,
        "executionKey": execution_key,
        "agentId": agent_id,
        "spaceId": space_id,
        "channelId": channel_id,
        "workspace": workspace,
        "managementSpaceId": management_space_id,
        "remoteRepo": remote_repo,
        "relayLease": relay_lease,
    });
    if let Some(launch_id) = launch_id {
        payload["launchId"] = Value::from(launch_id.as_str());
    }
    payload["registration"] = serde_json::to_value(registration)?;
    Ok(payload)
}

fn daemon_command_http_admission_payload(report: MachineDaemonReport) -> error::Result<Value> {
    let MachineDaemonReport::MachineCommandAdmitted {
        control_id,
        launch_id,
        channel_id,
        admitted_at,
        relay_lease,
        ..
    } = report
    else {
        return Err(CliError::Launch(
            "Daemon command admission produced an invalid report".into(),
        ));
    };
    let mut payload = serde_json::json!({
        "requestId": control_id,
        "admittedAt": admitted_at,
        "relayLease": relay_lease,
    });
    if let (Some(launch_id), Some(channel_id)) = (launch_id, channel_id) {
        payload["launchId"] = Value::String(launch_id);
        payload["channelId"] = Value::String(channel_id);
    }
    Ok(payload)
}

fn extract_hub_http_error_message(status: reqwest::StatusCode, body: &str) -> String {
    serde_json::from_str::<Value>(body)
        .ok()
        .and_then(|value| {
            value
                .get("error")
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .unwrap_or_else(|| format!("Hub returned HTTP {status}"))
}

async fn admit_daemon_spawn_command(
    hub_url: &str,
    relay: &SharedMachineDaemonConnection,
    polled_token: Option<&str>,
    command: &MachineDaemonCommand,
) -> error::Result<DaemonSpawnAdmission> {
    if let Some(token) = inline_spawn_admission_token(command) {
        return Ok(DaemonSpawnAdmission::Authorized(token));
    }
    if daemon_spawn_has_combined_admission_authority(command) {
        let token = match polled_token {
            Some(token) => token.to_string(),
            None => relay.machine_credential()?,
        };
        return admit_and_authorize_daemon_spawn_http(hub_url, &token, command).await;
    }
    match polled_token {
        Some(token) => admit_daemon_command_http(hub_url, token, command).await?,
        None => admit_pushed_daemon_command(hub_url, relay, command).await?,
    }
    Ok(DaemonSpawnAdmission::Authorized(String::new()))
}

async fn report_daemon_control_result_http(
    hub_url: &str,
    token: &str,
    message: MachineDaemonReport,
) -> error::Result<()> {
    let url = with_route(hub_url, HubRoutes::DAEMON_CONTROL_RESULT);
    let body = serde_json::to_value(message)?;
    for retry in 0u32.. {
        let client = http::client()?;
        let request = client.post(&url).bearer_auth(token).json(&body);
        let attempt_error = match tokio::time::timeout(
            Duration::from_secs(DAEMON_CONTROL_RESULT_REQUEST_TIMEOUT_SECS),
            request.send(),
        )
        .await
        {
            Ok(Ok(response)) => {
                let status = response.status();
                let text = response.text().await.unwrap_or_default();
                if status.is_success() {
                    let _: Value = serde_json::from_str(&text)?;
                    return Ok(());
                }
                let message = extract_hub_http_error_message(status, &text);
                let error = if status == reqwest::StatusCode::UPGRADE_REQUIRED {
                    CliError::UpgradeRequired(message)
                } else {
                    CliError::Http(message)
                };
                if !control_result_status_is_retryable(status) {
                    return Err(error);
                }
                (error, format!("received {status}"))
            }
            Ok(Err(error)) => {
                let error = CliError::Request(error);
                let detail = format!("transport failed: {}", describe_error_chain(&error));
                (error, detail)
            }
            Err(_) => (
                CliError::RelayTransient(format!(
                    "daemon HTTP completion timed out after {}s",
                    DAEMON_CONTROL_RESULT_REQUEST_TIMEOUT_SECS,
                )),
                "timed out".to_string(),
            ),
        };
        let (error, detail) = attempt_error;
        let Some(delay) = control_result_retry_delay(retry) else {
            return Err(error);
        };
        daemon_warn!(
            "daemon HTTP completion {detail}; retrying in {}ms",
            delay.as_millis(),
        );
        tokio::time::sleep(delay).await;
    }
    unreachable!("unbounded retry loop exits via Ok or Err")
}

async fn report_polled_command_result_http(
    hub_url: &str,
    token: &str,
    relay: &SharedMachineDaemonConnection,
    journal: &DaemonCommandResults,
    control_id: &str,
    message: MachineDaemonReport,
) -> error::Result<()> {
    let message = relay.bind_claimed_command_registry_causality(message)?;
    keep_command_result(journal, control_id, &message);
    report_daemon_control_result_http(hub_url, token, message).await?;
    journal.confirmed(control_id);
    Ok(())
}

fn daemon_repo_pool_spawn_metadata(binding: Option<&DaemonRepoPoolBinding>) -> Option<Value> {
    binding.map(|binding| {
        serde_json::json!({
            "repoPool": {
                "repoIdentity": binding.canonical_repo_identity,
                "repoKeyId": binding.repo_key_id,
                "slotId": binding.slot_id,
            },
            "repositoryBaseline": binding.baseline,
        })
    })
}

async fn daemon_run_existing_spawn(
    registry: &DaemonRunRegistry,
    intent: &DaemonSpawnRequest,
) -> Option<DaemonSpawnClaim> {
    let key = daemon_spawn_claim_key(intent.run_id.as_deref(), intent.execution_key.as_deref())?;
    let guard = registry.lock().await;
    let managed = guard.get(&key)?;
    if managed.stop_in_progress {
        return Some(DaemonSpawnClaim::Conflict);
    }
    if !crate::process_tree::process_alive(managed.pid) {
        return None;
    }
    if managed.run_id != intent.run_id
        || managed.execution_key != intent.execution_key
        || managed
            .instance_id
            .as_ref()
            .is_some_and(|instance_id| Some(instance_id) != intent.instance_id.as_ref())
        || managed
            .resume_session_key
            .as_ref()
            .is_some_and(|session_key| Some(session_key) != intent.resume_session_key.as_ref())
    {
        return Some(DaemonSpawnClaim::Conflict);
    }
    Some(DaemonSpawnClaim::Existing(DaemonSpawnResultParts {
        ok: true,
        spawned_at: None,
        pid: Some(managed.pid),
        error: None,
        metadata: daemon_repo_pool_spawn_metadata(managed.repo_pool_binding.as_ref()),
    }))
}

fn daemon_spawn_claim_key(run_id: Option<&str>, execution_key: Option<&str>) -> Option<String> {
    daemon_run_key_for(run_id, execution_key, None)
}

async fn claim_daemon_spawn(
    registry: &DaemonRunRegistry,
    inflight: &DaemonSpawnInflight,
    intent: &DaemonSpawnRequest,
    auth_broker: Option<&DaemonAuthBroker>,
    request_broker: Option<&DaemonRequestBroker>,
) -> DaemonSpawnClaim {
    let Some(key) =
        daemon_spawn_claim_key(intent.run_id.as_deref(), intent.execution_key.as_deref())
    else {
        return DaemonSpawnClaim::Claimed(None);
    };

    // A previous daemon can crash after pre-spawn pool admission but before the
    // global registry commit. Recover its exact durable sidecar at command
    // replay time, not only on the 30-second monitor tick.
    let _ = recover_daemon_run_registry_from_sidecars_in_dir(
        registry,
        &daemon_run_log_dir(),
        auth_broker,
        request_broker,
        true,
    )
    .await;
    if let Some(existing) = daemon_run_existing_spawn(registry, intent).await {
        return existing;
    }

    let mut guard = inflight.lock().await;
    if !guard.insert(key.clone()) {
        return DaemonSpawnClaim::Inflight;
    }
    DaemonSpawnClaim::Claimed(Some(key))
}

async fn release_daemon_spawn_claim(inflight: &DaemonSpawnInflight, key: Option<String>) {
    if let Some(key) = key {
        inflight.lock().await.remove(&key);
    }
}

fn daemon_spawn_result_message(
    ok: bool,
    spawned_at: Option<String>,
    pid: Option<u32>,
    error: Option<String>,
    metadata: Option<Value>,
    intent: &DaemonSpawnRequest,
) -> MachineDaemonReport {
    MachineDaemonReport::MachineSpawnResult {
        request_id: intent.request_id.clone(),
        launch_id: intent.launch_id.clone(),
        run_id: intent.run_id.clone(),
        execution_key: intent.execution_key.clone(),
        instance_id: intent.instance_id.clone(),
        machine_id: intent.workspace.machine_id.clone(),
        canonical_cwd: intent.workspace.canonical_cwd.clone(),
        channel_id: intent.channel_id.clone(),
        agent_name: intent.agent_name.clone(),
        identity_id: intent.identity_id.clone(),
        ok,
        // New daemons capture this at Command::spawn success. The fallback
        // preserves replay compatibility for pre-field journal entries.
        spawned_at: ok.then(|| spawned_at.unwrap_or_else(daemon_event_at_rfc3339)),
        registry_connection_epoch: None,
        registry_sequence: None,
        pid,
        error,
        metadata,
        relay_lease: intent.relay_lease.clone(),
    }
}

use xmatrix_cli_core::instant::now_utc_rfc3339_or_epoch as daemon_event_at_rfc3339;

/// Verify a Claude reborn's cwd owns its saved session before starting a wrapper.
fn daemon_claude_reborn_cwd_preflight(
    intent: &DaemonSpawnRequest,
    cwd: &Path,
) -> error::Result<()> {
    if !intent.resume || !daemon_spawn_uses_claude_print(&intent.runtime, &intent.runtime_args) {
        return Ok(());
    }
    let Some(session_id) = crate::runtime_claude_turn::load_claude_resume_session_id(
        intent.resume_session_key.as_deref(),
    ) else {
        return Ok(());
    };
    let Some(refusal) = crate::runtime_claude_turn::claude_reborn_resume_refusal(&session_id, cwd)
    else {
        return Ok(());
    };
    if std::fs::canonicalize(cwd).is_ok_and(|resolved| {
        crate::runtime_claude_turn::claude_reborn_resume_refusal(&session_id, &resolved).is_none()
    }) {
        return Ok(());
    }
    Err(CliError::Launch(refusal))
}

/// Adopt a locally retained repo-pool slot when a repo reborn arrives without
/// Hub-issued pool authority, so the harness resumes in its original directory.
async fn adopt_retained_repo_pool_authority(
    intent: &DaemonSpawnRequest,
) -> error::Result<Option<DaemonSpawnRequest>> {
    if !intent.resume
        || intent.handoff_transfer
        || !intent.run_worktree
        || intent.repo_identity.is_some()
        || intent.repo_key_id.is_some()
        || intent.slot_id.is_some()
    {
        return Ok(None);
    }
    let (Some(remote_repo), Some(session_key)) = (
        intent.remote_repo.as_deref(),
        intent
            .resume_session_key
            .as_deref()
            .filter(|k| !k.trim().is_empty()),
    ) else {
        return Ok(None);
    };
    let Ok(canonical) = repo_pool::canonical_repo_identity(remote_repo) else {
        return Ok(None);
    };
    let repo_key = repo_pool::repo_key_id(&canonical);
    let pools_root = repo_pool::default_repo_pools_root()
        .map_err(|e| launch_err!("repo pool root unavailable ({e})"))?;
    let Some(retained) =
        repo_pool::retained_binding_for_unissued_reborn_at(&pools_root, &repo_key, session_key)
            .await
            .map_err(|e| {
                launch_err!(
                    "Refusing to reborn: this Instance's retained repo worktree cannot be resumed ({e}). Its session only resumes in that directory; start a new Instance instead."
                )
            })?
    else {
        return Ok(None);
    };
    let mut adopted = intent.clone();
    adopted.repo_identity = Some(canonical.as_str().to_string());
    adopted.repo_key_id = Some(repo_key.as_str().to_string());
    adopted.slot_id = Some(retained.authority.slot_id);
    Ok(Some(adopted))
}

fn daemon_repo_pool_authority(intent: &DaemonSpawnRequest) -> error::Result<bool> {
    let field_count = [
        intent.repo_identity.as_ref(),
        intent.repo_key_id.as_ref(),
        intent.slot_id.as_ref(),
    ]
    .iter()
    .filter(|value| value.is_some())
    .count();
    if field_count != 0 && field_count != 3 {
        return Err(CliError::Launch(
            "repo worktree pool resume authority is partial".into(),
        ));
    }
    let has_authority = field_count == 3;
    if has_authority && !intent.resume && !intent.handoff_transfer {
        return Err(CliError::Launch(
            "repo worktree pool authority is only valid for reborn or handoff".into(),
        ));
    }
    if has_authority && (!intent.run_worktree || intent.remote_repo.is_none()) {
        return Err(CliError::Launch(
            "repo worktree pool reborn is incompatible with this spawn mode".into(),
        ));
    }
    Ok(has_authority)
}

fn daemon_isolated_runtime_args(
    runtime: &str,
    runtime_args: &[String],
) -> error::Result<Vec<String>> {
    let mut args = runtime_args.to_vec();
    if !is_grok_tool(runtime) {
        return Ok(args);
    }
    if args.iter().any(|arg| arg == "--leader") {
        return Err(CliError::Launch(
            "daemon-managed Grok Runs cannot share a leader process".into(),
        ));
    }
    if !args.iter().any(|arg| arg == "--no-leader") {
        args.push("--no-leader".to_string());
    }
    Ok(args)
}

fn select_headless_wrapper_executable(
    current_exe: PathBuf,
    exact_process_image: Option<&Path>,
) -> error::Result<PathBuf> {
    if current_exe.is_file() {
        return Ok(current_exe);
    }
    if let Some(process_image) = exact_process_image.filter(|path| path.is_file()) {
        return Ok(process_image.to_path_buf());
    }
    Err(CliError::Launch(
        "xMatrix daemon executable is no longer available; restart the daemon before launching another Agent"
            .into(),
    ))
}

fn headless_wrapper_executable() -> error::Result<PathBuf> {
    let current_exe = std::env::current_exe()
        .map_err(|err| CliError::Launch(format!("Failed to locate xMatrix executable: {err}")))?;
    #[cfg(target_os = "linux")]
    let exact_process_image = Some(Path::new("/proc/self/exe"));
    #[cfg(not(target_os = "linux"))]
    let exact_process_image = None;
    select_headless_wrapper_executable(current_exe, exact_process_image)
}
fn apply_authoritative_agent_execution_env(
    mut env: BTreeMap<String, String>,
    backend: Option<&str>,
    preset_id: Option<&str>,
    acp_args: &[String],
) -> error::Result<BTreeMap<String, String>> {
    let backend = backend.map(str::trim).filter(|value| !value.is_empty());
    if let Some(reason) = backend
        .and_then(xmatrix_cli_agent::refused_agent_harness_reason)
        .or_else(|| preset_id.and_then(xmatrix_cli_agent::refused_agent_harness_reason))
    {
        return Err(CliError::Launch(format!(
            "{}: {reason}",
            xmatrix_cli_agent::HARNESS_REFUSED
        )));
    }
    if let Some(backend) = backend {
        if !matches!(
            backend,
            "codex-app" | "claude-print" | "grok-acp" | "acp" | "pty"
        ) {
            return Err(CliError::Launch(
                "spawn request contains an invalid Agent backend".into(),
            ));
        }
        // Once the server supplies an execution adapter, it is authoritative:
        // do not let a stale local profile contribute a different preset or
        // ACP argv. Local profile secrets and ordinary env still remain local.
        env.remove("XMATRIX_AGENT_PRESET_ID");
        env.remove("XMATRIX_ACP_ARGS");
        env.insert("XMATRIX_AGENT_BACKEND".to_string(), backend.to_string());
    } else if preset_id.is_some() || !acp_args.is_empty() {
        return Err(CliError::Launch(
            "spawn request execution details require an Agent backend".into(),
        ));
    }

    if let Some(preset_id) = preset_id.map(str::trim).filter(|value| !value.is_empty()) {
        if preset_id.len() > 128
            || preset_id
                .chars()
                .any(|value| value.is_control() || value == '\0')
        {
            return Err(CliError::Launch(
                "spawn request contains an invalid Agent preset id".into(),
            ));
        }
        env.insert("XMATRIX_AGENT_PRESET_ID".to_string(), preset_id.to_string());
    }

    if !acp_args.is_empty() {
        if backend != Some("acp")
            || acp_args.len() > 32
            || acp_args.iter().any(|value| {
                value.is_empty() || value.len() > 1024 || value.chars().any(|char| char == '\0')
            })
        {
            return Err(CliError::Launch(
                "spawn request contains invalid Agent ACP arguments".into(),
            ));
        }
        env.insert(
            "XMATRIX_ACP_ARGS".to_string(),
            serde_json::to_string(acp_args).map_err(|error| {
                CliError::Launch(format!("Agent ACP arguments could not be encoded: {error}"))
            })?,
        );
    }
    Ok(env)
}

/// Passes the launch's access grant to its wrapper and sets the grant's
/// environment on it, which the harness it starts inherits. A grant names
/// harness variables only: nothing of xMatrix's own, and nothing the process
/// loader reads.
fn apply_spawn_access(
    mut env: BTreeMap<String, String>,
    access: &xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant,
) -> error::Result<BTreeMap<String, String>> {
    let name_ok = |name: &str| {
        !name.is_empty()
            && name.len() <= 128
            && name
                .chars()
                .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_')
            && !name.starts_with("XMATRIX_")
            && !name.starts_with("LD_")
            && !name.starts_with("DYLD_")
            && name != "PATH"
    };
    if access.env.len() > 16
        || access.env.iter().any(|(name, value)| {
            !name_ok(name) || value.len() > 1024 || value.chars().any(char::is_control)
        })
    {
        return Err(CliError::Launch(
            "spawn request contains an invalid access environment".into(),
        ));
    }
    env.extend(access.env.clone());
    env.insert(
        "XMATRIX_AGENT_ACCESS".into(),
        serde_json::to_string(access)?,
    );
    Ok(env)
}

struct HeadlessAgentSpawn<'a> {
    hub_url: &'a str,
    registration: &'a xmatrix_cli_core::agent_registration::RegistrationLaunchBinding,
    intent: &'a DaemonSpawnRequest,
    auth_grant: Option<DaemonAuthGrant>,
    request_broker: Option<DaemonRequestBroker>,
    workspace: &'a protocol::DaemonSpawnWorkspace,
    received_handoff_package: Option<&'a runtime_handoff_p2p::ReceivedHandoffPackage>,
    handoff_package_error: Option<&'a str>,
    prompt: &'a str,
    routing_workspace: Option<DaemonRoutingWorkspace<'a>>,
    run_worktree_env: Option<&'a run_worktree::RunWorktreeSpawnEnv>,
    repo_pool_binding: Option<&'a DaemonRepoPoolBinding>,
    repo_pool_spawn_claim: Option<&'a DaemonRepoPoolSpawnClaim>,
    daemon_relay: &'a SharedMachineDaemonConnection,
    daemon_epoch: u64,
}

/// What a missing launcher's refusal starts with; Hub reads it as the code.
pub(crate) const HARNESS_MISSING: &str = "harness_missing";

/// A preset's own launcher must be on the PATH the Run will get before the
/// wrapper starts: otherwise the wrapper dies on `No such file or directory`
/// naming nothing. A custom command is the registration's own and is not
/// judged here.
fn harness_launcher_preflight(
    agent_preset_id: Option<&str>,
    runtime: &str,
    profile_path: Option<&str>,
) -> error::Result<()> {
    for candidate in agent_preset_id.into_iter().chain(std::iter::once(runtime)) {
        if let Some(reason) = xmatrix_cli_agent::refused_agent_harness_reason(candidate) {
            return Err(CliError::Launch(format!(
                "{}: {reason}",
                xmatrix_cli_agent::HARNESS_REFUSED
            )));
        }
    }
    let Some(preset) = agent_preset_id.and_then(xmatrix_cli_agent::agent_preset_by_id) else {
        return Ok(());
    };
    let stem = xmatrix_cli_agent::launcher_stem(runtime);
    let own_launcher = xmatrix_cli_agent::launcher_stem(&preset.runtime) == stem
        || preset
            .launcher_names
            .iter()
            .any(|name| xmatrix_cli_agent::launcher_stem(name) == stem);
    // Inventory records where it found the launcher, often a full path that
    // is not on the Run's PATH (the Windows Store Codex, an installer's own
    // folder): that file is what the Run starts, so judge it, not PATH.
    let runtime_path = std::path::Path::new(runtime);
    if runtime_path.is_absolute() && runtime_path.is_file() {
        return Ok(());
    }
    if !own_launcher
        || crate::runtime_daemon_harness_inventory::resolve_launcher_on(preset, profile_path)
            .is_some()
    {
        return Ok(());
    }
    if let Some(path) = xmatrix_cli_agent::agent_spawn_path(profile_path) {
        eprintln!(
            "{HARNESS_MISSING}: {} ({runtime}) not found on {}",
            preset.display_name,
            path.to_string_lossy()
        );
    }
    Err(CliError::Launch(format_harness_missing_message(
        preset,
        runtime,
        cfg!(windows),
    )))
}

fn format_harness_missing_message(
    preset: &xmatrix_cli_agent::AgentPreset,
    runtime: &str,
    is_windows: bool,
) -> String {
    let install = preset
        .install_hint
        .as_deref()
        .filter(|hint| !hint.trim().is_empty())
        .map(|hint| format!("Install it with `{hint}`"))
        .unwrap_or_else(|| "Install it".to_string());
    let path_hint = if is_windows {
        "or add its folder to PATH"
    } else {
        "or link it into ~/.local/bin"
    };
    format!(
        "{HARNESS_MISSING}: {} (`{runtime}`) is not installed where xMatrix starts Agents on this machine. \
         {install}, {path_hint}, then send the message again.",
        preset.display_name
    )
}

fn clear_spawn_inherited_env(command: &mut std::process::Command) {
    for key in [
        "OPENAI_API_KEY",
        "OPENAI_BASE_URL",
        "OPENAI_MODEL",
        "ANTHROPIC_API_KEY",
        "ANTHROPIC_AUTH_TOKEN",
        "ANTHROPIC_BASE_URL",
        "ANTHROPIC_MODEL",
        "AIDER_MODEL",
        "AIDER_OPENAI_API_BASE",
        "CODEX_HOME",
        "GROK_HOME",
        "XMATRIX_GROK_MODEL",
        xmatrix_cli_core::bootstrap_prompts::ENV,
        "XMATRIX_BOOTSTRAP_PROMPT",
        "XMATRIX_DISABLE_BOOTSTRAP_PROMPT",
        "XMATRIX_AGENT_IDENTITY_ID_OVERRIDE",
        "XMATRIX_AGENT_BACKEND",
        "XMATRIX_AGENT_NAME_OVERRIDE",
        "XMATRIX_AGENT_PRESET_ID",
        "XMATRIX_AUTO_JOIN_CHANNEL_ID",
        "XMATRIX_ACP",
        "XMATRIX_ACP_ARGS",
        "XMATRIX_AGENT_ACCESS",
        "XMATRIX_ACTIVE_CHANNEL_DIR",
        "XMATRIX_CHANNEL_MIRROR_DIR",
        "XMATRIX_CLAUDE_PRINT",
        "XMATRIX_CODEX_APP",
        "XMATRIX_GROK_APP",
        DAEMON_AUTH_CAPABILITY_ENV,
        DAEMON_AUTH_URL_ENV,
        DAEMON_REQUEST_CAPABILITY_ENV,
        DAEMON_REQUEST_URL_ENV,
        "XMATRIX_EXECUTION_KEY",
        "XMATRIX_HEADLESS",
        "XMATRIX_INITIAL_MESSAGE",
        "XMATRIX_INITIAL_MESSAGE_ATTACHMENTS_FILE",
        "XMATRIX_INITIAL_MESSAGE_ATTACHMENTS_JSON",
        "XMATRIX_INITIAL_MESSAGE_ID",
        "XMATRIX_LAUNCHER_ID",
        "XMATRIX_MATERIALIZER_ID",
        "XMATRIX_RESUME_REQUESTED",
        "XMATRIX_RESUME_INSTANCE_ID",
        "XMATRIX_RESUME_SESSION_KEY",
        "XMATRIX_HANDOFF_SESSION_DIR",
        xmatrix_cli_core::bootstrap::CHECKOUT_REPO_ENV,
        "XMATRIX_INITIAL_CONTEXT_JSON",
        "XMATRIX_INITIAL_GOAL_JSON",
        "XMATRIX_INITIAL_LAUNCH_CONTEXT_FILE",
        "XMATRIX_INITIAL_LAUNCH_CONTEXT_JSON",
        "XMATRIX_RUN_ID",
        run_worktree::RUN_WORKTREE_BASE_REF_ENV,
        run_worktree::SPAWN_WORKSPACE_MACHINE_ID_ENV,
        run_worktree::SPAWN_WORKSPACE_CWD_ENV,
        run_worktree::SPAWN_WORKSPACE_NAME_ENV,
        "XMATRIX_RUN_STATUS_FILE",
        runtime_wake_metrics::RUN_SPAWNED_AT_ENV,
        "XMATRIX_RUN_STDERR_LOG",
        "XMATRIX_RUN_STDOUT_LOG",
        "XMATRIX_SPAWN_CWD",
        "XMATRIX_SPAWN_RUNTIME",
        "XMATRIX_TOKEN",
        "XMATRIX_OWNER_USER_ID",
    ]
    .into_iter()
    .chain(RETIRED_ROLE_ENV)
    {
        command.env_remove(key);
    }
}

fn apply_standby_claude_model_effort_env(
    command: &mut std::process::Command,
    model: Option<&str>,
    effort: Option<&str>,
) {
    if !command
        .get_envs()
        .any(|(k, v)| k == std::ffi::OsStr::new("XMATRIX_CLAUDE_PRINT") && v.is_some())
    {
        return;
    }
    set_or_remove_env(
        command,
        "XMATRIX_STANDBY_CLAUDE_MODEL",
        model.map(str::trim).filter(|v| !v.is_empty()),
    );
    set_or_remove_env(
        command,
        "XMATRIX_STANDBY_CLAUDE_EFFORT",
        effort.map(str::trim).filter(|v| !v.is_empty()),
    );
}

fn apply_spawn_local_and_backend_env(
    command: &mut std::process::Command,
    runtime: &str,
    runtime_args: &[String],
    remove_env: &[String],
    local_env: &BTreeMap<String, String>,
    owner_user_id: &str,
    exe: &Path,
) -> error::Result<()> {
    for key in remove_env {
        command.env_remove(key);
    }
    command.envs(local_env);
    if config::quota_probes_disabled() && !local_env.contains_key(config::QUOTA_PROBES_DISABLE_ENV)
    {
        command.env(config::QUOTA_PROBES_DISABLE_ENV, "1");
    }
    command
        .env_remove("XMATRIX_TOKEN")
        .env("XMATRIX_OWNER_USER_ID", owner_user_id);
    apply_agent_spawn_path(command, local_env);
    apply_windows_utf8_env(command)?;
    xmatrix_cli_agent::apply_agent_cli_binary(command, exe);
    match local_env.get("XMATRIX_AGENT_BACKEND").map(String::as_str) {
        Some("codex-app") => {
            command.env("XMATRIX_CODEX_APP", "1");
        }
        Some("claude-print") => {
            command.env("XMATRIX_CLAUDE_PRINT", "1");
        }
        Some("grok-acp") => {
            command.env("XMATRIX_GROK_APP", "1");
        }
        Some(backend) if acp_backend_matches(backend) => {
            command.env("XMATRIX_ACP", "1");
        }
        _ => {
            if is_codex_tool(runtime) {
                command.env("XMATRIX_CODEX_APP", "1");
            }
            if is_grok_tool(runtime) {
                command.env("XMATRIX_GROK_APP", "1");
            }
            if daemon_spawn_uses_claude_print(runtime, runtime_args) {
                command.env("XMATRIX_CLAUDE_PRINT", "1");
            }
        }
    }
    Ok(())
}

struct ProvisionalSidecarGuard(Option<PersistedDaemonRun>);

impl Drop for ProvisionalSidecarGuard {
    fn drop(&mut self) {
        if let Some(sidecar) = self.0.take() {
            let _ = remove_daemon_run_sidecar(&sidecar);
        }
    }
}

async fn spawn_headless_agent(
    spawn: HeadlessAgentSpawn<'_>,
) -> error::Result<SpawnedHeadlessAgent> {
    let HeadlessAgentSpawn {
        hub_url,
        registration,
        intent,
        auth_grant,
        request_broker,
        workspace,
        received_handoff_package,
        handoff_package_error,
        prompt,
        routing_workspace,
        run_worktree_env,
        repo_pool_binding,
        repo_pool_spawn_claim,
        daemon_relay,
        daemon_epoch,
    } = spawn;
    let managed_workspace_key = intent.management_space_id.as_deref();
    let runtime = intent.runtime.as_str();
    let agent_backend = intent.agent_backend.as_deref();
    let agent_preset_id = intent.agent_preset_id.as_deref();
    let agent_name = intent.agent_name.as_str();
    let identity_id = intent.identity_id.as_deref();
    let run_id = intent.run_id.as_deref();
    let execution_key = intent.execution_key.as_deref();
    let instance_id = intent.instance_id.as_deref();
    let resume_session_key = intent.resume_session_key.as_deref();
    let source_message_id = intent.source_message_id();
    let prepared = prepare_base_agent_env(&BaseAgentCommandSpec {
        runtime,
        runtime_args: &intent.runtime_args,
        agent_backend,
        agent_preset_id,
        agent_acp_args: &intent.agent_acp_args,
        access: intent.access.as_ref(),
        role_initial_prompt: intent.role_initial_prompt.as_deref(),
        bootstrap_prompts: intent.bootstrap_prompts.as_ref(),
        working_mode: intent.working_mode.as_deref(),
        space_rules_page_id: intent.space_rules_page_id.as_deref(),
        connected_apps: &intent.connected_apps,
        registration_key: &registration.key,
    })?;
    let request_grant = request_broker.as_ref().map(|broker| {
        broker.issue_agent_grant(DaemonRequestAgentContext {
            agent_id: identity_id.map(str::to_string),
            agent_name: agent_name.to_string(),
            space_id: intent.space_id.clone(),
            approval_channel_id: Some(intent.channel_id.clone()),
            channel_id: intent.channel_id.clone(),
            run_id: run_id.map(str::to_string),
            execution_key: execution_key.map(str::to_string),
            workspace_cwd: workspace.canonical_cwd.clone(),
            admitted_secrets: Some(registration.resources.secrets.clone()),
        })
    });
    if let Err(error) = harness_launcher_preflight(
        agent_preset_id,
        runtime,
        prepared.local_env.get("PATH").map(String::as_str),
    ) {
        let relay = daemon_relay.clone();
        tokio::spawn(async move {
            crate::runtime_daemon_harness_inventory::report_inventory(&relay).await;
        });
        return Err(error);
    }
    let exe = headless_wrapper_executable()?;
    let attachment_file = write_initial_message_attachments_file(intent.attachments())?;
    let mut inline_launch_context_file = if intent.resume {
        PendingLaunchTempFile(None)
    } else {
        write_inline_launch_context_file(intent.inline_launch_context.as_deref())
    };
    let run_files = prepare_daemon_run_files(run_id, execution_key, agent_name);
    let provisional_sidecar_val =
        match (repo_pool_binding, repo_pool_spawn_claim, run_files.as_ref()) {
            (Some(binding), Some(_), Some(files)) => Some(PersistedDaemonRun {
                handoff: None,
                pid: 0,
                cwd: Some(PathBuf::from(&workspace.canonical_cwd)),
                run_id: run_id.map(str::to_string),
                execution_key: execution_key.map(str::to_string),
                instance_id: instance_id.map(str::to_string),
                resume_session_key: resume_session_key.map(str::to_string),
                repo_pool_binding: Some(binding.clone()),
                agent_id: identity_id.map(str::to_string),
                agent_name: Some(agent_name.to_string()),
                agent_preset_id: agent_preset_id.map(str::to_string),
                auth_capability: auth_grant.as_ref().map(|g| g.capability_key.clone()),
                request_capability: request_grant.as_ref().map(|g| g.capability_key.clone()),
                request_context: request_grant.as_ref().map(|g| g.context.clone()),
                status_file_path: Some(files.status_file_path.clone()),
                stdout_log_path: Some(files.stdout_log_path.clone()),
                stderr_log_path: Some(files.stderr_log_path.clone()),
                updated_at: config::unix_now_secs().to_string(),
            }),
            (None, None, _) => None,
            (Some(_), _, _) => {
                return Err(CliError::Launch(
                    "repo pool spawn requires durable pre-spawn authority and sidecar".into(),
                ));
            }
            _ => {
                return Err(CliError::Launch(
                    "repo pool spawn claim and binding must be complete".into(),
                ));
            }
        };
    let mut command = build_base_agent_command(
        &exe,
        hub_url,
        runtime,
        agent_name,
        &registration.key.owner_user_id,
        &prepared,
        intent.requested_model.as_deref(),
        intent.requested_effort.as_deref(),
    )?;
    command
        .current_dir(&workspace.canonical_cwd)
        .env("XMATRIX_AUTO_JOIN_CHANNEL_ID", &intent.channel_id)
        .env("XMATRIX_INITIAL_MESSAGE", prompt)
        .env(
            "XMATRIX_INITIAL_MESSAGE_ID",
            source_message_id.unwrap_or_default(),
        )
        .env("XMATRIX_SPAWN_CWD", &workspace.canonical_cwd)
        .stdin(std::process::Stdio::null())
        .stdout(daemon_run_log_stdio(
            run_files
                .as_ref()
                .map(|files| files.stdout_log_path.as_path()),
        ))
        .stderr(daemon_run_log_stdio(
            run_files
                .as_ref()
                .map(|files| files.stderr_log_path.as_path()),
        ));
    if let Some(files) = run_files.as_ref() {
        apply_daemon_run_files_env(&mut command, files);
    }
    for (key, path) in [
        (
            "XMATRIX_INITIAL_MESSAGE_ATTACHMENTS_FILE",
            attachment_file.as_deref(),
        ),
        (
            "XMATRIX_INITIAL_LAUNCH_CONTEXT_FILE",
            inline_launch_context_file.path(),
        ),
    ] {
        if let Some(path) = path {
            command.env(key, path);
        }
    }
    for (key, value) in [
        ("XMATRIX_AGENT_IDENTITY_ID_OVERRIDE", identity_id),
        ("XMATRIX_AGENT_ID", identity_id),
        ("XMATRIX_AGENT_INSTANCE_ID", instance_id),
        ("XMATRIX_RESUME_REQUESTED", intent.resume.then_some("1")),
        (
            "XMATRIX_RESUME_INSTANCE_ID",
            intent.resume_instance_id.as_deref(),
        ),
        ("XMATRIX_RESUME_SESSION_KEY", resume_session_key),
        (
            xmatrix_cli_core::bootstrap::CHECKOUT_REPO_ENV,
            intent.checkout_repo.as_deref(),
        ),
        ("XMATRIX_RUN_ID", run_id),
        ("XMATRIX_LAUNCHER_ID", intent.launcher_id.as_deref()),
        ("XMATRIX_MATERIALIZER_ID", intent.materializer_id.as_deref()),
        ("XMATRIX_EXECUTION_KEY", execution_key),
    ] {
        if let Some(value) = value {
            command.env(key, value);
        }
    }
    let handoff_dir = if intent.handoff_context.is_some()
        || received_handoff_package.is_some()
        || handoff_package_error.is_some()
    {
        runtime_handoff_context::materialize_handoff_bundle(
            intent.handoff_context.as_ref(),
            received_handoff_package,
            handoff_package_error,
            run_id.or(execution_key).unwrap_or(agent_name),
        )
    } else {
        None
    }
    .or_else(|| {
        intent
            .handoff_source_resume_session_key
            .as_deref()
            .and_then(runtime_handoff_context::materialize_handoff_session_snapshot)
    });
    if let Some(dir) = handoff_dir {
        command.env("XMATRIX_HANDOFF_SESSION_DIR", dir.display().to_string());
    }
    if intent.goal.is_some()
        || intent.initial_message_source.is_some()
        || intent.requested_model.is_some()
        || intent.requested_effort.is_some()
        || intent.requested_parameters.is_some()
    {
        let context = InitialSpawnContext {
            requested_model: intent.requested_model.clone(),
            requested_effort: intent.requested_effort.clone(),
            requested_parameters: intent.requested_parameters.clone(),
            goal: intent.goal.clone(),
            initial_message_source: intent
                .initial_message_source
                .as_ref()
                .filter(|source| {
                    source.channel_id == intent.channel_id
                        && Some(source.message_id.as_str()) == source_message_id
                })
                .cloned(),
        };
        if let Ok(encoded) = serde_json::to_string(&context) {
            command.env(INITIAL_SPAWN_CONTEXT_ENV, encoded);
        }
    }
    apply_spawn_workspace_env(&mut command, routing_workspace, run_worktree_env);
    apply_broker_binding_env(
        &mut command,
        DAEMON_AUTH_URL_ENV,
        DAEMON_AUTH_CAPABILITY_ENV,
        auth_grant.as_ref().map(|g| g.url.as_str()),
        auth_grant.as_ref().map(|g| g.capability.as_str()),
    );
    let git_cap = git_credential_grant_for_spawn(
        auth_grant.as_ref(),
        repo_pool_binding,
        &intent.channel_id,
        run_id,
        execution_key,
    );
    set_or_remove_env(
        &mut command,
        git_credential::GIT_CREDENTIAL_CAPABILITY_ENV,
        git_cap.as_deref(),
    );
    let req_binding = request_broker.as_ref().zip(request_grant.as_ref());
    apply_broker_binding_env(
        &mut command,
        DAEMON_REQUEST_URL_ENV,
        DAEMON_REQUEST_CAPABILITY_ENV,
        req_binding.map(|(b, _)| b.url.as_str()),
        req_binding.map(|(_, g)| g.capability.as_str()),
    );

    if let Some(sidecar) = provisional_sidecar_val.as_ref()
        && !persist_daemon_run_sidecar(sidecar)
    {
        return Err(CliError::Launch(
            "failed to persist repo pool pre-spawn sidecar".into(),
        ));
    }
    let mut provisional_sidecar = ProvisionalSidecarGuard(provisional_sidecar_val);
    if !daemon_relay.owns_connection_epoch(daemon_epoch) {
        return Err(CliError::Launch(
            "daemon connection epoch changed before agent spawn".into(),
        ));
    }
    if let (Some(binding), Some(claim)) = (repo_pool_binding, repo_pool_spawn_claim) {
        if binding.canonical_repo_identity != claim.canonical_repo_identity
            || binding.repo_key_id != claim.repo_key_id
            || binding.slot_id != claim.slot_id
        {
            return Err(CliError::Launch(
                "repo pool pre-spawn authority mismatch".into(),
            ));
        }
        let layout = daemon_repo_pool_layout(binding)?;
        repo_pool::claim_starting_lease_at(
            &layout,
            &claim.authority(),
            &claim.spawn_claim_token,
            Path::new(&workspace.canonical_cwd),
        )
        .await
        .map_err(|e| launch_err!("repo pool daemon claim rejected ({e})"))?;
    }
    command.env(
        runtime_wake_metrics::RUN_SPAWNED_AT_ENV,
        unix_millis_now().to_string(),
    );
    let standby_shape = managed_workspace_key
        .filter(|_| standby_pool_enabled() && provisional_sidecar.0.is_none())
        .and_then(|_| StandbyShape::of(&command));
    let claimed = standby_shape
        .as_ref()
        .and_then(|shape| claim_standby_slot(shape, &command, run_files.as_ref()));
    let mut run_cwd = PathBuf::from(&workspace.canonical_cwd);
    if let (Some(claimed), Some(key)) = (claimed.as_ref(), managed_workspace_key) {
        daemon_ok!("{agent_name} took a standby slot");
        assign_managed_workspace_dir(key, &claimed.cwd);
        let _ = std::fs::remove_dir(&run_cwd);
        run_cwd = claimed.cwd.clone();
    }
    if let Some(shape) = standby_shape {
        publish_after_claim(claimed.is_some());
        refill_standby_slot_later(shape, claimed.is_some());
    }
    #[cfg(windows)]
    let mut run_bootstrap = match (
        run_id,
        execution_key,
        instance_id,
        run_files.as_ref(),
        claimed.is_none(),
    ) {
        (Some(_), Some(_), Some(_), Some(_), true) => {
            Some(create_windows_run_bootstrap(&mut command, "Run bootstrap")?)
        }
        _ => None,
    };
    detach_daemon_child_process(&mut command);
    #[cfg(windows)]
    let mut claimed_evidence = None;
    let spawned = match claimed {
        Some(claimed) => {
            #[cfg(windows)]
            {
                claimed_evidence = claimed.evidence;
            }
            Ok(claimed.child)
        }
        None => command.spawn(),
    };
    let child = spawned.map_err(|err| {
        CliError::Launch(
            windows_working_directory_too_long(&err, &workspace.canonical_cwd)
                .unwrap_or_else(|| format!("Failed to spawn headless agent: {err}")),
        )
    })?;
    let spawned_at = daemon_event_at_rfc3339();
    inline_launch_context_file.hand_off_to_child();
    #[cfg(windows)]
    if let Some((control, _)) = run_bootstrap.as_mut() {
        control.release_child_handles();
    }
    let mut process_tree = process_tree::track_detached_std_child(&child);
    let pid = child.id();
    #[cfg(windows)]
    let adoption_evidence = match claimed_evidence {
        Some(evidence) => Some(evidence),
        None => match (
            run_bootstrap.take(),
            run_id,
            execution_key,
            instance_id,
            run_files.as_ref(),
        ) {
            (
                Some((control, nonce)),
                Some(run_id),
                Some(execution_key),
                Some(instance_id),
                Some(files),
            ) => match runtime_windows_run_adoption::authorize_spawned_wrapper(
                control,
                &nonce,
                pid,
                run_id,
                execution_key,
                instance_id,
                &files.status_file_path,
            ) {
                Ok(evidence) => Some(evidence),
                Err(error) => {
                    let _ = process_tree.terminate();
                    return Err(error);
                }
            },
            _ => None,
        },
    };
    if let Some(sidecar) = provisional_sidecar.0.as_mut() {
        sidecar.pid = pid;
        sidecar.updated_at = config::unix_now_secs().to_string();
        if !persist_daemon_run_sidecar(sidecar) {
            let terminated = process_tree.terminate().is_ok();
            if !terminated {
                provisional_sidecar.0 = None;
            }
            return Err(CliError::Launch(if terminated {
                "failed to persist repo pool child sidecar; spawned process was terminated".into()
            } else {
                "failed to persist repo pool child sidecar and terminate the spawned process".into()
            }));
        }
    }
    provisional_sidecar.0 = None;
    Ok(SpawnedHeadlessAgent {
        child,
        process_tree,
        cwd: run_cwd,
        run_id: run_id.map(str::to_string),
        execution_key: execution_key.map(str::to_string),
        instance_id: instance_id.map(str::to_string),
        resume_session_key: resume_session_key.map(str::to_string),
        repo_pool_binding: repo_pool_binding.cloned(),
        agent_id: identity_id.map(str::to_string),
        agent_name: agent_name.to_string(),
        agent_preset_id: agent_preset_id.map(str::to_string),
        spawned_at,
        pid,
        status_file_path: run_files.as_ref().map(|f| f.status_file_path.clone()),
        stdout_log_path: run_files.as_ref().map(|f| f.stdout_log_path.clone()),
        stderr_log_path: run_files.as_ref().map(|f| f.stderr_log_path.clone()),
        #[cfg(windows)]
        adoption_evidence,
        _auth_grant: auth_grant,
        _request_grant: request_grant,
    })
}

/// Whether a new checkout may not find the disk it needs until worktree
/// storage is reclaimed: the run worktree volume is under its warning mark, or
/// the pool's own would refuse a new tree.
fn worktree_storage_needs_room(pools_root: &Path) -> bool {
    let root = run_worktree::run_worktrees_root();
    matches!(run_worktree::volume_available_bytes(&root), Some(bytes) if bytes < run_worktree::disk_warn_bytes())
        || run_worktree::new_worktree_storage_denied_reason(pools_root).is_some()
}

async fn reclaim_worktree_storage_for_registry(run_registry: &DaemonRunRegistry) {
    let live_cwds = live_registry_cwds(run_registry).await;
    let pool_liveness = live_repo_pool_state(run_registry).await;
    run_worktree::log_gc_outcome(
        &run_worktree::reclaim_worktree_storage_if_needed(&live_cwds, &pool_liveness).await,
    );
}

/// Windows starts no program in a working directory past MAX_PATH (260),
/// whatever LongPathsEnabled, the program's manifest or `core.longpaths` say;
/// CreateProcess then answers only "The directory name is invalid" (267).
/// Name the directory and its length instead.
fn windows_working_directory_too_long(error: &std::io::Error, cwd: &str) -> Option<String> {
    const ERROR_DIRECTORY: i32 = 267;
    // CreateProcess needs room for a trailing separator and the terminator.
    const MAX_WORKING_DIRECTORY_CHARS: usize = 258;
    let chars = cwd.encode_utf16().count();
    (cfg!(windows)
        && error.raw_os_error() == Some(ERROR_DIRECTORY)
        && chars > MAX_WORKING_DIRECTORY_CHARS)
        .then(|| {
            format!(
                "Windows cannot start the Agent in {cwd}: the folder path is {chars} characters, and Windows starts no program in a folder longer than {MAX_WORKING_DIRECTORY_CHARS} (MAX_PATH). Register a Workspace at a shorter path."
            )
        })
}

#[cfg(test)]
mod windows_working_directory_tests {
    use super::windows_working_directory_too_long;

    #[test]
    fn a_too_long_folder_is_named_with_its_length_on_windows_only() {
        let cwd = format!(r"C:\{}", "a".repeat(300));
        let invalid = std::io::Error::from_raw_os_error(267);
        let named = windows_working_directory_too_long(&invalid, &cwd);
        if cfg!(windows) {
            let reason = named.expect("named");
            assert!(reason.contains("303 characters"), "{reason}");
            assert!(reason.contains("longer than 258"), "{reason}");
        } else {
            assert!(named.is_none());
        }
        // A short folder or another error keeps the original cause.
        assert!(windows_working_directory_too_long(&invalid, r"C:\repo").is_none());
        let missing = std::io::Error::from_raw_os_error(2);
        assert!(windows_working_directory_too_long(&missing, &cwd).is_none());
    }
}

#[cfg(test)]
mod harness_launcher_preflight_tests {
    use super::{HARNESS_MISSING, format_harness_missing_message, harness_launcher_preflight};

    /// A launcher name no machine running these tests has installed.
    fn absent_preset() -> &'static xmatrix_cli_agent::AgentPreset {
        xmatrix_cli_agent::agent_presets()
            .iter()
            .find(|preset| {
                preset.install_hint.is_some()
                    && which::which_in(
                        &preset.runtime,
                        xmatrix_cli_agent::agent_spawn_path(Some("")),
                        std::env::temp_dir(),
                    )
                    .is_err()
                    && xmatrix_cli_agent::native_launcher_dirs(&preset.id).is_empty()
            })
            .expect("a preset whose launcher is not installed here")
    }

    #[test]
    fn a_missing_launcher_is_refused_by_name_before_the_wrapper_starts() {
        let preset = absent_preset();
        let root = std::env::temp_dir().join(format!("xmatrix-preflight-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&root).unwrap();
        let profile = root.to_string_lossy().into_owned();

        let refusal = harness_launcher_preflight(Some(&preset.id), &preset.runtime, Some(&profile))
            .expect_err("missing launcher")
            .to_string();
        assert!(refusal.starts_with(HARNESS_MISSING), "{refusal}");
        assert!(refusal.contains(&preset.display_name), "{refusal}");
        assert!(
            refusal.contains(preset.install_hint.as_deref().unwrap()),
            "{refusal}"
        );
        if cfg!(windows) {
            assert!(!refusal.contains("~/.local/bin"), "{refusal}");
            assert!(refusal.contains("PATH"), "{refusal}");
        } else {
            assert!(refusal.contains("~/.local/bin"), "{refusal}");
        }

        // The same launcher on the Run's PATH starts.
        let suffix = if cfg!(windows) { ".cmd" } else { "" };
        let launcher = root.join(format!("{}{suffix}", preset.runtime));
        std::fs::write(&launcher, b"fixture").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&launcher, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        harness_launcher_preflight(Some(&preset.id), &preset.runtime, Some(&profile))
            .expect("launcher on the Run's PATH");

        // A launcher inventory found by full path starts even off the PATH;
        // the same full path once removed is refused by name.
        let elsewhere = std::env::temp_dir().join(format!(
            "xmatrix-preflight-off-path-{}",
            uuid::Uuid::new_v4()
        ));
        std::fs::create_dir_all(&elsewhere).unwrap();
        let full = elsewhere.join(format!("{}{suffix}", preset.runtime));
        std::fs::write(&full, b"fixture").unwrap();
        let empty =
            std::env::temp_dir().join(format!("xmatrix-preflight-empty-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&empty).unwrap();
        let empty_profile = empty.to_string_lossy().into_owned();
        let full_runtime = full.to_string_lossy().into_owned();
        harness_launcher_preflight(Some(&preset.id), &full_runtime, Some(&empty_profile))
            .expect("full launcher path off the Run's PATH");
        std::fs::remove_file(&full).unwrap();
        let gone =
            harness_launcher_preflight(Some(&preset.id), &full_runtime, Some(&empty_profile))
                .expect_err("removed launcher")
                .to_string();
        assert!(gone.starts_with(HARNESS_MISSING), "{gone}");
        std::fs::remove_dir_all(elsewhere).unwrap();
        std::fs::remove_dir_all(empty).unwrap();

        // A registration's own command, or no preset, is not judged.
        harness_launcher_preflight(Some(&preset.id), "my-wrapper-xyz", Some(&profile)).unwrap();
        harness_launcher_preflight(None, &preset.runtime, Some("")).unwrap();
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn refused_harnesses_are_rejected_before_the_wrapper_starts() {
        for (preset, runtime) in [
            (Some("zcode"), "zcode"),
            (Some("custom"), "/usr/local/bin/zcode"),
            (None, "ZCODE.EXE"),
        ] {
            let refusal = harness_launcher_preflight(preset, runtime, Some(""))
                .expect_err("zcode must be refused")
                .to_string();
            assert!(
                refusal.starts_with(xmatrix_cli_agent::HARNESS_REFUSED),
                "{refusal}"
            );
            assert!(refusal.contains("ZCode"), "{refusal}");
        }
    }

    #[test]
    fn missing_launcher_message_uses_platform_specific_path_hint() {
        let codex = xmatrix_cli_agent::agent_preset_by_id("codex").expect("codex preset");
        let win_codex = format_harness_missing_message(codex, "codex", true);
        assert!(win_codex.starts_with(HARNESS_MISSING), "{win_codex}");
        assert!(!win_codex.contains("~/.local/bin"), "{win_codex}");
        assert!(
            win_codex
                .contains("Install it, or add its folder to PATH, then send the message again."),
            "{win_codex}"
        );

        let unix_codex = format_harness_missing_message(codex, "codex", false);
        assert!(
            unix_codex
                .contains("Install it, or link it into ~/.local/bin, then send the message again."),
            "{unix_codex}"
        );

        let opencode = xmatrix_cli_agent::agent_preset_by_id("opencode").expect("opencode preset");
        let win_opencode = format_harness_missing_message(opencode, "opencode", true);
        assert!(win_opencode.contains("Install it with `"), "{win_opencode}");
        assert!(!win_opencode.contains("~/.local/bin"), "{win_opencode}");
        assert!(
            win_opencode.contains("or add its folder to PATH"),
            "{win_opencode}"
        );
    }

    #[test]
    fn installer_directories_are_on_every_run_path() {
        let path = xmatrix_cli_agent::agent_spawn_path(Some("")).expect("spawn path");
        let dirs: Vec<_> = std::env::split_paths(&path).collect();
        for id in ["opencode", "kimi"] {
            for dir in xmatrix_cli_agent::native_launcher_dirs(id) {
                assert!(dirs.contains(&dir), "{id}: {}", dir.display());
            }
        }
    }
}
