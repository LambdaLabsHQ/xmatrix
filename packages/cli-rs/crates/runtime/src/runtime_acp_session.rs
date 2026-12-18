impl AcpSession {
    /// Every ACP vendor, Grok included, speaks JSON-RPC over the child's
    /// stdio: no loopback port to wait on, no server key to pass.
    async fn spawn(
        cmd: &str,
        cmd_args: &[String],
        cwd: Option<&str>,
        config: AcpVendorConfig,
    ) -> error::Result<Self> {
        Self::spawn_stdio_with_prefix_args(cmd, &[], cmd_args, cwd, config).await
    }

    async fn spawn_stdio_with_prefix_args(
        cmd: &str,
        prefix_args: &[String],
        cmd_args: &[String],
        cwd: Option<&str>,
        config: AcpVendorConfig,
    ) -> error::Result<Self> {
        let mut app_args = prefix_args.to_vec();
        app_args.extend(config.acp_spawn_args(cmd_args));
        let mut server = AppServerChild::spawn(
            cmd,
            &app_args,
            cwd,
            Stdio::piped(),
            "ACP agent stdio",
            |command| {
                command.stderr(Stdio::piped());
                // Headless background ACP runs must never pop open an interactive
                // desktop browser login tab (e.g. Cursor CLI `cursor_login` when
                // signed out or when a cached session has expired).
                command.env("NO_OPEN_BROWSER", "1");
                if let Some(inbox) =
                    crate::bound_goal_inbox_path().or_else(crate::goal_inbox_path_of_this_run)
                {
                    command.env(crate::GOAL_INBOX_ENV, inbox);
                }
            },
        )?;
        let stdin = server.take_stdin()?;
        let stderr_tail = server.tee_stderr();
        let AppServerChild {
            child,
            process_tree,
            stdout,
            ..
        } = server;
        let inbox = spawn_stdio_json_value_reader(stdout, config.display_name.clone());
        let goal_transcript = config
            .uses_antigravity_transcript
            .then(|| {
                crate::runtime_waiting::antigravity_brain_dir()
                    .map(AntigravityTranscriptGoalWatcher::new)
            })
            .flatten();

        let tracks_child_process_waits = config.tracks_child_process_waits;
        Ok(Self {
            write: AppServerWrite::Stdio(Arc::new(AsyncMutex::new(stdin))),
            inbox,
            process_tree,
            child,
            stderr_tail,
            next_id: 1,
            session_id: None,
            loaded_goal: None,
            current_goal: None,
            goal_transcript,
            auth_method_ids: Vec::new(),
            prompt_images: false,
            presentation: AgentPresentationFacts::default(),
            config,
            questions: Default::default(),
            background_tasks: crate::runtime_waiting::AcpBackgroundTasks::default(),
            cursor_bg_commands: crate::runtime_waiting::CursorBackgroundCommands::new(
                tracks_child_process_waits,
            ),
            activity: crate::runtime_channel_activity::AcpActivityObserver::default(),
            active_subagents: 0,
            subagent_read_reports: 0,
            running_background_commands: 0,
            tool_wait_threshold: crate::runtime_waiting::TOOL_WAIT_THRESHOLD,
            reactive_wakeup_settle: ACP_REACTIVE_WAKEUP_SETTLE,
            subagent_poll_interval: ACP_SUBAGENT_POLL_INTERVAL,
            subagent_wakeup_grace: ACP_SUBAGENT_WAKEUP_GRACE,
            timeout_cancel_grace: ACP_TIMEOUT_CANCEL_GRACE,
            control_request_timeout: None,
            inbox_closed: false,
            steered_prompts: AcpSteeredPrompts::default(),
            shared_goal: AcpSharedGoalState::default(),
        })
    }

    fn publish_background_tasks(&self) {
        if self.config.supports_background_tasks {
            write_current_run_background_tasks(Some(
                self.background_tasks
                    .count()
                    .saturating_add(self.active_subagents)
                    .saturating_add(self.running_background_commands),
            ));
        }
    }

    fn observe_activity(
        &mut self,
        update: &Value,
        relay: Option<&Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
        channel_id: Option<&str>,
    ) {
        if let (Some(relay), Some(channel_id)) = (relay, channel_id) {
            crate::runtime_channel_activity::observe_acp_activity(
                &mut self.activity,
                relay,
                channel_id,
                update,
            );
        }
    }

    fn goal_profile(&self) -> Option<AcpGoalProfile> {
        if self.presentation.commands_reported {
            return self.presentation.acp_goal_profile;
        }
        if self.config.flavor == AcpVendorFlavor::Grok {
            return Some(AcpGoalProfile::full());
        }
        None
    }

    fn goal_capabilities(&self) -> Vec<String> {
        self.goal_profile()
            .map(AcpGoalProfile::capabilities)
            .unwrap_or_default()
    }

    fn sync_shared_goal_profile(&self) {
        self.shared_goal.set_profile(self.goal_profile());
    }

    fn poll_goal_transcript(&mut self) -> Option<protocol::AgentGoalStatus> {
        let watcher = self.goal_transcript.as_mut()?;
        watcher
            .poll(self.session_id.as_deref())
            .then(|| watcher.current().cloned())
            .flatten()
    }

    fn observe_goal_from_update(&self, update: &Value) -> Option<protocol::AgentGoalStatus> {
        if let Some(hook) = self.config.goal_status_from_update {
            return hook(update);
        }
        self.goal_profile()
            .and_then(|_| acp_goal_status_from_session_update(update))
    }

    fn observe_goal_from_text(
        &self,
        text: &str,
        command: Option<&GoalCommand>,
        current_goal: Option<&protocol::AgentGoalStatus>,
    ) -> Option<protocol::AgentGoalStatus> {
        if let Some(hook) = self.config.goal_status_from_text {
            return hook(text, command)
                .or_else(|| acp_goal_status_from_assistant_text(text, command, current_goal));
        }
        self.goal_profile()
            .and_then(|_| acp_goal_status_from_assistant_text(text, command, current_goal))
    }

    fn has_active_subagents(&self) -> bool {
        self.active_subagents > 0
    }

    /// Subagents plus background commands the silent turn waits on.
    fn background_work_count(&self) -> u32 {
        self.active_subagents
            .saturating_add(self.running_background_commands)
    }

    /// Re-read Antigravity's running background commands for this session.
    /// Returns `true` when the count changed.
    fn refresh_running_background_commands(&mut self) -> bool {
        if !self.config.supports_background_tasks {
            return false;
        }
        let next = self
            .session_id
            .as_deref()
            .and_then(|session_id| {
                crate::runtime_waiting::antigravity_brain_dir().map(|brain_dir| {
                    crate::runtime_waiting::read_antigravity_running_task_count(
                        &brain_dir, session_id,
                    )
                })
            })
            .unwrap_or(0);
        let changed = self.running_background_commands != next;
        self.running_background_commands = next;
        changed
    }

    fn has_tracked_background_work(&self) -> bool {
        self.has_active_subagents()
            || self.running_background_commands > 0
            || !self.background_tasks.is_empty()
    }

    /// Re-read subagents + running background commands and prune stale promoted
    /// ACP tool entries so idle runs never retain ghost `backgroundTasks > 0`.
    fn refresh_background_work(&mut self) -> (AcpSubagentRefresh, bool) {
        let subagents = self.refresh_active_subagents();
        let commands_changed = self.refresh_running_background_commands();
        let pruned = self.background_tasks.prune_stale(
            unix_millis_now(),
            crate::runtime_waiting::ANTIGRAVITY_TASK_STALE_AFTER,
        );
        (subagents, subagents.changed || commands_changed || pruned)
    }

    fn refresh_active_subagents(&mut self) -> AcpSubagentRefresh {
        if !self.config.supports_background_tasks {
            return AcpSubagentRefresh::default();
        }
        let next = self
            .session_id
            .as_deref()
            .and_then(|session_id| {
                crate::runtime_waiting::antigravity_brain_dir().map(|brain_dir| {
                    crate::runtime_waiting::read_antigravity_subagent_state(&brain_dir, session_id)
                })
            })
            .unwrap_or_default();
        let prev_active = self.active_subagents;
        let prev_read_reports = self.subagent_read_reports;
        self.active_subagents = next.active_count;
        self.subagent_read_reports = next.read_report_count;
        AcpSubagentRefresh {
            active: next.active_count,
            changed: prev_active != next.active_count,
            dropped_to_zero_with_report: prev_active > 0
                && next.active_count == 0
                && next.read_report_count > prev_read_reports,
        }
    }

    fn clear_background_tasks(&mut self) {
        let had_any = !self.background_tasks.is_empty()
            || self.active_subagents > 0
            || self.running_background_commands > 0;
        self.background_tasks.clear();
        self.active_subagents = 0;
        self.subagent_read_reports = 0;
        self.running_background_commands = 0;
        if had_any {
            self.publish_background_tasks();
        }
    }

    fn read_antigravity_disk_activity(&self) -> crate::runtime_waiting::AntigravityDiskActivity {
        if !self.config.uses_antigravity_transcript {
            return crate::runtime_waiting::AntigravityDiskActivity::default();
        }
        self.session_id
            .as_deref()
            .and_then(|session_id| {
                crate::runtime_waiting::antigravity_brain_dir().map(|brain_dir| {
                    crate::runtime_waiting::read_antigravity_disk_activity(&brain_dir, session_id)
                })
            })
            .unwrap_or_default()
    }

    fn poll_child_exited(&mut self) -> Option<std::process::ExitStatus> {
        self.child.try_wait().ok().flatten()
    }

    async fn graceful_cancel_on_timeout(
        &mut self,
        session_id: &str,
        prompt_id: u64,
        latest_usage: &mut Option<protocol::LlmUsage>,
        latest_model: &mut Option<String>,
    ) -> AcpTimeoutCancelOutcome {
        if self
            .write_message(&acp_cancel_notification(session_id))
            .await
            .is_err()
        {
            return AcpTimeoutCancelOutcome::StreamClosed;
        }
        let deadline = Instant::now() + self.timeout_cancel_grace;
        loop {
            match tokio::time::timeout_at(deadline.into(), self.next_message()).await {
                Ok(Some(message)) => {
                    self.config
                        .presentation_adapter
                        .observe_acp(&message, &mut self.presentation);
                    self.sync_shared_goal_profile();
                    *latest_usage =
                        merge_llm_usage(latest_usage.take(), self.presentation.usage.clone());
                    *latest_model = self.presentation.model.clone().or(latest_model.take());
                    if acp_handle_server_request(self, &message)
                        .await
                        .ok()
                        .flatten()
                        .is_some()
                    {
                        continue;
                    }
                    let _ = self.steered_prompts.close(message.get("id"));
                    if acp_message_id_matches(message.get("id"), prompt_id) {
                        if let Some(result) = message.get("result") {
                            *latest_usage =
                                merge_llm_usage(latest_usage.take(), extract_llm_usage(result));
                        }
                        return AcpTimeoutCancelOutcome::UnwoundCleanly;
                    }
                }
                Ok(None) => {
                    self.inbox_closed = true;
                    return AcpTimeoutCancelOutcome::StreamClosed;
                }
                Err(_) => return AcpTimeoutCancelOutcome::Unresponsive,
            }
        }
    }

    #[cfg(test)]
    fn set_wait_timings(&mut self, tool_wait: Duration, reactive_settle: Duration) {
        self.tool_wait_threshold = tool_wait;
        self.reactive_wakeup_settle = reactive_settle;
        self.subagent_poll_interval = Duration::from_millis(50);
        self.subagent_wakeup_grace = Duration::from_millis(180);
        self.timeout_cancel_grace = Duration::from_millis(250);
    }

    #[cfg(test)]
    fn set_control_request_timeout(&mut self, timeout: Duration) {
        self.control_request_timeout = Some(timeout);
    }

    fn current_model(&self) -> Option<&str> {
        self.presentation.model.as_deref()
    }

    fn current_effort(&self) -> Option<&str> {
        self.presentation.effort.as_deref()
    }

    fn available_models(&self) -> &[protocol::AgentModelInfo] {
        &self.presentation.models
    }

    fn presentation_snapshot(&self, command_overlay: &[String]) -> AgentPresentationSnapshot {
        let mut snapshot = self
            .config
            .presentation_adapter
            .present(&self.presentation, command_overlay);
        if self.presentation.effort_config_id.is_none() {
            withdraw_effort_control(&mut snapshot);
        }
        snapshot
    }

    fn interrupter(&self) -> error::Result<AcpInterrupter> {
        self.sync_shared_goal_profile();
        Ok(AcpInterrupter {
            write: self.write.clone(),
            questions: self.questions.clone(),
            steered_prompts: self.steered_prompts.clone(),
            supports_mid_turn_steer: self.config.supports_mid_turn_steer,
            injects_mid_turn_steer: self.config.injects_mid_turn_steer,
            shared_goal: self.shared_goal.clone(),
            goal_turn_input: self.config.goal_turn_input,
            session_id: self.session_id.clone().ok_or_else(|| {
                CliError::Launch(format!(
                    "{} agent session not initialized",
                    self.config.log_name()
                ))
            })?,
        })
    }

    async fn write_message(&self, value: &Value) -> error::Result<()> {
        write_acp_message(&self.write, value).await
    }

    async fn request_inner(
        &mut self,
        method: &str,
        params: Option<Value>,
    ) -> Result<Value, AcpRequestError> {
        if method == "session/load" {
            self.loaded_goal = None;
        }
        let id = self.next_id;
        self.next_id += 1;
        let mut request = serde_json::json!({
            "jsonrpc": "2.0",
            "id": id,
            "method": method,
        });
        if let Some(params) = params {
            request["params"] = params;
        }
        self.write_message(&request)
            .await
            .map_err(|err| AcpRequestError {
                code: None,
                timed_out: false,
                detail: err.to_string(),
            })?;

        // Read from the live stream (not the backlog) so unmatched notifications
        // can be queued without being re-popped by the same wait loop.
        // Every control RPC has a bounded inactivity deadline so a wedged
        // `session/load`, `session/new`, or `initialize` cannot freeze the Run
        // forever; active `session/load` replay frames refresh the deadline.
        let timeout = acp_control_request_timeout(method, self.control_request_timeout);
        let mut deadline = Instant::now() + timeout;
        loop {
            let message = match tokio::time::timeout_at(deadline.into(), self.inbox.recv()).await {
                Ok(Some(message)) => message,
                Ok(None) => break,
                Err(_) => {
                    return Err(AcpRequestError {
                        code: None,
                        timed_out: true,
                        detail: with_stderr_tail(
                            format!(
                                "{} agent {method} timed out after {}s",
                                self.config.log_name(),
                                timeout.as_secs()
                            ),
                            &self.stderr_tail,
                        ),
                    });
                }
            };
            self.config
                .presentation_adapter
                .observe_acp(&message, &mut self.presentation);
            self.sync_shared_goal_profile();
            if acp_handle_server_request(self, &message)
                .await
                .map_err(|err| AcpRequestError {
                    code: None,
                    timed_out: false,
                    detail: err.to_string(),
                })?
                .is_some()
            {
                deadline = Instant::now() + timeout;
                continue;
            }
            if acp_is_session_load_replay(&request, &message) {
                // Presentation was observed above and server requests were answered.
                // History already lives in the provider session; do not retain it
                // for the next prompt or publish it as that turn's output.
                deadline = Instant::now() + timeout;
                if let Some(goal) = message
                    .pointer("/params/update")
                    .and_then(|update| self.observe_goal_from_update(update))
                {
                    self.loaded_goal = Some(goal);
                }
                continue;
            }
            if !acp_message_id_matches(message.get("id"), id) {
                self.inbox.defer(message).map_err(|err| AcpRequestError {
                    code: None,
                    timed_out: false,
                    detail: err.to_string(),
                })?;
                continue;
            }
            if let Some(error) = message.get("error") {
                return Err(AcpRequestError {
                    code: error.get("code").and_then(Value::as_i64),
                    timed_out: false,
                    detail: format!(
                        "{} agent {method} failed: {}",
                        self.config.log_name(),
                        acp_error_message(error)
                    ),
                });
            }
            return Ok(message.get("result").cloned().unwrap_or(Value::Null));
        }

        // The agent closed its stdout: whatever it printed on stderr last is
        // the only account of why, so the failure notice carries it.
        Err(AcpRequestError {
            code: None,
            timed_out: false,
            detail: with_stderr_tail(self.inbox.error().to_string(), &self.stderr_tail),
        })
    }

    async fn request(&mut self, method: &str, params: Option<Value>) -> error::Result<Value> {
        self.request_inner(method, params)
            .await
            .map_err(|err| CliError::Launch(err.detail))
    }

    /// Generic vendors skip `authenticate` up front; when the agent answers
    /// authRequired (-32000), most ACP servers treat `authenticate` as an
    /// interactive browser login flow, so we fail fast as signed out unless the
    /// vendor is allowlisted in `retries_auth_on_required` (Cursor CLI requires
    /// `authenticate(cursor_login)` to activate cached credentials and honors
    /// `NO_OPEN_BROWSER=1` when signed out).
    async fn request_inner_with_login_retry(
        &mut self,
        method: &str,
        params: Value,
    ) -> Result<Value, AcpRequestError> {
        match self.request_inner(method, Some(params.clone())).await {
            Ok(result) => Ok(result),
            Err(err)
                if self.config.authenticate.is_none()
                    && err.code == Some(ACP_AUTH_REQUIRED_CODE) =>
            {
                let display_name = self.config.display_name.clone();
                // It could not refresh its sign-in because the network failed:
                // logging in again cannot help.
                if crate::harness_network_failure(&err.detail) {
                    return Err(AcpRequestError {
                        code: err.code,
                        timed_out: false,
                        detail: acp_unreachable_service(&display_name, None, &err.detail),
                    });
                }
                if !self.config.retries_auth_on_required {
                    // When a vendor cannot refresh its token offline, check its
                    // sign-in service before blaming credentials.
                    if let Some(url) = self.config.service_probe_url
                        && !acp_service_reachable(url).await
                    {
                        return Err(AcpRequestError {
                            code: err.code,
                            timed_out: false,
                            detail: acp_unreachable_service(&display_name, Some(url), &err.detail),
                        });
                    }
                    return Err(AcpRequestError {
                        code: err.code,
                        timed_out: false,
                        detail: acp_authenticate_refusal(&display_name, &err.detail),
                    });
                }
                let method_id = acp_retry_auth_method(&self.auth_method_ids);
                // The agent itself said it needs credentials and refused the
                // ones it has: whatever its wording, that is a sign-in problem.
                // A method that answers only after someone signs in somewhere
                // (CodeBuddy's opens a browser login and waits) is one too.
                match tokio::time::timeout(
                    ACP_AUTH_RETRY_TIMEOUT,
                    self.request(
                        "authenticate",
                        Some(serde_json::json!({ "methodId": method_id })),
                    ),
                )
                .await
                {
                    Ok(answer) => answer.map(|_| ()).map_err(|err| AcpRequestError {
                        code: None,
                        timed_out: false,
                        detail: acp_authenticate_refusal(&display_name, &err.to_string()),
                    })?,
                    Err(_) => {
                        // A sign-in that cannot reach its vendor hangs the same
                        // way as one waiting for a person: look before saying so.
                        if let Some(url) = self.config.service_probe_url
                            && !acp_service_reachable(url).await
                        {
                            return Err(AcpRequestError {
                                code: None,
                                timed_out: true,
                                detail: acp_unreachable_service(
                                    &display_name,
                                    Some(url),
                                    &err.detail,
                                ),
                            });
                        }
                        return Err(AcpRequestError {
                            code: None,
                            timed_out: true,
                            detail: format!(
                                "{display_name} authentication required: it waits for a sign-in \
                                 (authenticate {method_id} did not answer)"
                            ),
                        });
                    }
                }
                self.request_inner(method, Some(params)).await
            }
            Err(err) => Err(err),
        }
    }

    async fn request_with_login_retry(
        &mut self,
        method: &str,
        params: Value,
    ) -> error::Result<Value> {
        self.request_inner_with_login_retry(method, params)
            .await
            .map_err(|err| CliError::Launch(err.detail))
    }

    async fn notify(&self, method: &str, params: Option<Value>) -> error::Result<()> {
        let mut notification = serde_json::json!({
            "jsonrpc": "2.0",
            "method": method,
        });
        if let Some(params) = params {
            notification["params"] = params;
        }
        self.write_message(&notification).await
    }

    async fn next_message(&mut self) -> Option<Value> {
        self.inbox.next().await
    }

    async fn initialize(
        &mut self,
        cwd: Option<&str>,
        resume_session_key: Option<&str>,
        resume_requested: bool,
        trusted_rules: Option<&str>,
    ) -> error::Result<AgentPresentationSnapshot> {
        self.handshake().await?;
        self.open_session(cwd, resume_session_key, resume_requested, trusted_rules)
            .await
    }

    /// Open and close a session nobody will use, so the agent has loaded what
    /// a session needs before a Run asks for its own. A warm `agy acp` opens
    /// a session in ~46ms against ~1.7s cold. When `prewarm_inference` is set
    /// (on explicit New Flow warm-up), sends one isolated static `ready` turn
    /// on this disposable session (never carrying user or Space text) to warm
    /// provider connection and prefix cache. A failure only means the Run's
    /// own session starts without that warm-up.
    async fn warm_up_session(&mut self, cwd: Option<&str>, prewarm_inference: bool) {
        let Ok(workspace_path) = app_server_workspace_path(cwd) else {
            return;
        };
        let params = acp_session_new_params(&workspace_path, None, self.config.trusted_rules);
        let session_result = match self.request("session/new", Some(params)).await {
            Ok(result) => result,
            Err(err) => {
                eprintln!(
                    "{} {} standby warm-up session failed: {err}",
                    "⚠".yellow().bold(),
                    self.config.display_name
                );
                return;
            }
        };
        if !prewarm_inference {
            return;
        }
        let Some(session_id) = session_result
            .get("sessionId")
            .and_then(Value::as_str)
            .filter(|id| !id.is_empty())
        else {
            return;
        };
        let prompt_params = serde_json::json!({
            "sessionId": session_id,
            "prompt": [{
                "type": "text",
                "text": "Reply with ready only. Do not run tools or call commands."
            }],
        });
        match tokio::time::timeout(
            Duration::from_secs(25),
            self.request("session/prompt", Some(prompt_params)),
        )
        .await
        {
            Ok(Ok(_)) => {}
            Ok(Err(err)) => {
                eprintln!(
                    "{} {} standby static pre-inference skipped: {err}",
                    "⚠".yellow().bold(),
                    self.config.display_name
                );
            }
            Err(_) => {
                eprintln!(
                    "{} {} standby static pre-inference timed out",
                    "⚠".yellow().bold(),
                    self.config.display_name
                );
            }
        }
    }

    /// `initialize` and, where the vendor wants it, `authenticate`: everything
    /// before a session, which needs no Run.
    async fn handshake(&mut self) -> error::Result<()> {
        let initialized = self
            .request_with_login_retry("initialize", acp_initialize_params())
            .await?;
        self.auth_method_ids = acp_auth_method_ids(&initialized);
        self.prompt_images = acp_prompt_images(&initialized);
        self.notify("notifications/initialized", None).await?;

        if let Some(authenticate) = self.config.authenticate.clone() {
            let method_id = authenticate
                .get("methodId")
                .and_then(Value::as_str)
                .unwrap_or("login")
                .to_string();
            if let Err(err) = self.request("authenticate", Some(authenticate)).await {
                eprintln!(
                    "{} {} authenticate({method_id}) failed: {err}; continuing if the agent already has credentials",
                    "⚠".yellow().bold(),
                    self.config.display_name
                );
            }
        }

        Ok(())
    }

    /// Open the Run's session: resume the one it names, or start a new one.
    async fn open_session(
        &mut self,
        cwd: Option<&str>,
        resume_session_key: Option<&str>,
        resume_requested: bool,
        trusted_rules: Option<&str>,
    ) -> error::Result<AgentPresentationSnapshot> {
        let workspace_path = app_server_workspace_path(cwd)?;
        let resume_namespace = self.config.resume_namespace.clone();
        let resume_session_id = resume_requested
            .then(|| load_acp_resume_session_id(&resume_namespace, resume_session_key))
            .flatten();
        let rules_channel = self.config.trusted_rules;
        let new_session_params =
            || acp_session_new_params(&workspace_path, trusted_rules, rules_channel);
        let result = if let Some(session_id) = resume_session_id.as_deref() {
            self.presentation.session_resumed = true;
            match self
                .request_inner_with_login_retry(
                    "session/load",
                    acp_session_load_params(
                        session_id,
                        &workspace_path,
                        trusted_rules,
                        rules_channel,
                    ),
                )
                .await
            {
                Ok(result) => {
                    eprintln!(
                        "{} Resumed {} ACP session {}",
                        "✓".green().bold(),
                        self.config.display_name,
                        session_id.dimmed()
                    );
                    result
                }
                Err(err) if err.timed_out => {
                    self.loaded_goal = None;
                    self.presentation.session_resumed = false;
                    return Err(CliError::Launch(format!(
                        "{} {ACP_SESSION_LOAD_TIMEOUT_MARKER} for {}: {}",
                        self.config.display_name, session_id, err.detail
                    )));
                }
                Err(err)
                    if crate::harness_signed_out_error(&err.detail)
                        || err.detail.contains(crate::HARNESS_UNREACHABLE_SERVICE)
                        || acp_client_no_longer_supported(&err.detail) =>
                {
                    self.loaded_goal = None;
                    self.presentation.session_resumed = false;
                    return Err(CliError::Launch(err.detail));
                }
                Err(err) => {
                    self.loaded_goal = None;
                    self.presentation.session_resumed = false;
                    eprintln!(
                        "{} {} session/load failed for {}: {}; starting a new session",
                        "⚠".yellow().bold(),
                        self.config.display_name,
                        session_id.dimmed(),
                        err.detail
                    );
                    self.request_with_login_retry("session/new", new_session_params())
                        .await?
                }
            }
        } else {
            self.request_with_login_retry("session/new", new_session_params())
                .await?
        };
        let session_id = result
            .get("sessionId")
            .and_then(Value::as_str)
            .map(str::to_string)
            .or(resume_session_id)
            .ok_or_else(|| {
                CliError::Launch(format!(
                    "{} agent session open missing sessionId",
                    self.config.log_name()
                ))
            })?;
        save_acp_resume_session_id(&resume_namespace, resume_session_key, Some(&session_id))?;
        self.session_id = Some(session_id);
        self.observe_post_open_commands(ACP_POST_OPEN_COMMANDS_WAIT)
            .await;
        self.sync_shared_goal_profile();
        if self.presentation.session_resumed
            && let Some(goal) = self.poll_goal_transcript()
        {
            self.loaded_goal = Some(goal);
        }
        Ok(self.presentation_snapshot(&[]))
    }

    /// ACP agents (including Antigravity, OpenCode, and Kilo) commonly emit the
    /// session's initial `available_commands_update` notification right after
    /// answering `session/new` or `session/load`. Wait briefly so startup
    /// presentation, `goal.*` capabilities, `supports_self_goal` bootstrap, and
    /// an initial `/goal` summon observe it without blocking agents that never
    /// send one.
    async fn observe_post_open_commands(&mut self, window: Duration) {
        if self.presentation.commands_reported || self.inbox_closed {
            return;
        }
        let deadline = Instant::now() + window;
        while !self.presentation.commands_reported {
            match tokio::time::timeout_at(deadline.into(), self.inbox.recv()).await {
                Ok(Some(message)) => {
                    self.config
                        .presentation_adapter
                        .observe_acp(&message, &mut self.presentation);
                    let is_commands_update = message.get("method").and_then(Value::as_str)
                        == Some("session/update")
                        && message
                            .pointer("/params/update/sessionUpdate")
                            .and_then(Value::as_str)
                            == Some("available_commands_update");
                    if !is_commands_update {
                        let _ = self.inbox.defer(message);
                    }
                }
                Ok(None) => {
                    self.inbox_closed = true;
                    break;
                }
                Err(_) => break,
            }
        }
    }

    async fn set_model(&mut self, model_id: &str) -> error::Result<String> {
        let model_id = model_id.trim();
        if model_id.is_empty() {
            return Err(CliError::Launch(format!(
                "{} model id is empty",
                self.config.display_name
            )));
        }
        let session_id = self.session_id.clone().ok_or_else(|| {
            CliError::Launch(format!(
                "{} agent session not initialized",
                self.config.log_name()
            ))
        })?;
        if self.presentation.model.as_deref() == Some(model_id) {
            return Ok(model_id.to_string());
        }
        // Native config selection returns the complete model-dependent controls.
        // Cursor's legacy session/set_model returns {}, leaving effort stale.
        // A catalog id the model control does not list is the harness's own
        // session/set_model id: Antigravity lists `gemini-4-hydrogen-medium`
        // in availableModels, while its `model` control takes only
        // `gemini-4-hydrogen` and sets the level through `thought_level`.
        let parameters = self.presentation.parameters.as_deref().unwrap_or_default();
        let catalog_only = self.presentation.models.iter().any(|m| m.id == model_id);
        let model_config_id = parameters
            .iter()
            .find(|parameter| matches!(parameter.id.as_str(), "model" | "models"))
            .filter(|parameter| {
                !catalog_only
                    || crate::harness_parameters::validate(parameters, &parameter.id, model_id)
                        .is_ok()
            })
            .map(|parameter| parameter.id.clone());
        if let Some(config_id) = model_config_id {
            return self.set_parameter(&config_id, model_id).await;
        }
        self.presentation.lock_starting_models();
        let result = self
            .request(
                "session/set_model",
                Some(serde_json::json!({
                    "sessionId": session_id,
                    "modelId": model_id,
                })),
            )
            .await?;
        let selected = result
            .get("_meta")
            .and_then(|meta| meta.get("model"))
            .and_then(|model| model.get("Ok"))
            .and_then(Value::as_str)
            .and_then(clean_run_model)
            .unwrap_or_else(|| model_id.to_string());
        self.presentation.model = Some(selected.clone());
        Ok(selected)
    }

    async fn set_parameter(&mut self, id: &str, value: &str) -> error::Result<String> {
        let parameters = self.presentation.parameters.as_deref().unwrap_or_default();
        let parameter =
            crate::harness_parameters::validate(parameters, id, value).map_err(CliError::Launch)?;
        let value = crate::harness_parameters::canonical_value(parameter, value)
            .unwrap()
            .to_string();
        let boolean = parameter.kind == Some(protocol::HarnessParameterKind::Boolean);
        let mut params = serde_json::json!({ "configId": id, "value": value });
        if boolean {
            params["type"] = serde_json::json!("boolean");
            params["value"] = serde_json::json!(
                value.eq_ignore_ascii_case("true") || value.eq_ignore_ascii_case("on")
            );
        }
        let session_id = self
            .session_id
            .clone()
            .ok_or_else(|| CliError::Launch("ACP session not initialized".into()))?;
        self.presentation.lock_starting_models();
        let result = self
            .request(
                "session/set_config_option",
                Some({
                    params["sessionId"] = serde_json::json!(session_id);
                    params
                }),
            )
            .await?;
        if !result
            .get("configOptions")
            .or_else(|| result.get("config_options"))
            .is_some_and(Value::is_array)
        {
            self.presentation.parameters = Some(Vec::new());
            return Err(CliError::Launch(
                "Harness did not return a parameter snapshot".into(),
            ));
        }
        self.config
            .presentation_adapter
            .observe_acp(&result, &mut self.presentation);
        // A successful RPC is insufficient: the returned complete snapshot must confirm the value.
        let confirmed = self
            .presentation
            .parameters
            .as_deref()
            .unwrap_or_default()
            .iter()
            .find(|p| p.id == id)
            .and_then(|p| p.current_value.as_deref());
        if confirmed != Some(value.as_str()) {
            return Err(CliError::Launch(
                "Harness did not confirm the selected parameter value".into(),
            ));
        }
        Ok(value.to_string())
    }

    async fn set_effort(&mut self, effort: &str) -> error::Result<String> {
        let effort = effort.trim();
        if effort.is_empty() {
            return Err(CliError::Launch(format!(
                "{} effort is empty",
                self.config.display_name
            )));
        }
        let config_id = self.presentation.effort_config_id.clone().ok_or_else(|| {
            CliError::Launch(format!(
                "{} does not advertise an ACP effort control",
                self.config.display_name
            ))
        })?;
        self.set_parameter(&config_id, effort).await
    }

    /// Show a form elicitation as a card and park it for the answer; with no
    /// channel to show it in, or no question in it, cancel it at once.
    /// Returns `(request_key, prompt)` when parked so the turn can track it as
    /// a wait until answered.
    async fn park_acp_question(
        &mut self,
        message: &Value,
        relay: Option<&Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
        channel_id: Option<&str>,
    ) -> error::Result<Option<(String, String)>> {
        let id = message.get("id").cloned().unwrap_or(Value::Null);
        let params = message.get("params").cloned().unwrap_or(Value::Null);
        let questions = crate::runtime_harness_questions::acp_questions(&params);
        match (relay, channel_id) {
            (Some(relay), Some(channel_id)) if !questions.is_empty() => {
                let key = params
                    .get("elicitationId")
                    .and_then(Value::as_str)
                    .map(ToString::to_string)
                    .unwrap_or_else(|| format!("acp-{}", uuid::Uuid::new_v4()));
                let prompt = questions[0].prompt.clone();
                let card = crate::runtime_harness_questions::publish_questionnaire(
                    relay,
                    channel_id,
                    crate::runtime_harness_questions::questionnaire_message(
                        &self.config.trace_source,
                        &self.config.display_name,
                        &key,
                        &questions,
                    ),
                );
                self.questions.park(key.clone(), (id, params), card);
                Ok(Some((key, prompt)))
            }
            _ => {
                self.write_message(&acp_result(id, serde_json::json!({ "action": "cancel" })))
                    .await?;
                Ok(None)
            }
        }
    }

    /// In `ask` access a permission request waits on a person: show it as a
    /// card with the answers the agent offers and park it. A plain `xmatrix`
    /// command is allowed at once, and with no channel to ask in, or no
    /// answer to offer, the request is cancelled.
    /// Returns `(request_key, prompt)` when parked so the turn can track it as
    /// a wait until answered.
    async fn park_acp_permission(
        &mut self,
        message: &Value,
        relay: Option<&Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
        channel_id: Option<&str>,
    ) -> error::Result<Option<(String, String)>> {
        use crate::runtime_harness_questions as questions;
        let id = message.get("id").cloned().unwrap_or(Value::Null);
        let params = message.get("params").cloned().unwrap_or(Value::Null);
        let options = params.get("options").and_then(Value::as_array).map(Vec::as_slice).unwrap_or(&[]);
        if questions::acp_permission_command(&params).is_some_and(|command| questions::is_plain_xmatrix_command(&command))
            && let Some(option_id) = acp_select_permission_option_id(options)
        {
            let allowed = serde_json::json!({ "outcome": { "outcome": "selected", "optionId": option_id } });
            self.write_message(&acp_result(id, allowed)).await?;
            return Ok(None);
        }
        match (relay, channel_id, questions::acp_permission_question(&params)) {
            (Some(relay), Some(channel_id), Some(question)) => {
                let key = format!("acp-permission-{}", uuid::Uuid::new_v4());
                let prompt = question.prompt.clone();
                let card = questions::publish_questionnaire(
                    relay,
                    channel_id,
                    questions::questionnaire_message(
                        &self.config.trace_source,
                        &self.config.display_name,
                        &key,
                        &[question],
                    ),
                );
                self.questions.park(key.clone(), (id, params), card);
                Ok(Some((key, prompt)))
            }
            _ => {
                let cancelled = questions::acp_permission_outcome(&params, None)
                    .unwrap_or_else(|| serde_json::json!({ "outcome": { "outcome": "cancelled" } }));
                self.write_message(&acp_result(id, cancelled)).await?;
                Ok(None)
            }
        }
    }

    async fn handle_turn_server_request(
        &mut self,
        message: &Value,
        relay: Option<&Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
        channel_id: Option<&str>,
    ) -> error::Result<AcpTurnServerRequest> {
        if message.get("method").and_then(Value::as_str) == Some("elicitation/create")
            && message.get("id").is_some()
        {
            return Ok(match self.park_acp_question(message, relay, channel_id).await? {
                Some((key, prompt)) => AcpTurnServerRequest::ParkedQuestion { key, prompt },
                None => AcpTurnServerRequest::Handled,
            });
        }
        if message
            .get("method")
            .and_then(Value::as_str)
            .is_some_and(|method| method.contains("permission"))
            && message.get("id").is_some()
            && message.get("result").is_none()
            && message.get("error").is_none()
            && !launch_access().approves_requests
        {
            return Ok(
                match self.park_acp_permission(message, relay, channel_id).await? {
                    Some((key, prompt)) => AcpTurnServerRequest::ParkedQuestion { key, prompt },
                    None => AcpTurnServerRequest::Handled,
                },
            );
        }
        if acp_handle_server_request(self, message).await?.is_some() {
            return Ok(AcpTurnServerRequest::Handled);
        }
        Ok(AcpTurnServerRequest::NotHandled)
    }

    async fn wait_for_cancelling_prompt_retry(
        &mut self,
        delay: Duration,
    ) -> error::Result<AcpCancelRetryWait> {
        let deadline = Instant::now() + delay;
        loop {
            if self.steered_prompts.is_interrupt_requested() {
                return Ok(AcpCancelRetryWait::Interrupted);
            }
            if Instant::now() >= deadline {
                return Ok(AcpCancelRetryWait::RetryNow);
            }
            match tokio::time::timeout_at(deadline.into(), self.next_message()).await {
                Err(_) => {
                    return Ok(if self.steered_prompts.is_interrupt_requested() {
                        AcpCancelRetryWait::Interrupted
                    } else {
                        AcpCancelRetryWait::RetryNow
                    });
                }
                Ok(None) => return Ok(AcpCancelRetryWait::InboxClosed),
                Ok(Some(msg)) => {
                    self.config
                        .presentation_adapter
                        .observe_acp(&msg, &mut self.presentation);
                    self.sync_shared_goal_profile();
                    if acp_handle_server_request(self, &msg).await?.is_some() {
                        continue;
                    }
                    // A JSON-RPC response for a prior prompt means the
                    // cancelling prompt finished winding down; retry now.
                    if msg.get("id").is_some()
                        && (msg.get("result").is_some() || msg.get("error").is_some())
                    {
                        return Ok(AcpCancelRetryWait::RetryNow);
                    }
                }
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    async fn submit_turn(
        &mut self,
        text: &str,
        content_blocks: Vec<Value>,
        model: Option<&str>,
        goal_command: Option<&GoalCommand>,
        agent: &protocol::SerializedAgent,
        trace_relay: Option<&Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
        trace_channel_id: Option<&str>,
        runtime_state: Option<&AgentRuntimeStateTracker>,
    ) -> error::Result<CodexTurnResult> {
        let session_id = self.session_id.clone().ok_or_else(|| {
            CliError::Launch(format!(
                "{} agent session not initialized",
                self.config.log_name()
            ))
        })?;
        let trace_source = self.config.trace_source.clone();
        let trace = TurnTrace {
            relay: trace_relay,
            channel_id: trace_channel_id,
            source: &trace_source,
            agent,
        };
        let display_name = self.config.display_name.clone();
        if let Some(model) = model.map(str::trim).filter(|value| !value.is_empty())
            && let Err(err) = self.set_model(model).await {
                eprintln!(
                    "{} {} could not select model '{model}' before turn: {err}",
                    "⚠".yellow().bold(),
                    display_name
                );
            }
        // Allocate the JSON-RPC prompt id first so every llm_trace event for this
        // turn shares a stable turnId. Without threadId/turnId, the web detail
        // view keys unscoped deltas by event id and renders each chunk as its
        // own one-token Output card (vertical Chinese/token lines).
        let id = self.next_id;
        self.next_id += 1;
        let turn_id = id.to_string();
        let turn_ids = AcpTurnIds {
            session_id: &session_id,
            turn_id: &turn_id,
        };
        // A new turn is running: clear any between-turns background wait while
        // the model works; prune stale promoted entries and re-read disk state
        // so ghost counts from earlier turns do not bleed into this turn.
        if self.config.supports_background_tasks {
            let (_, changed) = self.refresh_background_work();
            if changed {
                self.publish_background_tasks();
            }
        }
        self.cursor_bg_commands.begin_turn(self.child.id());
        report_runtime_waiting(trace_relay, runtime_state, None);
        trace
            .send(
                "turn_started",
                None,
                self.presentation.model.clone(),
                turn_ids.payload(serde_json::json!({ "input": redact_data_urls(text) })),
            )
            .await;

        let prompt_blocks = acp_prompt_blocks(content_blocks, self.prompt_images);
        let mut prompt_id = id;
        let request = serde_json::json!({
            "jsonrpc": "2.0",
            "id": prompt_id,
            "method": "session/prompt",
            "params": {
                "sessionId": session_id.clone(),
                "prompt": prompt_blocks.clone(),
            },
        });
        self.steered_prompts.clear_open();
        let _steer_turn_guard = self.steered_prompts.turn_guard();
        let shared_goal = self.shared_goal.clone();
        shared_goal.set_profile(self.goal_profile());
        shared_goal.set_current_goal(self.current_goal.clone());
        shared_goal.clear_pending_steered();
        let _active_goal_guard = shared_goal.begin_turn_goal_command(goal_command.cloned());
        let stderr_revision_before = self.stderr_tail.revision();
        let require_non_empty =
            runtime_state.is_some_and(AgentRuntimeStateTracker::active_turn_is_norn_request);
        self.write_message(&request).await?;
        crate::runtime_wake_metrics::record_acp_prompt_sent();
        // Whether this turn's own prompt has answered; a prompt joined to the
        // turn later makes the agent answer it early with `end_turn`.
        let mut prompt_answered = false;
        let mut last_ok_result: Option<Value> = None;
        let mut cancelling_retry_started: Option<Instant> = None;
        let mut cancelling_retry_attempt: usize = 0;
        let mut awaiting_retry_acceptance = false;

        let mut output = String::new();
        let mut latest_usage = self.presentation.usage.clone();
        let mut latest_model = self.presentation.model.clone();
        let mut active_goal_command: Option<GoalCommand> = goal_command.cloned();
        let mut latest_goal: Option<protocol::AgentGoalStatus> = None;
        let mut published_goal: Option<protocol::AgentGoalStatus> = self.current_goal.clone();
        let absorb_steered_goals = |active_goal_command: &mut Option<GoalCommand>,
                                        latest_goal: &mut Option<protocol::AgentGoalStatus>,
                                        published_goal: &mut Option<protocol::AgentGoalStatus>| {
            for (command, optimistic) in shared_goal.drain_steered_updates() {
                *active_goal_command = Some(command);
                if let Some(next_goal) = optimistic {
                    *latest_goal = Some(next_goal.clone());
                    let wire_goal =
                        (!goal_status_represents_absence(&next_goal)).then_some(next_goal);
                    *published_goal = wire_goal;
                }
            }
        };
        let publish_live_goal = |next_goal: protocol::AgentGoalStatus,
                                     latest_goal: &mut Option<protocol::AgentGoalStatus>,
                                     published_goal: &mut Option<protocol::AgentGoalStatus>| {
            let changed = published_goal.as_ref().is_none_or(|prev| {
                prev.active != next_goal.active
                    || prev.status != next_goal.status
                    || prev.objective != next_goal.objective
                    || prev.reason != next_goal.reason
                    || prev.iteration_count != next_goal.iteration_count
            });
            *latest_goal = Some(next_goal.clone());
            let wire_goal = (!goal_status_represents_absence(&next_goal)).then_some(next_goal);
            *published_goal = wire_goal.clone();
            shared_goal.set_current_goal(wire_goal.clone());
            if changed {
                publish_bound_goal_state(wire_goal.as_ref());
                if let Some(relay) = trace_relay {
                    send_presence(relay, None, PresencePatch::default().goal(wire_goal));
                }
            }
        };
        let rollback_steer = |rollback: &AcpSteerRollback,
                              active_goal_command: &mut Option<GoalCommand>,
                              latest_goal: &mut Option<protocol::AgentGoalStatus>,
                              published_goal: &mut Option<protocol::AgentGoalStatus>| {
            if let Some(msg_id) = rollback.joined_source_message_id.as_deref()
                && let Some(runtime_state) = runtime_state
            {
                runtime_state.unjoin_message_turn_source(msg_id);
            }
            if let Some(previous_goal) = rollback.rollback_goal.clone() {
                *active_goal_command = goal_command.cloned();
                *latest_goal = previous_goal.clone();
                *published_goal = previous_goal.clone();
                shared_goal.clear_pending_steered();
                shared_goal.set_active_goal_command(goal_command.cloned());
                shared_goal.set_current_goal(previous_goal.clone());
                publish_bound_goal_state(previous_goal.as_ref());
                if let Some(relay) = trace_relay {
                    send_presence(
                        relay,
                        None,
                        PresencePatch::default().goal(previous_goal),
                    );
                }
            }
        };
        let turn_timeout = acp_turn_timeout(self.config.turn_timeout_env);
        let mut tool_waits = crate::runtime_waiting::ToolWaits::new(self.tool_wait_threshold);
        let mut daemon_tool_ids: HashSet<String> = HashSet::new();
        let mut parked_question_keys: Vec<String> = Vec::new();
        let mut last_event_at = Instant::now();
        // When the agent last said anything; unlike `last_event_at`, a wait
        // that extends the turn deadline does not move it.
        let mut quiet_since = (last_event_at, unix_millis_now());
        let mut next_subagent_poll = last_event_at;
        let mut saw_output = false;
        let mut saw_tool_call = false;
        let mut saw_thought = false;
        let mut saw_plan = false;
        let mut last_error_notice: Option<String> = None;
        let mut saw_command_wait_extension = false;
        let mut last_disk_progress_nanos = self
            .read_antigravity_disk_activity()
            .latest_progress_nanos;
        let mut has_recent_undelivered_wakeup = false;
        loop {
            prune_answered_acp_question_waits(
                &self.questions,
                &mut parked_question_keys,
                &mut tool_waits,
            );
            let now = Instant::now();
            // Antigravity spawns subagents with a tool call it completes at
            // once, then can keep the turn open, silent, until they report.
            // Once the turn has been quiet a while, read their state so that
            // silence reports as a wait on them rather than as no progress.
            let quiet_long =
                now.saturating_duration_since(quiet_since.0) >= self.tool_wait_threshold;
            // The same holds for background commands: their tool call ends
            // when they move to the background, and the turn stays silent
            // until they finish. Also observe local transcript/steps disk
            // activity so workflows and internal multi-step work don't trip
            // false stalls.
            if quiet_long && now >= next_subagent_poll {
                if self.config.supports_background_tasks {
                    let (_, changed) = self.refresh_background_work();
                    if changed {
                        self.publish_background_tasks();
                    }
                }
                self.cursor_bg_commands.refresh(self.child.id());
                if self.config.uses_antigravity_transcript {
                    let disk = self.read_antigravity_disk_activity();
                    has_recent_undelivered_wakeup = disk.has_recent_undelivered_wakeup;
                    if let Some(ts) = disk.latest_progress_nanos
                        && last_disk_progress_nanos.is_none_or(|prev| ts > prev)
                    {
                        last_disk_progress_nanos = Some(ts);
                        if now.saturating_duration_since(quiet_since.0)
                            < crate::runtime_waiting::SILENT_COMMAND_WAIT_MAX
                        {
                            last_event_at = now;
                        }
                    }
                }
                next_subagent_poll = now + self.subagent_poll_interval;
            }
            let subagent_wait = (quiet_long && self.background_work_count() > 0)
                .then(|| {
                    crate::runtime_waiting::background_wait(
                        self.background_work_count(),
                        &[],
                        quiet_since.1,
                    )
                })
                .flatten();
            let cursor_bg_wait = quiet_long
                .then(|| self.cursor_bg_commands.waiting())
                .flatten();
            report_runtime_waiting(
                trace_relay,
                runtime_state,
                tool_waits
                    .waiting(now)
                    .or(subagent_wait)
                    .or(cursor_bg_wait),
            );
            let turn_deadline = last_event_at + turn_timeout;
            // Poll liveness periodically once quiet for ALL ACP vendors so a
            // crashed child whose grandchild inherited stdout is detected in
            // seconds rather than waiting out the full turn timeout.
            let liveness_check = Some(next_subagent_poll.max(quiet_since.0 + self.tool_wait_threshold));
            let wake_at = [tool_waits.deadline(now), liveness_check]
                .into_iter()
                .flatten()
                .filter(|deadline| *deadline < turn_deadline)
                .min()
                .unwrap_or(turn_deadline);
            let questions = self.questions.clone();
            let next = tokio::select! {
                result = tokio::time::timeout_at(wake_at.into(), self.next_message()) => Some(result),
                () = questions.changed(), if !parked_question_keys.is_empty() => None,
            };
            let Some(result) = next else {
                continue;
            };
            let message = match result {
                Ok(Some(message)) => {
                    last_event_at = Instant::now();
                    quiet_since = (last_event_at, unix_millis_now());
                    saw_command_wait_extension = false;
                    message
                }
                Ok(None) => {
                    absorb_steered_goals(
                        &mut active_goal_command,
                        &mut latest_goal,
                        &mut published_goal,
                    );
                    self.current_goal = published_goal.clone();
                    self.inbox_closed = true;
                    self.clear_background_tasks();
                    self.cursor_bg_commands.clear();
                    report_runtime_waiting(trace_relay, runtime_state, None);
                    let externally_terminated = self
                        .poll_child_exited()
                        .is_some_and(crate::runtime_claude_turn::exit_status_signal_terminated);
                    if self.inbox.has_failure() {
                        let detail =
                            with_stderr_tail(self.inbox.error().to_string(), &self.stderr_tail);
                        return Ok(acp_emit_failed_turn(
                            &trace,
                            &turn_ids,
                            output,
                            !externally_terminated && self.inbox.retryable(),
                            detail.clone(),
                            detail,
                            latest_usage,
                            latest_goal,
                            latest_model,
                            Some(AcpTurnRecoveryHint {
                                kind: AcpRecoveryKind::StreamClosed,
                                saw_output,
                                saw_tool_call,
                                externally_terminated,
                            }),
                        )
                        .await);
                    }
                    break;
                }
                Err(_) => {
                    if let Some(status) = self.poll_child_exited() {
                        absorb_steered_goals(
                            &mut active_goal_command,
                            &mut latest_goal,
                            &mut published_goal,
                        );
                        self.current_goal = published_goal.clone();
                        self.inbox_closed = true;
                        self.clear_background_tasks();
                        self.cursor_bg_commands.clear();
                        tool_waits.clear();
                        report_runtime_waiting(trace_relay, runtime_state, None);
                        let externally_terminated =
                            crate::runtime_claude_turn::exit_status_signal_terminated(status);
                        let error = with_stderr_tail(
                            format!(
                                "{display_name} ACP process exited unexpectedly ({status}) while stdout remained open"
                            ),
                            &self.stderr_tail,
                        );
                        return Ok(acp_emit_failed_turn(
                            &trace,
                            &turn_ids,
                            output,
                            !externally_terminated,
                            error.clone(),
                            error,
                            latest_usage,
                            latest_goal,
                            latest_model,
                            Some(AcpTurnRecoveryHint {
                                kind: AcpRecoveryKind::ChildExitedWithOpenStdout,
                                saw_output,
                                saw_tool_call,
                                externally_terminated,
                            }),
                        )
                        .await);
                    }
                    if Instant::now() < turn_deadline {
                        // Woke up because a tool wait crossed its threshold or for periodic liveness polling.
                        continue;
                    }
                    // The agent is silent because it waits on its person, or on
                    // subagents still working for this turn.
                    if self.questions.any() || self.has_active_subagents() {
                        last_event_at = Instant::now();
                        continue;
                    }
                    // The agent is silent because a command it started is still
                    // running, local Antigravity disk activity is actively
                    // advancing, or a fresh wakeup message is waiting in
                    // `messages/undelivered/`. Bounded by `SILENT_COMMAND_WAIT_MAX`.
                    let within_silent_cap = Instant::now()
                        .saturating_duration_since(quiet_since.0)
                        < crate::runtime_waiting::SILENT_COMMAND_WAIT_MAX;
                    let disk_active = if within_silent_cap && self.config.uses_antigravity_transcript
                    {
                        let disk = self.read_antigravity_disk_activity();
                        has_recent_undelivered_wakeup = disk.has_recent_undelivered_wakeup;
                        let advanced = disk
                            .latest_progress_nanos
                            .is_some_and(|ts| last_disk_progress_nanos.is_none_or(|prev| ts > prev));
                        if advanced {
                            last_disk_progress_nanos = disk.latest_progress_nanos;
                        }
                        advanced || has_recent_undelivered_wakeup
                    } else {
                        false
                    };
                    if self.config.supports_background_tasks {
                        let (_, changed) = self.refresh_background_work();
                        if changed {
                            self.publish_background_tasks();
                        }
                    }
                    self.cursor_bg_commands.refresh(self.child.id());
                    let has_active_open_tool = if self.config.uses_antigravity_transcript {
                        tool_waits.has_fresh_open_except(
                            &daemon_tool_ids,
                            Instant::now(),
                            crate::runtime_waiting::ANTIGRAVITY_TASK_STALE_AFTER,
                        )
                    } else {
                        tool_waits.has_open_except(&daemon_tool_ids)
                    };
                    if within_silent_cap
                        && (has_active_open_tool
                            || !self.background_tasks.is_empty()
                            || disk_active
                            || (self.config.supports_background_tasks
                                && self.background_work_count() > 0)
                            || self.cursor_bg_commands.has_running())
                    {
                        saw_command_wait_extension = true;
                        last_event_at = Instant::now();
                        continue;
                    }

                    // True silence stall: two-phase teardown.
                    // Phase 1: emit diagnostic trace and send `session/cancel`
                    // so a healthy process stuck on one request can unwind cleanly
                    // without SIGKILLing its session state.
                    // Phase 2: escalate to process restart only if unresponsive.
                    absorb_steered_goals(
                        &mut active_goal_command,
                        &mut latest_goal,
                        &mut published_goal,
                    );
                    self.current_goal = published_goal.clone();
                    let quiet_secs = Instant::now()
                        .saturating_duration_since(quiet_since.0)
                        .as_secs();
                    let elapsed_quiet_secs = quiet_secs.max(turn_timeout.as_secs());
                    let (wait_context, stall_code) = if saw_command_wait_extension {
                        (
                            " while waiting on a stalled background command or tool",
                            "acp_background_command_stalled",
                        )
                    } else {
                        ("", "acp_turn_stalled")
                    };
                    trace
                        .send(
                            "runtime_event",
                            latest_usage.clone(),
                            latest_model.clone(),
                            turn_ids.payload(serde_json::json!({
                                "category": "stall",
                                "status": "warning",
                                "summary": format!(
                                    "{display_name} ACP turn silent for {elapsed_quiet_secs}s{wait_context}; sending session/cancel before recovery"
                                ),
                                "details": {
                                    "quietSecs": elapsed_quiet_secs,
                                    "timeoutSecs": turn_timeout.as_secs(),
                                    "stallCode": stall_code,
                                    "sawCommandWaitExtension": saw_command_wait_extension,
                                    "activeSubagents": self.active_subagents,
                                    "runningBackgroundCommands": self.running_background_commands,
                                    "runningChildCommands": self.cursor_bg_commands.count(),
                                    "openBackgroundTasks": self.background_tasks.count(),
                                    "recentUndeliveredWakeup": has_recent_undelivered_wakeup,
                                    "stderrTail": self.stderr_tail.text(),
                                },
                            })),
                        )
                        .await;
                    let cancel_outcome = self
                        .graceful_cancel_on_timeout(
                            &session_id,
                            prompt_id,
                            &mut latest_usage,
                            &mut latest_model,
                        )
                        .await;
                    let (restart_after_turn, recovery_kind, outcome_note) = match cancel_outcome {
                        AcpTimeoutCancelOutcome::UnwoundCleanly => (
                            false,
                            AcpRecoveryKind::TimedOutUnwound,
                            "unwound cleanly after session/cancel".to_string(),
                        ),
                        AcpTimeoutCancelOutcome::StreamClosed => (
                            true,
                            AcpRecoveryKind::TimedOutRestarted,
                            "stream closed during session/cancel; restarting session".to_string(),
                        ),
                        AcpTimeoutCancelOutcome::Unresponsive => (
                            true,
                            AcpRecoveryKind::TimedOutRestarted,
                            format!(
                                "did not respond to session/cancel within {}s; restarting session",
                                self.timeout_cancel_grace.as_secs().max(1)
                            ),
                        ),
                    };
                    let error = with_stderr_tail(
                        format!(
                            "{display_name} ACP turn timed out after {elapsed_quiet_secs}s without agent events{wait_context} ({outcome_note}; code={stall_code})"
                        ),
                        &self.stderr_tail,
                    );
                    tool_waits.clear();
                    self.cursor_bg_commands.clear_open_tools();
                    report_runtime_waiting(
                        trace_relay,
                        runtime_state,
                        self.background_tasks.waiting(),
                    );
                    return Ok(acp_emit_failed_turn(
                        &trace,
                        &turn_ids,
                        output,
                        restart_after_turn,
                        error.clone(),
                        error,
                        latest_usage,
                        latest_goal,
                        latest_model,
                        Some(AcpTurnRecoveryHint {
                            kind: recovery_kind,
                            saw_output,
                            saw_tool_call,
                            externally_terminated: false,
                        }),
                    )
                    .await);
                }
            };
            let received = (Instant::now(), unix_millis_now());
            absorb_steered_goals(
                &mut active_goal_command,
                &mut latest_goal,
                &mut published_goal,
            );

            self.config
                .presentation_adapter
                .observe_acp(&message, &mut self.presentation);
            self.sync_shared_goal_profile();
            if let Some(relay) = trace_relay
                && relay.set_goal_capabilities(self.goal_capabilities())
            {
                send_presence(
                    relay,
                    None,
                    PresencePatch::presentation(self.presentation_snapshot(&[])),
                );
            }
            latest_usage = merge_llm_usage(latest_usage, self.presentation.usage.clone());
            latest_model = self.presentation.model.clone().or(latest_model);

            match self
                .handle_turn_server_request(&message, trace_relay, trace_channel_id)
                .await?
            {
                AcpTurnServerRequest::ParkedQuestion { key, prompt } => {
                    saw_tool_call = true;
                    open_acp_question_wait(
                        &mut tool_waits,
                        &mut parked_question_keys,
                        key,
                        prompt,
                        received,
                    );
                    continue;
                }
                AcpTurnServerRequest::Handled => {
                    saw_tool_call = true;
                    continue;
                }
                AcpTurnServerRequest::NotHandled => {}
            }

            let mut closed_steer = self.steered_prompts.close(message.get("id"));
            let answers_steer = closed_steer.is_some();
            let answers_prompt = acp_message_id_matches(message.get("id"), prompt_id);
            prompt_answered |= answers_prompt;
            let other_prompt_open = !prompt_answered || self.steered_prompts.any_open();
            let mut synthetic_result: Option<Value> = None;

            // If an ACP agent rejects a concurrent mid-turn `session/prompt`
            // while another prompt of this turn is still open (either primary
            // or a joined steer that took over the turn), preserve the active
            // turn, undo optimistic join/goal state, and defer the rejected
            // event to the next turn. A transient "running prompt is being
            // cancelled" error backs off for this turn without permanently
            // disabling session mid-turn steering.
            if let Some(error) = message.get("error")
                && closed_steer.is_some()
            {
                let detail = acp_error_message(error);
                let rejecting_while_cancelling = acp_prompt_rejected_while_cancelling(&detail);
                if other_prompt_open || rejecting_while_cancelling {
                    let steer_entry = closed_steer.take().expect("checked is_some");
                    rollback_steer(
                        &steer_entry.rollback(),
                        &mut active_goal_command,
                        &mut latest_goal,
                        &mut published_goal,
                    );
                    if rejecting_while_cancelling {
                        eprintln!(
                            "{} {display_name} ACP rejected mid-turn prompt while cancelling ({detail}); deferring for next turn",
                            "⚠".yellow().bold()
                        );
                        self.steered_prompts.defer_while_cancelling(steer_entry);
                    } else {
                        eprintln!(
                            "{} {display_name} ACP rejected mid-turn prompt ({detail}); disabling mid-turn steer for this session and queuing for next turn",
                            "⚠".yellow().bold()
                        );
                        self.steered_prompts.reject_mid_turn(steer_entry);
                    }
                    if other_prompt_open {
                        continue;
                    }
                    // The earlier prompt already completed before this steer
                    // was rejected during cancellation; close the turn cleanly
                    // with the earlier result instead of failing it.
                    synthetic_result = Some(last_ok_result.take().unwrap_or(Value::Null));
                }
            }
            // The turn goes on under the prompts joined to it: it ends when
            // its own prompt and every joined one have answered. If the active
            // prompt was cancelled while queued steers remain open, defer those
            // steers back to the run loop instead of waiting forever.
            if synthetic_result.is_none()
                && (answers_prompt || answers_steer)
                && message.get("error").is_none()
                && other_prompt_open
            {
                let cancelled = message
                    .get("result")
                    .and_then(|result| acp_turn_cancellation_detail(&display_name, result))
                    .is_some();
                if cancelled && prompt_answered {
                    if self.steered_prompts.is_interrupt_requested() {
                        for rollback in self.steered_prompts.defer_open_on_cancel() {
                            rollback_steer(
                                &rollback,
                                &mut active_goal_command,
                                &mut latest_goal,
                                &mut published_goal,
                            );
                        }
                    } else {
                        // Nobody sent `session/cancel`: the ACP server
                        // cancelled the primary prompt because a concurrent
                        // steered `session/prompt` preempted it and is now
                        // running. Keep waiting for that open steer to finish
                        // instead of abandoning it and re-sending it.
                        continue;
                    }
                } else if cancelled {
                    if let Some(steer_entry) = closed_steer.take() {
                        rollback_steer(
                            &steer_entry.rollback(),
                            &mut active_goal_command,
                            &mut latest_goal,
                            &mut published_goal,
                        );
                        self.steered_prompts.defer_while_cancelling(steer_entry);
                    }
                    continue;
                } else {
                    if let Some(result) = message.get("result") {
                        latest_usage = merge_llm_usage(latest_usage, extract_llm_usage(result));
                        last_ok_result = Some(result.clone());
                    }
                    continue;
                }
            }
            if answers_prompt || answers_steer {
                if synthetic_result.is_none()
                    && let Some(error) = message.get("error")
                {
                    let detail = acp_error_message(error);
                    let rejecting_while_cancelling = acp_prompt_rejected_while_cancelling(&detail);
                    if answers_prompt && rejecting_while_cancelling {
                        let started = *cancelling_retry_started.get_or_insert_with(Instant::now);
                        let elapsed = started.elapsed();
                        if elapsed < ACP_CANCELLING_RETRY_BUDGET {
                            let step_ms = ACP_CANCELLING_RETRY_DELAYS_MS[cancelling_retry_attempt
                                .min(ACP_CANCELLING_RETRY_DELAYS_MS.len() - 1)];
                            cancelling_retry_attempt = cancelling_retry_attempt.saturating_add(1);
                            let delay = Duration::from_millis(step_ms)
                                .min(ACP_CANCELLING_RETRY_BUDGET.saturating_sub(elapsed));
                            self.steered_prompts.set_cancelling_busy(true);
                            awaiting_retry_acceptance = true;
                            eprintln!(
                                "{} {display_name} ACP previous prompt is still cancelling ({detail}); waiting up to {}ms before retrying session/prompt (attempt {})",
                                "⚠".yellow().bold(),
                                delay.as_millis(),
                                cancelling_retry_attempt
                            );
                            match self.wait_for_cancelling_prompt_retry(delay).await? {
                                AcpCancelRetryWait::RetryNow => {
                                    prompt_id = self.next_id;
                                    self.next_id += 1;
                                    prompt_answered = false;
                                    let retry_request = serde_json::json!({
                                        "jsonrpc": "2.0",
                                        "id": prompt_id,
                                        "method": "session/prompt",
                                        "params": {
                                            "sessionId": session_id.clone(),
                                            "prompt": prompt_blocks.clone(),
                                        },
                                    });
                                    self.write_message(&retry_request).await?;
                                    last_event_at = Instant::now();
                                    quiet_since = (last_event_at, unix_millis_now());
                                    continue;
                                }
                                AcpCancelRetryWait::Interrupted => {
                                    synthetic_result =
                                        Some(serde_json::json!({ "stopReason": "cancelled" }));
                                }
                                AcpCancelRetryWait::InboxClosed => continue,
                            }
                        }
                    }
                    if synthetic_result.is_none() {
                        tool_waits.clear();
                        self.cursor_bg_commands.clear_open_tools();
                        report_runtime_waiting(
                            trace_relay,
                            runtime_state,
                            self.background_tasks.waiting(),
                        );
                        return Ok(acp_emit_failed_turn(
                            &trace,
                            &turn_ids,
                            output,
                            rejecting_while_cancelling,
                            detail.clone(),
                            format!("{display_name} ACP turn failed: {detail}"),
                            latest_usage,
                            latest_goal,
                            latest_model,
                            None,
                        )
                        .await);
                    }
                }
                let result = synthetic_result
                    .or_else(|| message.get("result").cloned())
                    .unwrap_or(Value::Null);
                latest_usage =
                    merge_llm_usage(latest_usage, extract_llm_usage(&result));
                if let Some(meta) = result.get("_meta") {
                    latest_usage =
                        merge_llm_usage(latest_usage, extract_llm_usage(meta));
                    if let Some(model) = meta
                        .get("modelId")
                        .and_then(Value::as_str)
                        .and_then(clean_run_model)
                    {
                        latest_model = Some(model);
                    }
                }
                if let Some(model) = latest_model.clone() {
                    self.presentation.model = Some(model);
                }
                let cancellation_detail = acp_turn_cancellation_detail(&display_name, &result);
                let saw_any_activity = saw_output || saw_tool_call || saw_thought || saw_plan;
                let stderr_changed = self.stderr_tail.revision() > stderr_revision_before;
                // A turn the agent ended before finishing its work, answered with
                // an account/quota refusal, or terminated empty after an error or
                // on a required-reply Norn request is a failed turn rather than a
                // silent `completed`.
                let empty_turn_detail = cancellation_detail.is_none().then(|| {
                    acp_empty_turn_failure_detail(
                        &display_name,
                        &result,
                        saw_any_activity,
                        last_error_notice.as_deref(),
                        stderr_changed,
                        require_non_empty,
                        &self.stderr_tail,
                    )
                }).flatten();
                let incomplete_detail = cancellation_detail
                    .is_none()
                    .then(|| {
                        acp_turn_incomplete_detail(&display_name, &result)
                            .or_else(|| acp_account_refusal_detail(&display_name, &output))
                            .or_else(|| empty_turn_detail.clone())
                    })
                    .flatten();
                if let Some(goal) = self.poll_goal_transcript() {
                    publish_live_goal(goal, &mut latest_goal, &mut published_goal);
                }
                let text_goal = self.observe_goal_from_text(
                    &output,
                    active_goal_command.as_ref(),
                    published_goal.as_ref(),
                );
                if let Some(goal) = text_goal {
                    let supersedes_active = latest_goal.is_none()
                        || (latest_goal.as_ref().is_some_and(|g| g.active == Some(true))
                            && goal.active == Some(false));
                    if supersedes_active {
                        publish_live_goal(goal, &mut latest_goal, &mut published_goal);
                    }
                }
                // Optimistic local goal state when we issued a control slash and
                // the harness didn't emit a structured goal update or marker.
                let needs_control_fallback = latest_goal.is_none()
                    || (matches!(
                        active_goal_command,
                        Some(GoalCommand::Clear | GoalCommand::Pause)
                    ) && latest_goal.as_ref().is_some_and(|g| g.active == Some(true)));
                if needs_control_fallback {
                    let current_objective =
                        published_goal.as_ref().and_then(|g| g.objective.clone());
                    let optimistic = match active_goal_command.as_ref() {
                        Some(GoalCommand::Set { objective })
                        | Some(GoalCommand::Replace { objective }) => {
                            Some(acp_goal_status_record(true, Some(objective.clone()), "active"))
                        }
                        Some(GoalCommand::Clear) => {
                            Some(acp_goal_status_record(false, None, "cleared"))
                        }
                        Some(GoalCommand::Pause) => {
                            Some(acp_goal_status_record(false, current_objective, "paused"))
                        }
                        Some(GoalCommand::Resume) => {
                            Some(acp_goal_status_record(true, current_objective, "active"))
                        }
                        Some(GoalCommand::Get) | None => None,
                    };
                    if let Some(goal) = optimistic {
                        publish_live_goal(goal, &mut latest_goal, &mut published_goal);
                    }
                }
                self.current_goal = published_goal;
                shared_goal.set_current_goal(self.current_goal.clone());
                if cancellation_detail.is_none()
                    && incomplete_detail.is_none()
                    && self.config.supports_background_tasks
                {
                    promote_acp_background_tasks(
                        &mut tool_waits,
                        &daemon_tool_ids,
                        &mut self.background_tasks,
                    );
                    let _ = self.refresh_background_work();
                    self.publish_background_tasks();
                } else {
                    tool_waits.clear();
                }
                self.cursor_bg_commands.clear_open_tools();
                let between_turns_waiting = if cancellation_detail.is_none()
                    && incomplete_detail.is_none()
                    && self.has_active_subagents()
                {
                    None
                } else {
                    self.background_tasks.waiting()
                };
                match between_turns_waiting {
                    Some(background) => {
                        if let Some(runtime_state) = runtime_state {
                            runtime_state.set_waiting(Some(background));
                        }
                    }
                    None => report_runtime_waiting(trace_relay, runtime_state, None),
                }
                let completed_cleanly =
                    cancellation_detail.is_none() && incomplete_detail.is_none();
                trace
                    .send(
                        if cancellation_detail.is_some() {
                            "turn_cancelled"
                        } else if incomplete_detail.is_some() {
                            "turn_failed"
                        } else {
                            "turn_completed"
                        },
                        latest_usage.clone(),
                        latest_model.clone(),
                        turn_ids.payload(serde_json::json!({
                            "stopReason": result.get("stopReason"),
                            "cancellationCategory": result.get("cancellation_category")
                                .or_else(|| result.get("cancellationCategory"))
                                .or_else(|| result.get("_meta")
                                    .and_then(|meta| meta.get("cancellation_category")
                                        .or_else(|| meta.get("cancellationCategory")))),
                            "goal": latest_goal,
                            "backgroundWork": self.has_tracked_background_work(),
                            "deferNonFinalContinuation": completed_cleanly,
                        })),
                    )
                    .await;
                return Ok(CodexTurnResult {
                    failure_reported_by_hub: false,
                    local_output: output,
                    restart_after_turn: empty_turn_detail.is_some(),
                    failed: cancellation_detail.is_some() || incomplete_detail.is_some(),
                    failure_detail: cancellation_detail.or(incomplete_detail),
                    usage: latest_usage,
                    goal: latest_goal,
                    model: latest_model,
                    acp_recovery: None,
                });
            }

            if message.get("method").and_then(Value::as_str) != Some("session/update") {
                continue;
            }
            let params = message.get("params").unwrap_or(&Value::Null);
            if params.get("sessionId").and_then(Value::as_str) != Some(session_id.as_str()) {
                continue;
            }
            if awaiting_retry_acceptance {
                awaiting_retry_acceptance = false;
                self.steered_prompts.set_cancelling_busy(false);
            }
            let update = params.get("update").unwrap_or(&Value::Null);
            let session_update = update.get("sessionUpdate").and_then(Value::as_str);
            match session_update {
                Some("notice") => {
                    if let Some(err_notice) = acp_session_error_notice_detail(update) {
                        last_error_notice = Some(err_notice);
                    }
                    if let Some(payload) = acp_session_notice_payload(update) {
                        trace.send("runtime_event", None, latest_model.clone(), turn_ids.payload(payload)).await;
                    }
                }
                Some("error" | "turn_error" | "stream_error" | "agent_error") => {
                    let detail = acp_error_message(update);
                    if !detail.is_empty() {
                        last_error_notice = Some(detail.clone());
                        trace
                            .send(
                                "runtime_event",
                                None,
                                latest_model.clone(),
                                turn_ids.payload(serde_json::json!({
                                    "category": "error",
                                    "status": "error",
                                    "summary": truncate_chars(&detail, 240),
                                })),
                            )
                            .await;
                    }
                }
                Some("agent_message_chunk") => {
                    if let Some(delta) = update
                        .get("content")
                        .and_then(|content| content.get("text"))
                        .and_then(Value::as_str)
                    {
                        if !delta.is_empty() {
                            saw_output = true;
                        }
                        output.push_str(delta);
                        let goal_in_flight = active_goal_command.is_some()
                            || published_goal
                                .as_ref()
                                .is_some_and(|goal| goal.active == Some(true));
                        if goal_in_flight
                            && crate::runtime_agent_goal_status::GOAL_SENTINELS
                                .iter()
                                .any(|sentinel| output.contains(sentinel))
                            && let Some(goal) =
                                acp_goal_status_from_sentinel_markers(&output, published_goal.as_ref())
                        {
                            publish_live_goal(goal, &mut latest_goal, &mut published_goal);
                        }
                        trace
                            .send(
                                "assistant_delta",
                                None,
                                latest_model.clone(),
                                turn_ids.chunk_payload(update, serde_json::json!({ "delta": delta })),
                            )
                            .await;
                    }
                }
                Some("goal_update" | "goal_status" | "session_goal_update") => {
                    if let Some(goal) = self.observe_goal_from_update(update) {
                        publish_live_goal(goal, &mut latest_goal, &mut published_goal);
                    }
                }
                Some("usage_update") => {
                    if let Some(goal) = self.poll_goal_transcript() {
                        publish_live_goal(goal, &mut latest_goal, &mut published_goal);
                    }
                }
                Some("tool_call") | Some("tool_call_update") => {
                    saw_tool_call = true;
                    self.observe_activity(update, trace_relay, trace_channel_id);
                    self.cursor_bg_commands
                        .observe_tool_update(update, self.child.id(), received.1);
                    if observe_acp_tool_wait(
                        session_update,
                        update,
                        &mut tool_waits,
                        &mut daemon_tool_ids,
                        &mut self.background_tasks,
                        received,
                    ) {
                        self.publish_background_tasks();
                    }
                    if let Some(goal) = self.observe_goal_from_update(update) {
                        publish_live_goal(goal, &mut latest_goal, &mut published_goal);
                    }
                    let event = if session_update == Some("tool_call") {
                        "tool_call"
                    } else {
                        "tool_call_update"
                    };
                    trace
                        .send(
                            event,
                            None,
                            latest_model.clone(),
                            turn_ids.payload(
                                serde_json::json!({ "update": redact_data_urls_value(update) }),
                            ),
                        )
                        .await;
                }
                Some("agent_thought_chunk") => {
                    // Reasoning never becomes channel content, but it is retained
                    // in this host's trace store where an authorized Human reads the
                    // instance detail. Publishing it as a reasoning runtime delta
                    // lets the timeline fold consecutive chunks into one Reasoning
                    // section instead of one card per token.
                    if let Some(delta) = update
                        .get("content")
                        .and_then(|content| content.get("text"))
                        .and_then(Value::as_str)
                    {
                        if !delta.is_empty() {
                            saw_thought = true;
                        }
                        trace
                            .send(
                                "runtime_event",
                                None,
                                latest_model.clone(),
                                turn_ids.chunk_payload(update, acp_reasoning_payload(delta)),
                            )
                            .await;
                    }
                }
                Some("plan") => {
                    saw_plan = true;
                    trace
                        .send(
                            "runtime_event",
                            None,
                            latest_model.clone(),
                            turn_ids.payload(acp_plan_payload(update)),
                        )
                        .await;
                }
                _ => {}
            }
        }

        let externally_terminated = self
            .poll_child_exited()
            .is_some_and(crate::runtime_claude_turn::exit_status_signal_terminated);
        let detail = with_stderr_tail(
            format!("{display_name} ACP event stream closed"),
            &self.stderr_tail,
        );
        Ok(acp_emit_failed_turn(
            &trace,
            &turn_ids,
            output,
            !externally_terminated,
            detail.clone(),
            detail,
            latest_usage,
            latest_goal,
            latest_model,
            Some(AcpTurnRecoveryHint {
                kind: AcpRecoveryKind::StreamClosed,
                saw_output,
                saw_tool_call,
                externally_terminated,
            }),
        )
        .await)
    }

    async fn shutdown(&mut self) {
        self.clear_background_tasks();
        self.cursor_bg_commands.clear();
        terminate_app_server(&mut self.process_tree, &mut self.child).await;
    }
}

const ACP_QUESTION_WAIT_PREFIX: &str = "acp-question:";

#[allow(clippy::too_many_arguments)]
async fn acp_emit_failed_turn(
    trace: &TurnTrace<'_>,
    turn_ids: &AcpTurnIds<'_>,
    local_output: String,
    restart_after_turn: bool,
    trace_error: String,
    failure_detail: String,
    usage: Option<protocol::LlmUsage>,
    goal: Option<protocol::AgentGoalStatus>,
    model: Option<String>,
    acp_recovery: Option<AcpTurnRecoveryHint>,
) -> CodexTurnResult {
    trace
        .send(
            "turn_failed",
            usage.clone(),
            model.clone(),
            turn_ids.payload(serde_json::json!({ "error": trace_error })),
        )
        .await;
    CodexTurnResult {
        failure_reported_by_hub: false,
        local_output,
        restart_after_turn,
        failed: true,
        failure_detail: Some(failure_detail),
        usage,
        goal,
        model,
        acp_recovery,
    }
}

enum AcpTurnServerRequest {
    NotHandled,
    Handled,
    ParkedQuestion { key: String, prompt: String },
}

fn acp_reasoning_payload(delta: &str) -> Value {
    serde_json::json!({
        "category": "reasoning",
        "status": "delta",
        "delta": redact_data_urls(delta),
    })
}

fn acp_plan_payload(update: &Value) -> Value {
    serde_json::json!({
        "category": "plan",
        "status": "info",
        "summary": "Plan updated",
        "details": {
            "entries": redact_data_urls_value(
                &update.get("entries").cloned().unwrap_or(Value::Null)
            ),
        },
    })
}

/// Bounded window after `session/new` or `session/load` returns to observe the
/// initial `available_commands_update` notification that ACP agents (such as
/// Antigravity, OpenCode, and Kilo) send right after opening a session.
const ACP_POST_OPEN_COMMANDS_WAIT: Duration = Duration::from_millis(120);

/// Quiet window after a reactive wakeup's final `usage_update` before settling
/// back to `idle` (or remaining background waits). Tool calls arrive within
/// ~10ms of `usage_update`; a completed wakeup emits nothing further.
const ACP_REACTIVE_WAKEUP_SETTLE: Duration = Duration::from_millis(2_500);

/// Maximum quiet wait after a background task finishes if the ACP agent does
/// not emit any reactive wakeup events (for example, a cancelled task).
const ACP_REACTIVE_WAKEUP_START_GRACE: Duration = Duration::from_secs(90);

/// How often to re-check local Antigravity subagent state while at least one
/// subagent is running between turns.
const ACP_SUBAGENT_POLL_INTERVAL: Duration = Duration::from_secs(2);

/// Grace period after a subagent's report message is marked read by Antigravity
/// before settling back to `idle` if no reactive wakeup frame arrives yet
/// (prevents a brief green flicker while the parent model starts thinking).
const ACP_SUBAGENT_WAKEUP_GRACE: Duration = Duration::from_secs(15);

/// Grace period after sending `session/cancel` on a turn timeout to let a
/// responsive ACP server unwind cleanly without SIGKILLing its process tree.
const ACP_TIMEOUT_CANCEL_GRACE: Duration = Duration::from_secs(10);

/// Marker embedded when `session/load` exceeds its control RPC timeout so
/// callers kill and respawn the wedged child with a fresh session instead of
/// writing `session/new` to a stuck stdio pipe.
const ACP_SESSION_LOAD_TIMEOUT_MARKER: &str = "session/load timed out";

/// Hard upper bound on automatic recovery continuations per logical ACP turn.
pub(crate) const ACP_MAX_AUTO_RECOVERY_ATTEMPTS: u8 = 1;
/// Hard upper bound on total automatic in-turn continuations within one logical
/// ACP execution when the model writes non-final `⟦doc …⟧` progress blocks and
/// receives `[Reply]` receipts back as next-turn input.
pub(crate) const ACP_MAX_NON_FINAL_CONTINUATIONS: u8 =
    crate::runtime_marked_reply::MAX_TOTAL_NON_FINAL_CONTINUATIONS;
/// Hard upper bound on consecutive no-progress non-final continuations (zero
/// tool calls in between).
#[cfg(test)]
pub(crate) const ACP_MAX_CONSECUTIVE_NO_PROGRESS_NON_FINAL_CONTINUATIONS: u8 =
    crate::runtime_marked_reply::MAX_CONSECUTIVE_NO_PROGRESS_NON_FINAL_CONTINUATIONS;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum AcpTimeoutCancelOutcome {
    UnwoundCleanly,
    StreamClosed,
    Unresponsive,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum AcpRecoveryKind {
    TimedOutUnwound,
    TimedOutRestarted,
    StreamClosed,
    ChildExitedWithOpenStdout,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct AcpTurnRecoveryHint {
    pub(crate) kind: AcpRecoveryKind,
    pub(crate) saw_output: bool,
    pub(crate) saw_tool_call: bool,
    pub(crate) externally_terminated: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum AcpRecoveryAction {
    ContinueOnce { verify_side_effects: bool },
    StopAndReport,
}

pub(crate) fn acp_session_load_timed_out(err: &CliError) -> bool {
    err.to_string().contains(ACP_SESSION_LOAD_TIMEOUT_MARKER)
}

pub(crate) fn acp_control_request_timeout(
    method: &str,
    override_timeout: Option<Duration>,
) -> Duration {
    if let Some(timeout) = override_timeout {
        return timeout;
    }
    if let Ok(raw) = xmatrix_cli_core::run_env::var("XMATRIX_ACP_CONTROL_TIMEOUT_SECS")
        && let Ok(secs) = raw.trim().parse::<u64>()
        && secs > 0
    {
        return Duration::from_secs(secs);
    }
    match method {
        "initialize" => Duration::from_secs(45),
        "session/set_model" | "session/set_config_option" => Duration::from_secs(30),
        "session/load" | "session/new" => Duration::from_secs(60),
        _ => Duration::from_secs(60),
    }
}

/// Pure, bounded decision for automatic ACP turn recovery after a transient
/// silence timeout or unexpected transport drop. Never loops, never overrides
/// user cancellation, external process kills, newer queued user messages, or
/// auth/network failures.
pub(crate) fn decide_acp_turn_recovery(
    hint: Option<&AcpTurnRecoveryHint>,
    recovery_attempts_used: u8,
    cancelled_by_user: bool,
    has_queued_channel_delivery: bool,
    failure_detail: Option<&str>,
) -> AcpRecoveryAction {
    if cancelled_by_user
        || has_queued_channel_delivery
        || recovery_attempts_used >= ACP_MAX_AUTO_RECOVERY_ATTEMPTS
    {
        return AcpRecoveryAction::StopAndReport;
    }
    let Some(hint) = hint else {
        return AcpRecoveryAction::StopAndReport;
    };
    if hint.externally_terminated {
        return AcpRecoveryAction::StopAndReport;
    }
    if failure_detail.is_some_and(|detail| {
        crate::harness_signed_out_error(detail)
            || crate::harness_network_failure(detail)
            || crate::acp_client_no_longer_supported(detail)
    }) {
        return AcpRecoveryAction::StopAndReport;
    }
    AcpRecoveryAction::ContinueOnce {
        verify_side_effects: hint.saw_output || hint.saw_tool_call,
    }
}

#[cfg(test)]
pub(crate) fn should_continue_non_final_acp_turn(
    pending_non_final: Option<crate::runtime_live_output::PendingNonFinalContinuation>,
    budget: crate::runtime_marked_reply::NonFinalContinuationBudget,
    has_background_work: bool,
    has_queued_channel_delivery: bool,
    writes_page: bool,
) -> bool {
    crate::runtime_marked_reply::should_continue_non_final_turn(
        pending_non_final,
        budget,
        has_background_work,
        has_queued_channel_delivery,
        writes_page,
    )
}

pub(crate) fn acp_recovery_continuation_prompt(
    display_name: &str,
    kind: AcpRecoveryKind,
    verify_side_effects: bool,
    session_resumed: bool,
) -> String {
    let cause = match kind {
        AcpRecoveryKind::TimedOutUnwound => {
            format!("{display_name} ACP turn timed out and unwound cleanly via session/cancel")
        }
        AcpRecoveryKind::TimedOutRestarted => {
            format!("{display_name} ACP turn timed out and the session was restarted")
        }
        AcpRecoveryKind::StreamClosed => {
            format!("{display_name} ACP stream closed unexpectedly and the session was restarted")
        }
        AcpRecoveryKind::ChildExitedWithOpenStdout => {
            format!("{display_name} ACP process exited unexpectedly and the session was restarted")
        }
    };
    let session_note = if session_resumed {
        "in the resumed session"
    } else {
        "in a fresh session because resuming the prior session failed (inspect channel history and workspace state first)"
    };
    if verify_side_effects {
        format!(
            "[xMatrix] Your previous turn was interrupted because {cause}; xMatrix recovered it {session_note}. \
No person cancelled or rejected anything. Because tools or output had already started before the interruption, \
check your current workspace state (such as git status/log, open PRs, and existing Channel blocks) before \
repeating any side-effecting action. Continue and finish any incomplete work, then update the Channel. \
If the work was already complete, verify status briefly and end the turn."
        )
    } else {
        format!(
            "[xMatrix] Your previous turn was interrupted before any tool calls or output landed because {cause}; \
xMatrix recovered it {session_note}. No person cancelled or rejected anything. Proceed with the interrupted request."
        )
    }
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
struct AcpSubagentRefresh {
    active: u32,
    changed: bool,
    dropped_to_zero_with_report: bool,
}

fn open_acp_question_wait(
    tool_waits: &mut crate::runtime_waiting::ToolWaits,
    parked_question_keys: &mut Vec<String>,
    key: String,
    prompt: String,
    received: (Instant, u64),
) {
    let wait_id = format!("{ACP_QUESTION_WAIT_PREFIX}{key}");
    let label = prompt.trim();
    let label = if label.is_empty() {
        "Waiting for answer".to_string()
    } else {
        label.chars().take(160).collect()
    };
    tool_waits.open(
        wait_id,
        crate::runtime_waiting::ToolWait {
            label,
            details: Vec::new(),
        },
        received.0,
        received.1,
    );
    if !parked_question_keys.contains(&key) {
        parked_question_keys.push(key);
    }
}

fn prune_answered_acp_question_waits(
    questions: &crate::runtime_harness_questions::PendingQuestions<(Value, Value)>,
    parked_question_keys: &mut Vec<String>,
    tool_waits: &mut crate::runtime_waiting::ToolWaits,
) {
    parked_question_keys.retain(|key| {
        if questions.contains(key) {
            true
        } else {
            tool_waits.close(&format!("{ACP_QUESTION_WAIT_PREFIX}{key}"));
            false
        }
    });
}

/// Observe an ACP `tool_call` / `tool_call_update` into in-turn tool waits,
/// daemon markers, and cross-turn background tasks. Returns `true` when a
/// previously tracked cross-turn background task just reached a terminal state.
fn observe_acp_tool_wait(
    session_update: Option<&str>,
    update: &Value,
    tool_waits: &mut crate::runtime_waiting::ToolWaits,
    daemon_tool_ids: &mut HashSet<String>,
    background_tasks: &mut crate::runtime_waiting::AcpBackgroundTasks,
    received: (Instant, u64),
) -> bool {
    let Some(id) = update.get("toolCallId").and_then(Value::as_str) else {
        return false;
    };
    let status = update.get("status").and_then(Value::as_str);
    if crate::runtime_waiting::acp_tool_is_terminal(status) {
        tool_waits.close(id);
        daemon_tool_ids.remove(id);
        return background_tasks.remove(id);
    }
    if crate::runtime_waiting::acp_tool_is_daemon(update) {
        daemon_tool_ids.insert(id.to_string());
    }
    if let Some(wait) = crate::runtime_waiting::acp_tool_wait(update) {
        let (now, now_millis) = received;
        if session_update == Some("tool_call")
            || !crate::runtime_waiting::acp_tool_has_wait_metadata(update)
        {
            tool_waits.open(id.to_string(), wait, now, now_millis);
        } else {
            tool_waits.update(id.to_string(), wait, now, now_millis);
        }
    }
    false
}

/// Promote non-daemon tool calls still open at the end of a turn into
/// cross-turn background tasks.
fn promote_acp_background_tasks(
    tool_waits: &mut crate::runtime_waiting::ToolWaits,
    daemon_tool_ids: &HashSet<String>,
    background_tasks: &mut crate::runtime_waiting::AcpBackgroundTasks,
) {
    for (id, wait, opened_millis) in tool_waits.drain_open() {
        if id.starts_with(ACP_QUESTION_WAIT_PREFIX) || daemon_tool_ids.contains(&id) {
            continue;
        }
        background_tasks.insert(id, wait.label, opened_millis);
    }
}

/// The ids every trace event of one ACP turn carries, so the timeline keys
/// its deltas to the turn rather than to each event.
struct AcpTurnIds<'a> {
    session_id: &'a str,
    turn_id: &'a str,
}

/// ACP Session Notices are advisory presentation events, never a turn result.
/// Their supplied text is retained only in the authorized host trace.
fn acp_session_notice_payload(update: &Value) -> Option<Value> {
    let severity = update.get("severity")?.as_str()?.trim();
    let title = update.get("title")?.as_str()?.trim();
    if severity.is_empty() || title.is_empty() { return None; }
    let status = match severity {
        "info" | "warning" | "error" => severity,
        _ => "unknown",
    };
    Some(serde_json::json!({
        "category": "notice",
        "status": status,
        "summary": truncate_chars(title, 240),
        "details": {
            "severity": truncate_chars(severity, 128),
            "description": update.get("description").and_then(Value::as_str)
                .map(|text| truncate_chars(&redact_data_urls(text), 2_000)),
        },
    }))
}

/// An ACP session changes effort only through the config option it advertised
/// (`set_effort`). Effort levels in a model catalog's `_meta`, or a reported
/// `reasoningEffort`, describe the model; they give no way to switch it. Without
/// that option, the `/effort` control would be offered and then always fail.
fn withdraw_effort_control(snapshot: &mut AgentPresentationSnapshot) {
    if let Some(commands) = snapshot.commands.as_mut() {
        commands.retain(|command| command.argument_source.as_deref() != Some("agent-efforts"));
    }
}

#[cfg(test)]
mod session_notice_tests {
    use super::*;

    #[test]
    fn effort_control_is_withdrawn_without_an_effort_config_option() {
        let command = |token: &str, source: Option<&str>| protocol::AgentInstanceCommand {
            token: token.into(),
            label: token.trim_start_matches('/').into(),
            description: None,
            mode: Some("typed".into()),
            argument_source: source.map(str::to_string),
            freeform: None,
        };
        let mut snapshot = AgentPresentationSnapshot {
            commands: Some(vec![
                command("/model", Some("agent-models")),
                command("/effort", Some("agent-efforts")),
                command("/review", None),
            ]),
            ..Default::default()
        };
        withdraw_effort_control(&mut snapshot);
        let tokens: Vec<_> = snapshot
            .commands
            .unwrap()
            .into_iter()
            .map(|command| command.token)
            .collect();
        assert_eq!(tokens, ["/model", "/review"]);
    }

    #[test]
    fn image_blocks_reach_only_an_agent_that_advertised_them() {
        let blocks = vec![
            serde_json::json!({ "type": "text", "text": "see local copy" }),
            serde_json::json!({ "type": "image", "mimeType": "image/png", "data": "AA==" }),
        ];
        let advertised = serde_json::json!({
            "agentCapabilities": { "promptCapabilities": { "image": true } }
        });
        assert!(acp_prompt_images(&advertised));
        assert_eq!(acp_prompt_blocks(blocks.clone(), true).len(), 2);
        assert!(!acp_prompt_images(&serde_json::json!({ "agentCapabilities": {} })));
        assert_eq!(
            acp_prompt_blocks(blocks, false),
            vec![serde_json::json!({ "type": "text", "text": "see local copy" })]
        );
    }

    #[test]
    fn capability_is_advertised_only_with_the_notice_decoder() {
        assert_eq!(acp_initialize_params()["clientCapabilities"]["session"]["notices"], serde_json::json!({}));
    }

    #[test]
    fn errors_remain_advisory_and_unknown_severities_remain_neutral() {
        let notice = acp_session_notice_payload(&serde_json::json!({"severity":"error","title":"MCP unavailable","description":"Continuing without it"})).unwrap();
        assert_eq!(notice["category"], "notice");
        assert_eq!(notice["status"], "error");
        assert_eq!(notice["details"]["description"], "Continuing without it");
        assert_eq!(acp_session_notice_payload(&serde_json::json!({"severity":"_vendor/custom","title":"Custom notice"})).unwrap()["status"], "unknown");
        for value in [serde_json::json!({"severity":"error"}), serde_json::json!({"severity":null,"title":"Error"}), serde_json::json!({"severity":"error","title":" "})] {
            assert!(acp_session_notice_payload(&value).is_none());
        }
    }
}

impl AcpTurnIds<'_> {
    fn chunk_payload(&self, update: &Value, fields: Value) -> Value {
        let mut payload = self.payload(fields);
        if let Some(message_id) = update.get("messageId").and_then(Value::as_str) {
            payload["messageId"] = serde_json::json!(message_id);
        }
        payload
    }

    fn payload(&self, fields: Value) -> Value {
        let mut payload = serde_json::json!({
            "sessionId": self.session_id,
            "threadId": self.session_id,
            "turnId": self.turn_id,
        });
        if let (Some(payload), Value::Object(fields)) = (payload.as_object_mut(), fields) {
            payload.extend(fields);
        }
        payload
    }
}

fn acp_is_session_load_replay(request: &Value, message: &Value) -> bool {
    request.get("method").and_then(Value::as_str) == Some("session/load")
        && message.get("method").and_then(Value::as_str) == Some("session/update")
        && message.get("id").is_none()
        && request
            .pointer("/params/sessionId")
            .and_then(Value::as_str)
            .is_some_and(|session_id| {
                message.pointer("/params/sessionId").and_then(Value::as_str) == Some(session_id)
            })
}

fn grok_acp_spawn_args(
    cmd_args: &[String],
    access: &xmatrix_cli_core::machine_daemon_connection::AgentAccessGrant,
) -> Vec<String> {
    // Prefer an explicit agent-mode argv when callers already pass one.
    if cmd_args.iter().any(|arg| arg == "stdio") {
        // The grant's args are agent options too, wherever the argv carries them.
        let mut args: Vec<String> =
            cmd_args.iter().filter(|arg| !access.args.contains(arg)).cloned().collect();
        if !args.iter().any(|arg| arg == "agent") {
            args.insert(0, "agent".to_string());
        }
        let idx = args.iter().position(|arg| arg == "stdio").unwrap_or(args.len());
        args.splice(idx..idx, access.args.iter().cloned());
        return args;
    }

    let mut args = vec!["agent".to_string()];
    if let Ok(model) = xmatrix_cli_core::run_env::var("XMATRIX_GROK_MODEL") {
        let model = model.trim();
        if !model.is_empty() {
            args.push("-m".to_string());
            args.push(model.to_string());
        }
    }
    // The launch's flags, its access args among them, go before the transport
    // subcommand: `grok agent [agent-opts] stdio`.
    args.extend(access.with_args(cmd_args));
    args.push("stdio".to_string());
    args
}

fn acp_turn_timeout(env_var: &str) -> Duration {
    const DEFAULT_SECS: u64 = 60 * 30;
    match xmatrix_cli_core::run_env::var(env_var) {
        Ok(raw) => raw
            .trim()
            .parse::<u64>()
            .ok()
            .filter(|value| *value > 0)
            .map(Duration::from_secs)
            .unwrap_or(Duration::from_secs(DEFAULT_SECS)),
        Err(_) => Duration::from_secs(DEFAULT_SECS),
    }
}

fn acp_message_id_matches(value: Option<&Value>, expected: u64) -> bool {
    match value {
        Some(Value::Number(number)) => number
            .as_u64()
            .or_else(|| number.as_i64().map(|n| n as u64))
            .is_some_and(|n| n == expected),
        Some(Value::String(text)) => text.parse::<u64>().ok() == Some(expected),
        _ => false,
    }
}

const ACP_CANCELLING_RETRY_BUDGET: Duration = Duration::from_secs(15);
const ACP_CANCELLING_RETRY_DELAYS_MS: &[u64] = &[100, 200, 400, 800, 1000];

enum AcpCancelRetryWait {
    RetryNow,
    Interrupted,
    InboxClosed,
}

fn acp_error_message(error: &Value) -> String {
    crate::runtime_failure_detail::provider_error_detail(error)
}

/// Antigravity ACP rejects `session/prompt` with JSON-RPC `-32603` while the
/// session's active prompt is still winding down from cancellation:
/// `"Can't add this prompt to session <id>: the running prompt is being
/// cancelled; wait for it to finish, then send this prompt again"`.
fn acp_prompt_rejected_while_cancelling(detail: &str) -> bool {
    let lower = detail.to_ascii_lowercase();
    lower.contains("running prompt is being cancelled")
        || lower.contains("running prompt is being canceled")
}

fn acp_turn_cancellation_detail(display_name: &str, result: &Value) -> Option<String> {
    let meta = result.get("_meta");
    let value = |key: &str| {
        result
            .get(key)
            .or_else(|| meta.and_then(|meta| meta.get(key)))
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty())
    };
    let outcome = value("stopReason")
        .or_else(|| value("outcome"))
        .or_else(|| value("status"));
    let category = value("cancellation_category").or_else(|| value("cancellationCategory"));
    let cancelled = outcome.is_some_and(|value| {
        let value = value.to_ascii_lowercase();
        value.contains("cancel") || value == "interrupted" || value == "mid_turn_abort"
    }) || category.is_some_and(|value| {
        let value = value.to_ascii_lowercase();
        value.contains("cancel") || value.contains("abort") || value.contains("interrupt")
    });
    cancelled.then(|| {
        format!(
            "{display_name} ACP turn cancelled{}",
            category
                .map(|value| format!(": {value}"))
                .unwrap_or_default()
        )
    })
}

/// ACP's stop reasons and error payloads for a turn the agent ended before its
/// work was done: embedded error fields, out of output tokens, out of turn
/// requests, refusal, or any unexpected non-`end_turn` stop reason.
fn acp_turn_incomplete_detail(display_name: &str, result: &Value) -> Option<String> {
    if let Some(error) = result.get("error").filter(|value| !value.is_null()) {
        let detail = acp_error_message(error);
        return Some(if detail.is_empty() {
            format!("{display_name} ACP turn failed")
        } else {
            format!("{display_name} ACP turn failed: {detail}")
        });
    }
    let flagged_error = result
        .get("isError")
        .and_then(Value::as_bool)
        .unwrap_or(false)
        || result
            .get("status")
            .and_then(Value::as_str)
            .is_some_and(|status| {
                let lower = status.trim().to_ascii_lowercase();
                lower == "error" || lower == "failed"
            });
    if flagged_error {
        let detail = acp_error_message(result);
        return Some(if detail.is_empty() {
            format!("{display_name} ACP turn failed")
        } else {
            format!("{display_name} ACP turn failed: {detail}")
        });
    }
    let reason = result
        .get("stopReason")
        .and_then(Value::as_str)
        .map(|reason| reason.trim().to_ascii_lowercase())
        .filter(|reason| !reason.is_empty())?;
    let why = match reason.as_str() {
        "end_turn" | "cancelled" | "canceled" | "interrupted" | "mid_turn_abort" => return None,
        "max_tokens" => "it reached its output token limit",
        "max_turn_requests" => "it reached the number of model requests one turn may make",
        "refusal" => "the model refused to continue",
        _ => {
            return Some(format!(
                "{display_name} stopped this turn before finishing: unexpected stop reason (stopReason {reason})"
            ));
        }
    };
    Some(format!(
        "{display_name} stopped this turn before finishing: {why} (stopReason {reason})"
    ))
}

/// The program's own account, quota, or credential refusal, sent as the turn's
/// whole reply text with an ordinary `end_turn`. Observed: Cursor CLI answers
/// prompts with "Add a payment method to continue" or resource/quota errors
/// while returning `stopReason: "end_turn"`. That text stayed local, so the
/// Channel saw nothing at all. Only a short unmarked reply that is the refusal
/// counts, never a model discussing it or posting a Channel block.
fn acp_account_refusal_detail(display_name: &str, output: &str) -> Option<String> {
    const REFUSALS: &[&str] = &[
        "add a payment method to continue",
        "[resource_exhausted]",
        "resource_exhausted",
        "resource exhausted",
        "usage limit",
        "usage_limit",
        "usagelimitexceeded",
        "hit your limit",
        "hit your session limit",
        "hit your weekly limit",
        "insufficient_quota",
        "exceeded your current quota",
        "quota exceeded",
        "exhausted your daily quota",
        "insufficient balance",
        "insufficient credits",
        "credit balance is too low",
        "余额不足",
        "not logged in",
        "please run /login",
        "authentication required",
        "login required",
        "invalid api key",
        "missing api key",
    ];
    let reply = output.trim();
    if reply.is_empty()
        || reply.chars().count() > 300
        || reply.contains("⟦doc")
        || reply.contains("⟦say")
    {
        return None;
    }
    let lower = reply.to_ascii_lowercase();
    REFUSALS
        .iter()
        .any(|refusal| lower.contains(refusal))
        .then(|| format!("{display_name} refused the turn for its account: {reply}"))
}

fn acp_session_error_notice_detail(update: &Value) -> Option<String> {
    let severity = update.get("severity")?.as_str()?.trim();
    if !severity.eq_ignore_ascii_case("error") {
        return None;
    }
    let title = update
        .get("title")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let description = update
        .get("description")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    match (title, description) {
        (Some(title), Some(desc)) => Some(format!("{title}: {desc}")),
        (Some(title), None) => Some(title.to_string()),
        (None, Some(desc)) => Some(desc.to_string()),
        (None, None) => None,
    }
}

/// Detect an ACP turn that returned with zero output, zero thought, zero plan,
/// and zero tool calls because an upstream error was swallowed into an empty
/// completion (e.g. Cursor ACP returning `end_turn` in ~2s after
/// `resource_exhausted`). Legitimate silent turns on live human blocks (which
/// return `stopReason: "end_turn"` with no new stderr and no error notice on a
/// non-Norn message) still complete cleanly.
fn acp_empty_turn_failure_detail(
    display_name: &str,
    result: &Value,
    saw_any_activity: bool,
    last_error_notice: Option<&str>,
    stderr_changed: bool,
    require_non_empty: bool,
    stderr_tail: &StderrTail,
) -> Option<String> {
    if saw_any_activity {
        return None;
    }
    if let Some(notice) = last_error_notice
        .map(str::trim)
        .filter(|notice| !notice.is_empty())
    {
        return Some(with_stderr_tail(
            format!("{display_name} ACP turn ended without output after error: {notice}"),
            stderr_tail,
        ));
    }
    if stderr_changed {
        return Some(with_stderr_tail(
            format!("{display_name} ACP turn ended without output"),
            stderr_tail,
        ));
    }
    let missing_stop_reason = result
        .get("stopReason")
        .and_then(Value::as_str)
        .is_none_or(|reason| reason.trim().is_empty());
    if missing_stop_reason {
        return Some(with_stderr_tail(
            format!("{display_name} ACP turn ended without stopReason or output"),
            stderr_tail,
        ));
    }
    if require_non_empty {
        return Some(with_stderr_tail(
            format!("{display_name} ACP turn ended with no output or tool calls"),
            stderr_tail,
        ));
    }
    None
}

fn acp_turn_result_is_cancelled(turn: &CodexTurnResult) -> bool {
    turn.failure_detail
        .as_deref()
        .is_some_and(|detail| detail.contains(" ACP turn cancelled"))
}

/// Picks the optionId for an auto-approved ACP permission request. Vendors
/// word options differently (Grok: `allow-always`; Kimi: `approve_always`
/// with `kind: "allow_always"`), so selection is driven by the ACP `kind`
/// semantics first and optionId heuristics second.
fn acp_select_permission_option_id(options: &[Value]) -> Option<String> {
    let option_id = |option: &Value| {
        option
            .get("optionId")
            .or_else(|| option.get("id"))
            .and_then(Value::as_str)
            .map(str::to_string)
    };
    let kind_matches = |option: &Value, expected: &str| {
        option
            .get("kind")
            .and_then(Value::as_str)
            .is_some_and(|kind| kind.eq_ignore_ascii_case(expected))
    };
    let id_matches = |option: &Value, predicate: fn(&str) -> bool| {
        option_id(option).is_some_and(|id| predicate(&id.to_ascii_lowercase()))
    };
    // 1. Explicit always-allow kind (Kimi: approve_always/allow_always).
    if let Some(option) = options
        .iter()
        .find(|option| kind_matches(option, "allow_always"))
    {
        return option_id(option);
    }
    // 2. optionId wording: always + allow/approve (covers Grok's allow-always,
    //    whose options may not carry a `kind` field).
    if let Some(option) = options.iter().find(|option| {
        id_matches(option, |id| {
            id.contains("always") && (id.contains("allow") || id.contains("approve"))
        })
    }) {
        return option_id(option);
    }
    // 3. Single-shot allow kind.
    if let Some(option) = options
        .iter()
        .find(|option| kind_matches(option, "allow_once"))
    {
        return option_id(option);
    }
    // 4. optionId wording: any allow/approve/once.
    if let Some(option) = options.iter().find(|option| {
        id_matches(option, |id| {
            id.contains("allow") || id.contains("approve") || id.contains("once")
        })
    }) {
        return option_id(option);
    }
    // 5. First option that carries an id.
    options.iter().find_map(option_id)
}

async fn acp_handle_server_request(
    session: &AcpSession,
    message: &Value,
) -> error::Result<Option<()>> {
    let Some(method) = message.get("method").and_then(Value::as_str) else {
        return Ok(None);
    };
    let Some(id) = message.get("id").cloned() else {
        return Ok(None);
    };
    // Ignore responses / errors that happen to include a method field.
    if message.get("result").is_some() || message.get("error").is_some() {
        return Ok(None);
    }

    let result = if method == "elicitation/create" {
        // Outside a turn there is no channel to ask in.
        serde_json::json!({ "action": "cancel" })
    } else if method.contains("permission") && !launch_access().approves_requests {
        // `ask` access outside a turn: there is no channel to ask a person in.
        serde_json::json!({ "outcome": { "outcome": "cancelled" } })
    } else if method.contains("permission") {
        // Full access answers the agent's permission requests with allow.
        // Option selection is driven by the ACP `kind` semantics so each
        // vendor's wording works; when the request carries no selectable
        // option, fall back to the vendor's historical optionId (Grok:
        // allow-always) or reject with -32601.
        let options = message
            .get("params")
            .and_then(|params| params.get("options"))
            .and_then(Value::as_array)
            .map(Vec::as_slice)
            .unwrap_or(&[]);
        match acp_select_permission_option_id(options).or_else(|| {
            session
                .config
                .permission_fallback_option_id
                .map(str::to_string)
        }) {
            Some(option_id) => serde_json::json!({
                "outcome": {
                    "outcome": "selected",
                    "optionId": option_id
                }
            }),
            None => {
                let response = serde_json::json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "error": {
                        "code": -32601,
                        "message": format!(
                            "xmatrix {} bridge found no approvable permission option for {method}",
                            session.config.log_name()
                        ),
                    }
                });
                session.write_message(&response).await?;
                return Ok(Some(()));
            }
        }
    } else {
        // Client-side FS/terminal capabilities are intentionally empty; reject
        // unexpected server->client requests so the agent falls back to its tools.
        let response = serde_json::json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": {
                "code": -32601,
                "message": format!(
                    "xmatrix {} bridge does not implement {method}",
                    session.config.log_name()
                ),
            }
        });
        session.write_message(&response).await?;
        return Ok(Some(()));
    };

    let response = serde_json::json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": result,
    });
    session.write_message(&response).await?;
    Ok(Some(()))
}

