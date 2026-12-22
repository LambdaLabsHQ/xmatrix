#[cfg(not(windows))]
pub(crate) fn run_main() {
    eprintln!("xmatrix-supervisor is a Windows-only artifact");
    std::process::exit(2);
}

#[cfg(windows)]
pub(crate) use win::run_main;

#[cfg(windows)]
mod win {
    use std::collections::VecDeque;
    use std::io::{Read as _, Write as _};
    use std::os::windows::process::CommandExt as _;
    use std::path::{Path, PathBuf};
    use std::process::{Command, ExitStatus, Stdio};
    use std::time::{Duration, Instant};

    use fs2::FileExt as _;
    use xmatrix_windows_continuity::{
        ActivationJournal, ActivationKernel, ActivationPhase, AuthenticatedControlFrame,
        ContinuityEventLog, ControlMessage, InheritedControlPipe, JournalPayload, KernelEvent,
        ReplayGuard, SUPERVISOR_PROTOCOL_MAJOR, TransactionKind, canonicalize_under_root,
        connect_inherited_control_pipe, current_unix_time,
        required_process_argument as required_value, verify_reported_version,
        verify_signed_artifact,
    };

    type DynResult<T = ()> = Result<T, Box<dyn std::error::Error>>;

    const RESTART_LIMIT: usize = 5;
    const RESTART_WINDOW: Duration = Duration::from_secs(120);
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    struct ControlChannel<'a> {
        pipe: &'a mut InheritedControlPipe,
        receive_guard: &'a mut ReplayGuard,
        send_sequence: &'a mut u64,
        nonce: &'a str,
    }

    impl ControlChannel<'_> {
        fn receive(&mut self) -> DynResult<ControlMessage> {
            let frame = self.pipe.receive_authenticated()?;
            self.receive_guard.validate(&frame)?;
            Ok(frame.message)
        }

        fn send(&mut self, message: ControlMessage) -> DynResult {
            let frame = AuthenticatedControlFrame {
                protocol_major: SUPERVISOR_PROTOCOL_MAJOR,
                sequence: *self.send_sequence,
                nonce: self.nonce.to_string(),
                message,
            };
            self.pipe.send_authenticated(&frame)?;
            *self.send_sequence = self.send_sequence.saturating_add(1);
            Ok(())
        }
    }

    struct SupervisorState {
        root: PathBuf,
        journal: ActivationJournal,
        events: ContinuityEventLog,
        kernel: ActivationKernel,
    }

    impl SupervisorState {
        fn apply(&mut self, event: KernelEvent) -> DynResult {
            self.kernel.apply(event)?;
            self.journal.store(self.kernel.payload())?;
            Ok(())
        }

        fn advance_if(
            &mut self,
            expected: ActivationPhase,
            event: impl FnOnce() -> DynResult<KernelEvent>,
        ) -> DynResult {
            let phase = self
                .kernel
                .payload()
                .transaction
                .as_ref()
                .expect("activation transaction")
                .phase;
            if phase == expected {
                self.apply(event()?)?;
            }
            Ok(())
        }

        fn advance_prepared_and_committed(
            &mut self,
            receipt_id: &str,
            run_set_digest: Option<&str>,
        ) -> DynResult {
            self.advance_if(ActivationPhase::Recovering, || {
                Ok(KernelEvent::ActivationPrepared {
                    receipt_id: receipt_id.to_string(),
                    run_set_digest: run_set_digest
                        .ok_or("Hub receipt omitted the Run-set digest")?
                        .to_string(),
                })
            })?;
            self.advance_if(ActivationPhase::ActivationPrepared, || {
                Ok(KernelEvent::LocalCommit)
            })
        }

        fn ensure_fenced_activation(
            &mut self,
            prepared: Option<&str>,
            run_set_digest: Option<&str>,
            fenced: Option<&str>,
        ) -> DynResult {
            let prepared = prepared.ok_or("Hub receipt omitted ActivationPrepared history")?;
            self.advance_prepared_and_committed(prepared, run_set_digest)?;
            let fenced = fenced.ok_or("Hub receipt omitted ActiveFenced history")?;
            self.advance_if(ActivationPhase::LocalCommitted, || {
                Ok(KernelEvent::ActiveFenced {
                    receipt_id: fenced.to_string(),
                })
            })?;
            self.advance_if(ActivationPhase::ActiveFenced, || {
                Ok(KernelEvent::BeginProbation)
            })
        }

        fn advance_active_and_persisted(&mut self, receipt_id: &str) -> DynResult {
            self.advance_if(ActivationPhase::Probation, || {
                Ok(KernelEvent::HubActive {
                    receipt_id: receipt_id.to_string(),
                })
            })?;
            self.advance_if(ActivationPhase::HubActive, || {
                Ok(KernelEvent::PersistStable)
            })
        }

        fn log_event(
            &self,
            kind: &str,
            tx_id: Option<&str>,
            artifact: Option<&str>,
            phase: &str,
            detail: Option<&str>,
        ) -> DynResult {
            self.events
                .append("supervisor", kind, tx_id, artifact, Some(phase), detail)?;
            Ok(())
        }

        fn log_lifecycle(
            &self,
            kind: &str,
            artifact_sha256: &str,
            detail: Option<&str>,
        ) -> DynResult {
            let tx = self.kernel.payload().transaction.as_ref();
            self.log_event(
                kind,
                tx.map(|v| v.id.as_str()),
                Some(artifact_sha256),
                tx.map_or("stable", |v| v.phase.as_str()),
                detail,
            )
        }

        fn log_kernel(&self, kind: &str, phase: &str, detail: Option<&str>) -> DynResult {
            let p = self.kernel.payload();
            self.log_event(
                kind,
                p.transaction.as_ref().map(|v| v.id.as_str()),
                p.candidate.as_ref().map(|v| v.sha256.as_str()),
                phase,
                detail,
            )
        }

        fn canonicalize_pair(
            &self,
            executable: &Path,
            envelope: &Path,
            err: &'static str,
        ) -> DynResult<PathBuf> {
            let root = std::fs::canonicalize(&self.root)?;
            let exe = canonicalize_under_root(&root, executable, err)?;
            canonicalize_under_root(&root, envelope, err)?;
            Ok(exe)
        }
    }

    pub(crate) fn run_main() {
        if let Err(error) = run() {
            eprintln!("xMatrix Supervisor failed closed: {error}");
            std::process::exit(1);
        }
    }

    fn run() -> DynResult {
        let root = PathBuf::from(required_value("--daemon-root")?);
        let hub_url = required_value("--hub-url")?;
        let bootstrap_nonce = std::env::var("XMATRIX_SUPERVISOR_TRANSACTION_NONCE")?;
        let boot_pending = std::env::var("XMATRIX_SUPERVISOR_BOOT_PENDING")
            .ok()
            .as_deref()
            == Some("1");
        let mut bootstrap_control = connect_inherited_control_pipe()?;
        bootstrap_control.send(&ControlMessage::Hello {
            protocol_major: SUPERVISOR_PROTOCOL_MAJOR,
            nonce: bootstrap_nonce.clone(),
        })?;

        std::fs::create_dir_all(&root)?;
        let mut lock = std::fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(root.join("supervisor.lock"))?;
        lock.try_lock_exclusive()?;
        lock.set_len(0)?;
        writeln!(
            lock,
            "pid={}\nkind={}",
            std::process::id(),
            env!("CARGO_BIN_NAME")
        )?;
        lock.sync_all()?;

        let journal = ActivationJournal::new(root.join("activation-journal.json"));
        let mut state = SupervisorState {
            kernel: ActivationKernel::new(journal.load()?)?,
            events: ContinuityEventLog::new(root.join("continuity-events.json")),
            journal,
            root,
        };
        if boot_pending {
            bootstrap_control.send(&ControlMessage::BootPreflightReady {
                nonce: bootstrap_nonce.clone(),
            })?;
            match bootstrap_control.receive()? {
                ControlMessage::BootCommitGranted { nonce } if nonce == bootstrap_nonce => {}
                _ => return Err("Boot Verifier did not grant this pending Supervisor".into()),
            }
        }
        let mut restarts = VecDeque::new();
        let mut boot_stable_reported = false;
        loop {
            if matches!(
                state.kernel.payload().transaction.as_ref().map(|v| v.phase),
                Some(ActivationPhase::Degraded | ActivationPhase::OldExited)
            ) {
                state.apply(KernelEvent::BeginRecovery)?;
            }
            if state.kernel.payload().transaction.is_none()
                && let Some(source_hub_epoch) = state.kernel.payload().last_hub_epoch
            {
                state.apply(KernelEvent::BeginCrashRecovery {
                    transaction_id: uuid::Uuid::new_v4().to_string(),
                    nonce: uuid::Uuid::new_v4().simple().to_string(),
                    source_hub_epoch,
                })?;
            }

            let payload = state.kernel.payload();
            let selected = match payload.transaction.as_ref().map(|v| v.phase) {
                Some(
                    ActivationPhase::CandidateStaged
                    | ActivationPhase::PreflightPassed
                    | ActivationPhase::Draining
                    | ActivationPhase::OldExited
                    | ActivationPhase::Recovering
                    | ActivationPhase::ActivationPrepared,
                ) => payload
                    .candidate
                    .clone()
                    .unwrap_or_else(|| payload.committed.clone()),
                _ => payload.committed.clone(),
            };
            let executable = state.canonicalize_pair(
                &selected.executable_path,
                &selected.release_envelope_path,
                "committed daemon or envelope escaped its managed root",
            )?;
            let is_candidate = selected.sha256 != payload.committed.sha256;
            let is_exact_rollback = payload
                .transaction
                .as_ref()
                .is_some_and(|v| v.kind == TransactionKind::Rollback);
            verify_signed_artifact(
                &selected,
                current_unix_time()?,
                if is_exact_rollback {
                    selected.release_sequence
                } else {
                    payload.committed.release_sequence
                },
                Some(&payload.committed.publisher_sha256),
                !is_candidate || is_exact_rollback,
            )?;
            let transaction = payload.transaction.clone();
            state.log_lifecycle("daemon_starting", &selected.sha256, None)?;
            let control_nonce = transaction
                .as_ref()
                .map(|v| v.nonce.clone())
                .unwrap_or_else(|| uuid::Uuid::new_v4().simple().to_string());
            let mut daemon_control = InheritedControlPipe::create()?;
            let mut command = Command::new(&executable);
            command
                .arg("daemon")
                .env("XMATRIX_SUPERVISOR_PARENT", "1")
                .env("XMATRIX_HUB_URL", &hub_url)
                .env("XMATRIX_SUPERVISOR_TRANSACTION_NONCE", &control_nonce)
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null());
            if let Some(tx) = transaction.as_ref() {
                let source_epoch = tx
                    .source_hub_epoch
                    .or(state.kernel.payload().last_hub_epoch)
                    .ok_or("activation transaction has no source Hub epoch")?;
                command
                    .env("XMATRIX_DAEMON_ACTIVATION_TRANSACTION_ID", &tx.id)
                    .env(
                        "XMATRIX_DAEMON_ACTIVATION_MODE",
                        if tx.kind == TransactionKind::Rollback {
                            "rollback"
                        } else {
                            "recovering"
                        },
                    )
                    .env(
                        "XMATRIX_DAEMON_ACTIVATION_ARTIFACT_SHA256",
                        &tx.target_sha256,
                    )
                    .env(
                        "XMATRIX_DAEMON_ACTIVATION_SOURCE_EPOCH",
                        source_epoch.to_string(),
                    );
            }
            daemon_control.child_handles()?.apply(&mut command);
            command.creation_flags(CREATE_NO_WINDOW);
            let mut child = command.spawn()?;
            daemon_control.release_child_handles();
            match daemon_control.receive()? {
                ControlMessage::Hello {
                    protocol_major,
                    nonce,
                } if protocol_major == SUPERVISOR_PROTOCOL_MAJOR && nonce == control_nonce => {}
                _ => return Err("daemon inherited-pipe handshake failed".into()),
            }

            let mut receive_guard = ReplayGuard::new(control_nonce.clone())?;
            let mut send_sequence = 1u64;
            let mut channel = ControlChannel {
                pipe: &mut daemon_control,
                receive_guard: &mut receive_guard,
                send_sequence: &mut send_sequence,
                nonce: &control_nonce,
            };
            let activation_result = if transaction.is_some() {
                supervise_activation(&mut state, &mut channel)
            } else {
                match channel.receive()? {
                    ControlMessage::StableReady { hub_epoch } => {
                        state.apply(KernelEvent::RecordStableEpoch(hub_epoch))
                    }
                    _ => Err("stable daemon omitted its exact Hub epoch".into()),
                }
            };
            let stable_now =
                activation_result.is_ok() && state.kernel.payload().transaction.is_none();
            if stable_now {
                gc_unpinned_generations(&state.root, state.kernel.payload())?;
            }
            if boot_pending && !boot_stable_reported && activation_result.is_ok() {
                bootstrap_control.send(&ControlMessage::BootStable {
                    nonce: bootstrap_nonce.clone(),
                })?;
                boot_stable_reported = true;
            }
            let handoff = if stable_now {
                supervise_stable_daemon(&mut state, &mut channel)
            } else {
                Ok(false)
            };
            let status = child.wait()?;
            state.log_lifecycle(
                "daemon_exited",
                &selected.sha256,
                Some(if status.success() {
                    "success"
                } else {
                    "failure"
                }),
            )?;
            if matches!(handoff, Ok(true)) && status.success() {
                state.apply(KernelEvent::OldExited)?;
                continue;
            }
            if status.success() && activation_result.is_ok() {
                return Ok(());
            }
            if let Err(error) = activation_result {
                eprintln!("xMatrix daemon activation remained fail-closed: {error}");
                if let Some(tx) = state.kernel.payload().transaction.clone()
                    && tx.kind == TransactionKind::Update
                {
                    let fallback_epoch = tx
                        .source_hub_epoch
                        .ok_or("failed update has no source Hub epoch")?
                        .saturating_add(u64::from(matches!(
                            tx.phase,
                            ActivationPhase::ActiveFenced
                                | ActivationPhase::Probation
                                | ActivationPhase::HubActive
                                | ActivationPhase::StablePersisted
                                | ActivationPhase::StableGranted
                        )));
                    let source_hub_epoch = tx
                        .observed_hub_epoch
                        .filter(|&e| e > 0)
                        .map_or(fallback_epoch, |obs| obs.max(fallback_epoch));
                    let p = state.kernel.payload();
                    let rollback = if tx.target_sha256 == p.committed.sha256 {
                        p.previous
                            .clone()
                            .ok_or("failed committed candidate has no previous LKG")?
                    } else {
                        p.committed.clone()
                    };
                    state.apply(KernelEvent::BeginRollback {
                        transaction_id: uuid::Uuid::new_v4().to_string(),
                        nonce: uuid::Uuid::new_v4().simple().to_string(),
                        source_hub_epoch,
                        artifact: rollback,
                    })?;
                    state.log_kernel("rollback_started", "recovering", Some("candidate_failed"))?;
                    restarts.clear();
                    continue;
                }
            }
            sleep_for_restart(&mut restarts);
        }
    }

    fn sleep_for_restart(restarts: &mut VecDeque<Instant>) {
        let now = Instant::now();
        while restarts
            .front()
            .is_some_and(|value| now.duration_since(*value) >= RESTART_WINDOW)
        {
            restarts.pop_front();
        }
        if restarts.len() >= RESTART_LIMIT {
            let wait = restarts
                .front()
                .map(|oldest| RESTART_WINDOW.saturating_sub(now.duration_since(*oldest)))
                .unwrap_or(RESTART_WINDOW)
                .max(Duration::from_secs(1));
            std::thread::sleep(wait);
            return;
        }
        restarts.push_back(now);
        let shift = restarts.len().saturating_sub(1).min(4) as u32;
        std::thread::sleep(Duration::from_millis(250u64 << shift));
    }

    fn gc_unpinned_generations(root: &Path, payload: &JournalPayload) -> DynResult {
        let canonical = match std::fs::canonicalize(root.join("generations")) {
            Ok(path) => path,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            Err(error) => return Err(error.into()),
        };
        let pins = payload.pinned_generations();
        let mut removed = 0usize;
        for entry in std::fs::read_dir(&canonical)? {
            if removed >= 8 {
                break;
            }
            let entry = entry?;
            let name = entry.file_name().to_string_lossy().to_string();
            if pins.contains(&name) || !xmatrix_windows_continuity::is_safe_generation_name(&name) {
                continue;
            }
            let metadata = std::fs::symlink_metadata(entry.path())?;
            if !metadata.is_dir() || metadata.file_type().is_symlink() {
                continue;
            }
            let target = std::fs::canonicalize(entry.path())?;
            if target.parent() == Some(canonical.as_path()) {
                std::fs::remove_dir_all(target)?;
                removed += 1;
            }
        }
        Ok(())
    }

    fn supervise_activation(
        state: &mut SupervisorState,
        channel: &mut ControlChannel<'_>,
    ) -> DynResult {
        loop {
            match channel.receive()? {
                ControlMessage::HubActivationReceipt {
                    transaction_id,
                    nonce: receipt_nonce,
                    hub_epoch,
                    phase,
                    receipt_id,
                    run_set_digest,
                    prepared_receipt_id,
                    active_fenced_receipt_id,
                    active_receipt_id,
                } => {
                    let tx = state
                        .kernel
                        .payload()
                        .transaction
                        .as_ref()
                        .ok_or("Supervisor activation transaction disappeared")?;
                    if tx.id != transaction_id
                        || tx.nonce != receipt_nonce
                        || tx.nonce != channel.nonce
                        || hub_epoch == 0
                        || receipt_id.trim().is_empty()
                    {
                        return Err(
                            "Hub receipt does not match the exact Supervisor transaction".into(),
                        );
                    }
                    if state.kernel.note_observed_hub_epoch(hub_epoch) {
                        state.journal.store(state.kernel.payload())?;
                    }
                    match phase.as_str() {
                        "activation_prepared" => {
                            state.advance_prepared_and_committed(
                                &receipt_id,
                                run_set_digest.as_deref(),
                            )?;
                            channel.send(ControlMessage::LocalCommitted {
                                transaction_id: transaction_id.clone(),
                                nonce: receipt_nonce,
                            })?;
                            let cand = state
                                .kernel
                                .payload()
                                .candidate
                                .as_ref()
                                .map(|v| v.sha256.as_str());
                            state.log_event(
                                "activation_receipt",
                                Some(&transaction_id),
                                cand,
                                "activation_prepared",
                                None,
                            )?;
                        }
                        "active_fenced" => {
                            state.ensure_fenced_activation(
                                prepared_receipt_id.as_deref(),
                                run_set_digest.as_deref(),
                                Some(&receipt_id),
                            )?;
                            state.log_event(
                                "activation_receipt",
                                Some(&transaction_id),
                                Some(&state.kernel.payload().committed.sha256),
                                "active_fenced",
                                None,
                            )?;
                        }
                        "active" => {
                            state.ensure_fenced_activation(
                                prepared_receipt_id.as_deref(),
                                run_set_digest.as_deref(),
                                active_fenced_receipt_id.as_deref(),
                            )?;
                            state.advance_active_and_persisted(&receipt_id)?;
                            channel.send(ControlMessage::StableGranted {
                                transaction_id: transaction_id.clone(),
                                nonce: receipt_nonce,
                            })?;
                            state.log_event(
                                "stable_persisted",
                                Some(&transaction_id),
                                Some(&state.kernel.payload().committed.sha256),
                                "stable_persisted",
                                None,
                            )?;
                        }
                        "stable_granted" => {
                            state.ensure_fenced_activation(
                                prepared_receipt_id.as_deref(),
                                run_set_digest.as_deref(),
                                active_fenced_receipt_id.as_deref(),
                            )?;
                            state.advance_active_and_persisted(
                                active_receipt_id
                                    .as_deref()
                                    .ok_or("Hub receipt omitted Active history")?,
                            )?;
                            state.advance_if(ActivationPhase::StablePersisted, || {
                                Ok(KernelEvent::StableGranted)
                            })?;
                            state.advance_if(ActivationPhase::StableGranted, || {
                                Ok(KernelEvent::CompleteStable { hub_epoch })
                            })?;
                            state.log_event(
                                "stable_granted",
                                Some(&transaction_id),
                                Some(&state.kernel.payload().committed.sha256),
                                "stable",
                                None,
                            )?;
                            return Ok(());
                        }
                        other => {
                            return Err(format!("unexpected Hub activation phase {other}").into());
                        }
                    }
                }
                ControlMessage::FailClosed {
                    transaction_id,
                    reason,
                } => {
                    let tx = state.kernel.payload().transaction.as_ref();
                    if transaction_id.as_deref() != tx.map(|v| v.id.as_str()) {
                        return Err("fail-closed transaction identity mismatch".into());
                    }
                    if matches!(
                        tx.map(|v| v.phase),
                        Some(ActivationPhase::Recovering | ActivationPhase::ActivationPrepared)
                    ) {
                        let event = if tx.is_some_and(|t| t.kind == TransactionKind::Update) {
                            KernelEvent::AbortBeforeCommit
                        } else {
                            KernelEvent::Degrade
                        };
                        state.apply(event)?;
                    }
                    return Err(format!("daemon entered fail-closed recovery: {reason}").into());
                }
                _ => return Err("unexpected daemon activation control message".into()),
            }
        }
    }

    fn windowless_probe_command(executable: &Path) -> Command {
        let mut command = Command::new(executable);
        command
            .env_remove("XMATRIX_SUPERVISOR_CONTROL_PROTOCOL")
            .env_remove("XMATRIX_SUPERVISOR_CONTROL_READ_HANDLE")
            .env_remove("XMATRIX_SUPERVISOR_CONTROL_WRITE_HANDLE")
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW);
        command
    }

    fn wait_bounded(
        child: &mut std::process::Child,
        timeout: Duration,
    ) -> DynResult<Option<ExitStatus>> {
        let deadline = Instant::now() + timeout;
        loop {
            if let Some(status) = child.try_wait()? {
                return Ok(Some(status));
            }
            if Instant::now() >= deadline {
                let _ = child.kill();
                let _ = child.wait();
                return Ok(None);
            }
            std::thread::sleep(Duration::from_millis(50));
        }
    }

    fn reported_version(candidate: &Path) -> DynResult<String> {
        let mut child = windowless_probe_command(candidate)
            .arg("--version")
            .stdout(Stdio::piped())
            .spawn()?;
        let Some(status) = wait_bounded(&mut child, Duration::from_secs(30))? else {
            return Err("candidate --version did not finish within 30 seconds".into());
        };
        let mut output = String::new();
        if let Some(stdout) = child.stdout.take() {
            stdout.take(4096).read_to_string(&mut output)?;
        }
        if !status.success() {
            return Err("candidate --version failed".into());
        }
        Ok(output)
    }

    fn supervise_stable_daemon(
        state: &mut SupervisorState,
        channel: &mut ControlChannel<'_>,
    ) -> DynResult<bool> {
        loop {
            let ControlMessage::StageCandidate {
                transaction_id,
                nonce,
                source_hub_epoch,
                artifact,
            } = channel.receive()?
            else {
                return Err("stable daemon sent an unexpected Supervisor control message".into());
            };
            if transaction_id.trim().is_empty() || nonce.len() < 32 || source_hub_epoch == 0 {
                return Err("candidate transaction identity is invalid".into());
            }
            artifact.validate()?;
            let candidate = state.canonicalize_pair(
                &artifact.executable_path,
                &artifact.release_envelope_path,
                "candidate or signed envelope escaped its managed root",
            )?;
            verify_signed_artifact(
                &artifact,
                current_unix_time()?,
                state.kernel.payload().committed.release_sequence,
                Some(&state.kernel.payload().committed.publisher_sha256),
                false,
            )?;
            verify_reported_version(&reported_version(&candidate)?, &artifact.version)?;
            state.apply(KernelEvent::StageCandidate {
                transaction_id: transaction_id.clone(),
                nonce: nonce.clone(),
                kind: TransactionKind::Update,
                source_hub_epoch: Some(source_hub_epoch),
                artifact,
            })?;
            state.log_kernel("candidate_staged", "candidate_staged", None)?;

            let mut preflight = windowless_probe_command(&candidate);
            preflight
                .arg("daemon")
                .env("XMATRIX_DAEMON_PREFLIGHT", "1")
                .stdout(Stdio::null());
            let mut child = preflight.spawn()?;
            if !wait_bounded(&mut child, Duration::from_secs(30))?.is_some_and(|s| s.success()) {
                state.apply(KernelEvent::AbortBeforeCommit)?;
                channel.send(ControlMessage::FailClosed {
                    transaction_id: Some(transaction_id),
                    reason: "candidate daemon preflight failed".into(),
                })?;
                continue;
            }
            state.apply(KernelEvent::PreflightPassed)?;
            state.apply(KernelEvent::BeginDrain)?;
            channel.send(ControlMessage::BeginDrain {
                transaction_id: transaction_id.clone(),
                nonce: nonce.clone(),
            })?;
            match channel.receive()? {
                ControlMessage::DrainReady {
                    transaction_id: rx_tx,
                    nonce: rx_nonce,
                    run_set_digest,
                    generation_pins,
                } if rx_tx == transaction_id && rx_nonce == nonce => {
                    state.apply(KernelEvent::DrainReady {
                        run_set_digest,
                        generation_pins,
                    })?;
                    state.log_kernel("drain_ready", "draining", None)?;
                }
                ControlMessage::AbortDrain {
                    transaction_id: rx_tx,
                    nonce: rx_nonce,
                    ..
                } if rx_tx == transaction_id && rx_nonce == nonce => {
                    state.apply(KernelEvent::AbortBeforeCommit)?;
                    channel.send(ControlMessage::DrainAborted {
                        transaction_id,
                        nonce,
                    })?;
                    continue;
                }
                _ => {
                    return Err(
                        "daemon drain evidence does not match the candidate transaction".into(),
                    );
                }
            }
            channel.send(ControlMessage::CommitExit {
                transaction_id,
                nonce,
            })?;
            state.log_kernel("commit_exit_granted", "draining", None)?;
            return Ok(true);
        }
    }
}