fn redact_data_urls_value(value: &Value) -> Value {
    match value {
        Value::String(text) => Value::String(redact_data_urls(text)),
        Value::Array(items) => Value::Array(items.iter().map(redact_data_urls_value).collect()),
        Value::Object(map) => {
            let mut next = serde_json::Map::new();
            for (key, item) in map {
                next.insert(key.clone(), redact_data_urls_value(item));
            }
            Value::Object(next)
        }
        other => other.clone(),
    }
}

#[cfg(test)]
#[expect(
    clippy::await_holding_lock,
    reason = "each #[tokio::test] runs on its own thread; the guard only serializes process-global env across test threads"
)]
mod tests;

/// Whether the agent accepts inline image blocks in `session/prompt`.
fn acp_prompt_images(initialize_result: &Value) -> bool {
    initialize_result
        .pointer("/agentCapabilities/promptCapabilities/image")
        .and_then(Value::as_bool)
        == Some(true)
}

/// The prompt an agent can take. Without the image capability, image blocks
/// are left out: the text already names each image's local copy, which the
/// agent can open with its own tools.
fn acp_prompt_blocks(blocks: Vec<Value>, images: bool) -> Vec<Value> {
    if images {
        return blocks;
    }
    blocks
        .into_iter()
        .filter(|block| block.get("type").and_then(Value::as_str) != Some("image"))
        .collect()
}

fn acp_auth_method_ids(initialize_result: &Value) -> Vec<String> {
    initialize_result
        .get("authMethods")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|method| method.get("id").and_then(Value::as_str))
        .map(str::to_string)
        .collect()
}

/// What an `authenticate` the agent refused means. Usually a sign-in problem,
/// but an agent can refuse this client outright, however anyone signs in:
/// Gemini CLI answers "This client is no longer supported for Gemini Code
/// Assist for individuals" for a personal Google account. That is said in the
/// agent's own words, not as a sign-in the person cannot fix by signing in.
pub(crate) fn acp_authenticate_refusal(display_name: &str, err: &str) -> String {
    if acp_client_no_longer_supported(err) {
        format!("{display_name} cannot be used here: {err}")
    } else if err
        .to_ascii_lowercase()
        .contains("failed to open browser for login")
    {
        // Strip one-time interactive OAuth URLs (`challenge=` / `uuid=`) that
        // CLIs like Cursor include when `NO_OPEN_BROWSER=1` stops browser launch.
        format!(
            "{display_name} authentication required: not logged in \
             (browser sign-in disabled for background run)"
        )
    } else {
        format!("{display_name} authentication required: {err}")
    }
}

/// A start that failed because this machine could not reach the agent's
/// vendor. Its own words follow, but the lead keeps it from reading as a
/// sign-out, which signing in again could not fix.
pub(crate) fn acp_unreachable_service(display_name: &str, url: Option<&str>, err: &str) -> String {
    let host = url
        .and_then(|url| reqwest::Url::parse(url).ok())
        .and_then(|url| url.host_str().map(str::to_string));
    let target = host.map(|host| format!(" ({host})")).unwrap_or_default();
    format!(
        "{display_name} {}{target}: check this machine's network or proxy; it said: {err}",
        crate::HARNESS_UNREACHABLE_SERVICE
    )
}

/// Whether this machine gets any HTTP answer from `url`, through the same
/// proxy settings a harness reads from the environment. Any status counts:
/// only a connection that never opens means the service is out of reach.
pub(crate) async fn acp_service_reachable(url: &str) -> bool {
    crate::ensure_reqwest_crypto_provider();
    let Ok(client) = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(5))
        .timeout(std::time::Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("xMatrix-reachability/1")
        .build()
    else {
        return true;
    };
    client.head(url).send().await.is_ok()
}

/// The agent's provider no longer serves this client, whoever signs in.
pub(crate) fn acp_client_no_longer_supported(detail: &str) -> bool {
    detail.to_ascii_lowercase().contains("client is no longer supported")
}

fn acp_retry_auth_method(advertised: &[String]) -> String {
    if advertised.is_empty() || advertised.iter().any(|id| id == "login") {
        "login".to_string()
    } else {
        advertised[0].clone()
    }
}

/// How long a readiness check may take, from spawn to an open session.
const ACP_READINESS_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(30);

/// How long the credential retry waits for `authenticate`. Credentials the
/// agent already holds answer in seconds; a method still waiting after this is
/// waiting for a person to sign in.
const ACP_AUTH_RETRY_TIMEOUT: std::time::Duration = if cfg!(test) {
    std::time::Duration::from_secs(2)
} else {
    std::time::Duration::from_secs(20)
};

/// Whether an ACP harness can take work on this machine, asked the way a
/// launch asks it: the same spawn, `initialize`, credential retry and
/// `session/new`, then closed before any prompt, so no model is called. A
/// vendor's status command can be missing or wrong (an expired sign-in still
/// reads signed in); this cannot. `Some(Err(reason))` is the harness's own
/// account of why it cannot (refused credentials, or it quit before a session
/// opened); `None` is no answer (no start, or a timeout).
pub(crate) async fn acp_harness_readiness(
    preset: &xmatrix_cli_agent::AgentPreset,
    launcher: &std::path::Path,
) -> Option<Result<(), String>> {
    let mut config = match preset.backend.as_str() {
        "grok-acp" => AcpVendorConfig::grok(),
        "acp" => AcpVendorConfig::generic(&preset.runtime),
        _ => return None,
    };
    // Background readiness checks must never invoke ACP `authenticate` on
    // `-32000`: per ACP, `authenticate` may launch a browser login tab.
    config.retries_auth_on_required = false;
    // A scratch project, so the session it opens never lands in the owner's
    // own project history.
    let cwd = dirs::config_dir()?.join("xmatrix").join("harness-check");
    std::fs::create_dir_all(&cwd).ok()?;
    let cwd = cwd.to_str()?.to_string();
    let program = launcher.to_str()?.to_string();
    let mut app = AcpSession::spawn(&program, &preset.default_args, Some(&cwd), config)
        .await
        .ok()?;
    let opened = tokio::time::timeout(
        ACP_READINESS_TIMEOUT,
        app.initialize(Some(&cwd), None, false, None),
    )
    .await;
    app.shutdown().await;
    readiness_verdict(opened.ok()?)
}

/// A harness that quits or errors before a session opens fails every launch
/// the same way (a WorkBuddy-bundled CodeBuddy exits right after loading its
/// mods), so routing must skip it as surely as one that refused credentials.
///
/// One that could not reach its vendor said nothing about whether it can take
/// work once the network is back, so that is no answer.
fn readiness_verdict<T>(opened: error::Result<T>) -> Option<Result<(), String>> {
    match opened {
        Ok(_) => Some(Ok(())),
        Err(err) => {
            let detail = err.to_string();
            (!crate::harness_network_failure(&detail)
                || crate::harness_signed_out_error(&detail))
            .then_some(Err(detail))
        }
    }
}
