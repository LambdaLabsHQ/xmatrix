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
        ContinuityError, ContinuityEventLog, ControlMessage, InheritedControlPipe, JournalPayload,
        KernelEvent, ReplayGuard, SUPERVISOR_PROTOCOL_MAJOR, TransactionKind,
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

    pub(crate) fn run_main() {
        if let Err(error) = run() {
            eprintln!("xMatrix Supervisor failed closed: {error}");
            std::process::exit(1);
        }
    }

    fn run() -> DynResult {
        let root = required_path("--daemon-root")?;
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
        let events = ContinuityEventLog::new(root.join("continuity-events.json"));
        let mut kernel = ActivationKernel::new(journal.load()?)?;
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
                kernel.payload().transaction.as_ref().map(|v| v.phase),
                Some(ActivationPhase::Degraded | ActivationPhase::OldExited)
            ) {
                apply_and_store(&journal, &mut kernel, KernelEvent::BeginRecovery)?;
            }
            if kernel.payload().transaction.is_none()
                && let Some(source_hub_epoch) = kernel.payload().last_hub_epoch
            {
                apply_and_store(
                    &journal,
                    &mut kernel,
                    KernelEvent::BeginCrashRecovery {
                        transaction_id: uuid::Uuid::new_v4().to_string(),
                        nonce: uuid::Uuid::new_v4().simple().to_string(),
                        source_hub_epoch,
                    },
                )?;
            }

            let selected = match kernel.payload().transaction.as_ref().map(|v| v.phase) {
                Some(
                    ActivationPhase::CandidateStaged
                    | ActivationPhase::PreflightPassed
                    | ActivationPhase::Draining
                    | ActivationPhase::OldExited
                    | ActivationPhase::Recovering
                    | ActivationPhase::ActivationPrepared,
                ) => kernel
                    .payload()
                    .candidate
                    .clone()
                    .unwrap_or_else(|| kernel.payload().committed.clone()),
                _ => kernel.payload().committed.clone(),
            };
            let (executable, _) = canonicalize_in_root(
                &root,
                &selected.executable_path,
                &selected.release_envelope_path,
                "committed daemon or envelope escaped its managed root",
            )?;
            let is_candidate = selected.sha256 != kernel.payload().committed.sha256;
            let is_exact_rollback = kernel
                .payload()
                .transaction
                .as_ref()
                .is_some_and(|v| v.kind == TransactionKind::Rollback);
            verify_signed_artifact(
                &selected,
                current_unix_time()?,
                if is_exact_rollback {
                    selected.release_sequence
                } else {
                    kernel.payload().committed.release_sequence
                },
                Some(&kernel.payload().committed.publisher_sha256),
                !is_candidate || is_exact_rollback,
            )?;
            let transaction = kernel.payload().transaction.clone();
            append_lifecycle_event(&events, &kernel, "daemon_starting", &selected.sha256, None)?;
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
            if let Some(transaction) = transaction.as_ref() {
                let source_epoch = transaction
                    .source_hub_epoch
                    .or(kernel.payload().last_hub_epoch)
                    .ok_or("activation transaction has no source Hub epoch")?;
                command
                    .env("XMATRIX_DAEMON_ACTIVATION_TRANSACTION_ID", &transaction.id)
                    .env(
                        "XMATRIX_DAEMON_ACTIVATION_MODE",
                        if transaction.kind == TransactionKind::Rollback {
                            "rollback"
                        } else {
                            "recovering"
                        },
                    )
                    .env(
                        "XMATRIX_DAEMON_ACTIVATION_ARTIFACT_SHA256",
                        &transaction.target_sha256,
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
                supervise_activation(&journal, &mut kernel, &mut channel, &events)
            } else {
                match channel.receive()? {
                    ControlMessage::StableReady { hub_epoch } => apply_and_store(
                        &journal,
                        &mut kernel,
                        KernelEvent::RecordStableEpoch(hub_epoch),
                    ),
                    _ => Err("stable daemon omitted its exact Hub epoch".into()),
                }
            };
            if activation_result.is_ok() && kernel.payload().transaction.is_none() {
                gc_unpinned_generations(&root, kernel.payload())?;
            }
            if boot_pending && !boot_stable_reported && activation_result.is_ok() {
                bootstrap_control.send(&ControlMessage::BootStable {
                    nonce: bootstrap_nonce.clone(),
                })?;
                boot_stable_reported = true;
            }
            let handoff = if activation_result.is_ok() && kernel.payload().transaction.is_none() {
                supervise_stable_daemon(&root, &journal, &mut kernel, &mut channel, &events)
            } else {
                Ok(false)
            };
            let status = child.wait()?;
            append_lifecycle_event(
                &events,
                &kernel,
                "daemon_exited",
                &selected.sha256,
                Some(if status.success() {
                    "success"
                } else {
                    "failure"
                }),
            )?;
            if matches!(handoff, Ok(true)) && status.success() {
                apply_and_store(&journal, &mut kernel, KernelEvent::OldExited)?;
                continue;
            }
            if status.success() && activation_result.is_ok() {
                return Ok(());
            }
            if let Err(error) = activation_result {
                eprintln!("xMatrix daemon activation remained fail-closed: {error}");
                if let Some(transaction) = kernel.payload().transaction.clone()
                    && transaction.kind == TransactionKind::Update
                {
                    let fallback_epoch = transaction
                        .source_hub_epoch
                        .ok_or("failed update has no source Hub epoch")?
                        .saturating_add(u64::from(matches!(
                            transaction.phase,
                            ActivationPhase::ActiveFenced
                                | ActivationPhase::Probation
                                | ActivationPhase::HubActive
                                | ActivationPhase::StablePersisted
                                | ActivationPhase::StableGranted
                        )));
                    let source_hub_epoch = transaction
                        .observed_hub_epoch
                        .filter(|&epoch| epoch > 0)
                        .map_or(fallback_epoch, |observed| observed.max(fallback_epoch));
                    let rollback = if transaction.target_sha256 == kernel.payload().committed.sha256
                    {
                        kernel
                            .payload()
                            .previous
                            .clone()
                            .ok_or("failed committed candidate has no previous LKG")?
                    } else {
                        kernel.payload().committed.clone()
                    };
                    apply_and_store(
                        &journal,
                        &mut kernel,
                        KernelEvent::BeginRollback {
                            transaction_id: uuid::Uuid::new_v4().to_string(),
                            nonce: uuid::Uuid::new_v4().simple().to_string(),
                            source_hub_epoch,
                            artifact: rollback,
                        },
                    )?;
                    append_kernel_event(
                        &events,
                        &kernel,
                        "rollback_started",
                        "recovering",
                        Some("candidate_failed"),
                    )?;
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
            if pins.contains(&name)
                || name.is_empty()
                || name.len() > 128
                || !name
                    .bytes()
                    .all(|v| v.is_ascii_alphanumeric() || b"._-".contains(&v))
            {
                continue;
            }
            let metadata = std::fs::symlink_metadata(entry.path())?;
            if !metadata.is_dir() || metadata.file_type().is_symlink() {
                continue;
            }
            let target = std::fs::canonicalize(entry.path())?;
            if target.parent() != Some(canonical.as_path()) {
                continue;
            }
            std::fs::remove_dir_all(target)?;
            removed += 1;
        }
        Ok(())
    }

    fn supervise_activation(
        journal: &ActivationJournal,
        kernel: &mut ActivationKernel,
        channel: &mut ControlChannel<'_>,
        events: &ContinuityEventLog,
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
                    let transaction = kernel
                        .payload()
                        .transaction
                        .as_ref()
                        .ok_or("Supervisor activation transaction disappeared")?;
                    if transaction.id != transaction_id
                        || transaction.nonce != receipt_nonce
                        || transaction.nonce != channel.nonce
                        || hub_epoch == 0
                        || receipt_id.trim().is_empty()
                    {
                        return Err(
                            "Hub receipt does not match the exact Supervisor transaction".into(),
                        );
                    }
                    if kernel.note_observed_hub_epoch(hub_epoch) {
                        journal.store(kernel.payload())?;
                    }
                    let record = |kind: &str, artifact: Option<&str>, phase_label: &str| {
                        events.append(
                            "supervisor",
                            kind,
                            Some(&transaction_id),
                            artifact,
                            Some(phase_label),
                            None,
                        )
                    };
                    match phase.as_str() {
                        "activation_prepared" => {
                            advance_prepared_and_committed(
                                journal,
                                kernel,
                                &receipt_id,
                                run_set_digest.as_deref(),
                            )?;
                            channel.send(ControlMessage::LocalCommitted {
                                transaction_id: transaction_id.clone(),
                                nonce: receipt_nonce,
                            })?;
                            record(
                                "activation_receipt",
                                kernel
                                    .payload()
                                    .candidate
                                    .as_ref()
                                    .map(|v| v.sha256.as_str()),
                                "activation_prepared",
                            )?;
                        }
                        "active_fenced" => {
                            ensure_received_fenced_activation(
                                journal,
                                kernel,
                                prepared_receipt_id.as_deref(),
                                run_set_digest.as_deref(),
                                Some(&receipt_id),
                            )?;
                            record(
                                "activation_receipt",
                                Some(&kernel.payload().committed.sha256),
                                "active_fenced",
                            )?;
                        }
                        "active" => {
                            ensure_received_fenced_activation(
                                journal,
                                kernel,
                                prepared_receipt_id.as_deref(),
                                run_set_digest.as_deref(),
                                active_fenced_receipt_id.as_deref(),
                            )?;
                            advance_active_and_persisted(journal, kernel, &receipt_id)?;
                            channel.send(ControlMessage::StableGranted {
                                transaction_id: transaction_id.clone(),
                                nonce: receipt_nonce,
                            })?;
                            record(
                                "stable_persisted",
                                Some(&kernel.payload().committed.sha256),
                                "stable_persisted",
                            )?;
                        }
                        "stable_granted" => {
                            ensure_received_fenced_activation(
                                journal,
                                kernel,
                                prepared_receipt_id.as_deref(),
                                run_set_digest.as_deref(),
                                active_fenced_receipt_id.as_deref(),
                            )?;
                            advance_active_and_persisted(
                                journal,
                                kernel,
                                active_receipt_id
                                    .as_deref()
                                    .ok_or("Hub receipt omitted Active history")?,
                            )?;
                            advance_if_phase(
                                journal,
                                kernel,
                                ActivationPhase::StablePersisted,
                                || Ok(KernelEvent::StableGranted),
                            )?;
                            advance_if_phase(
                                journal,
                                kernel,
                                ActivationPhase::StableGranted,
                                || Ok(KernelEvent::CompleteStable { hub_epoch }),
                            )?;
                            record(
                                "stable_granted",
                                Some(&kernel.payload().committed.sha256),
                                "stable",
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
                    if transaction_id.as_deref()
                        != kernel.payload().transaction.as_ref().map(|v| v.id.as_str())
                    {
                        return Err("fail-closed transaction identity mismatch".into());
                    }
                    if matches!(
                        kernel.payload().transaction.as_ref().map(|v| v.phase),
                        Some(ActivationPhase::Recovering | ActivationPhase::ActivationPrepared)
                    ) {
                        let event = if kernel
                            .payload()
                            .transaction
                            .as_ref()
                            .is_some_and(|t| t.kind == TransactionKind::Update)
                        {
                            KernelEvent::AbortBeforeCommit
                        } else {
                            KernelEvent::Degrade
                        };
                        apply_and_store(journal, kernel, event)?;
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

    /// The first `--version` line of a verified candidate, from a windowless run
    /// bounded to 30 seconds and stripped of the Supervisor's control handles.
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
        root: &Path,
        journal: &ActivationJournal,
        kernel: &mut ActivationKernel,
        channel: &mut ControlChannel<'_>,
        events: &ContinuityEventLog,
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
            let (candidate, _) = canonicalize_in_root(
                root,
                &artifact.executable_path,
                &artifact.release_envelope_path,
                "candidate or signed envelope escaped its managed root",
            )?;
            verify_signed_artifact(
                &artifact,
                current_unix_time()?,
                kernel.payload().committed.release_sequence,
                Some(&kernel.payload().committed.publisher_sha256),
                false,
            )?;
            // The envelope signs these bytes and their release sequence, which one
            // core's betas share, but not the version the daemon reported for them. Run
            // the verified bytes to prove that version before the kernel orders it
            // against the committed release.
            verify_reported_version(&reported_version(&candidate)?, &artifact.version)?;
            apply_and_store(
                journal,
                kernel,
                KernelEvent::StageCandidate {
                    transaction_id: transaction_id.clone(),
                    nonce: nonce.clone(),
                    kind: TransactionKind::Update,
                    source_hub_epoch: Some(source_hub_epoch),
                    artifact,
                },
            )?;
            append_kernel_event(events, kernel, "candidate_staged", "candidate_staged", None)?;

            let mut preflight = windowless_probe_command(&candidate);
            preflight
                .arg("daemon")
                .env("XMATRIX_DAEMON_PREFLIGHT", "1")
                .stdout(Stdio::null());
            let mut child = preflight.spawn()?;
            let preflight_ok =
                wait_bounded(&mut child, Duration::from_secs(30))?.is_some_and(|s| s.success());
            if !preflight_ok {
                apply_and_store(journal, kernel, KernelEvent::AbortBeforeCommit)?;
                channel.send(ControlMessage::FailClosed {
                    transaction_id: Some(transaction_id),
                    reason: "candidate daemon preflight failed".into(),
                })?;
                continue;
            }
            apply_and_store(journal, kernel, KernelEvent::PreflightPassed)?;
            apply_and_store(journal, kernel, KernelEvent::BeginDrain)?;
            channel.send(ControlMessage::BeginDrain {
                transaction_id: transaction_id.clone(),
                nonce: nonce.clone(),
            })?;
            match channel.receive()? {
                ControlMessage::DrainReady {
                    transaction_id: received_transaction,
                    nonce: received_nonce,
                    run_set_digest,
                    generation_pins,
                } if received_transaction == transaction_id && received_nonce == nonce => {
                    apply_and_store(
                        journal,
                        kernel,
                        KernelEvent::DrainReady {
                            run_set_digest,
                            generation_pins,
                        },
                    )?;
                    append_kernel_event(events, kernel, "drain_ready", "draining", None)?;
                }
                ControlMessage::AbortDrain {
                    transaction_id: received_transaction,
                    nonce: received_nonce,
                    reason: _,
                } if received_transaction == transaction_id && received_nonce == nonce => {
                    apply_and_store(journal, kernel, KernelEvent::AbortBeforeCommit)?;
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
            append_kernel_event(events, kernel, "commit_exit_granted", "draining", None)?;
            return Ok(true);
        }
    }

    fn canonicalize_in_root(
        root: &Path,
        executable: &Path,
        envelope: &Path,
        error_message: &'static str,
    ) -> DynResult<(PathBuf, PathBuf)> {
        let canonical_root = std::fs::canonicalize(root)?;
        let executable = std::fs::canonicalize(executable)?;
        let envelope = std::fs::canonicalize(envelope)?;
        if !executable.starts_with(&canonical_root) || !envelope.starts_with(&canonical_root) {
            return Err(error_message.into());
        }
        Ok((executable, envelope))
    }

    fn activation_phase_label(phase: ActivationPhase) -> &'static str {
        match phase {
            ActivationPhase::Stable => "stable",
            ActivationPhase::CandidateStaged => "candidate_staged",
            ActivationPhase::PreflightPassed => "preflight_passed",
            ActivationPhase::Draining => "draining",
            ActivationPhase::OldExited => "old_exited",
            ActivationPhase::Recovering => "recovering",
            ActivationPhase::ActivationPrepared => "activation_prepared",
            ActivationPhase::LocalCommitted => "local_committed",
            ActivationPhase::ActiveFenced => "active_fenced",
            ActivationPhase::Probation => "probation",
            ActivationPhase::HubActive => "hub_active",
            ActivationPhase::StablePersisted => "stable_persisted",
            ActivationPhase::StableGranted => "stable_granted",
            ActivationPhase::RolledBack => "rolled_back",
            ActivationPhase::Degraded => "degraded",
        }
    }

    fn apply_and_store(
        journal: &ActivationJournal,
        kernel: &mut ActivationKernel,
        event: KernelEvent,
    ) -> DynResult {
        kernel.apply(event)?;
        journal.store(kernel.payload())?;
        Ok(())
    }

    fn advance_if_phase(
        journal: &ActivationJournal,
        kernel: &mut ActivationKernel,
        expected: ActivationPhase,
        event: impl FnOnce() -> DynResult<KernelEvent>,
    ) -> DynResult {
        let phase = kernel
            .payload()
            .transaction
            .as_ref()
            .expect("activation transaction")
            .phase;
        if phase == expected {
            apply_and_store(journal, kernel, event()?)?;
        }
        Ok(())
    }

    fn advance_prepared_and_committed(
        journal: &ActivationJournal,
        kernel: &mut ActivationKernel,
        receipt_id: &str,
        run_set_digest: Option<&str>,
    ) -> DynResult {
        advance_if_phase(journal, kernel, ActivationPhase::Recovering, || {
            Ok(KernelEvent::ActivationPrepared {
                receipt_id: receipt_id.to_string(),
                run_set_digest: run_set_digest
                    .ok_or("Hub receipt omitted the Run-set digest")?
                    .to_string(),
            })
        })?;
        advance_if_phase(journal, kernel, ActivationPhase::ActivationPrepared, || {
            Ok(KernelEvent::LocalCommit)
        })
    }

    fn ensure_received_fenced_activation(
        journal: &ActivationJournal,
        kernel: &mut ActivationKernel,
        prepared_receipt_id: Option<&str>,
        run_set_digest: Option<&str>,
        fenced_receipt_id: Option<&str>,
    ) -> DynResult {
        let prepared =
            prepared_receipt_id.ok_or("Hub receipt omitted ActivationPrepared history")?;
        advance_prepared_and_committed(journal, kernel, prepared, run_set_digest)?;
        let fenced = fenced_receipt_id.ok_or("Hub receipt omitted ActiveFenced history")?;
        advance_if_phase(journal, kernel, ActivationPhase::LocalCommitted, || {
            Ok(KernelEvent::ActiveFenced {
                receipt_id: fenced.to_string(),
            })
        })?;
        advance_if_phase(journal, kernel, ActivationPhase::ActiveFenced, || {
            Ok(KernelEvent::BeginProbation)
        })
    }

    fn advance_active_and_persisted(
        journal: &ActivationJournal,
        kernel: &mut ActivationKernel,
        receipt_id: &str,
    ) -> DynResult {
        advance_if_phase(journal, kernel, ActivationPhase::Probation, || {
            Ok(KernelEvent::HubActive {
                receipt_id: receipt_id.to_string(),
            })
        })?;
        advance_if_phase(journal, kernel, ActivationPhase::HubActive, || {
            Ok(KernelEvent::PersistStable)
        })
    }

    fn required_path(flag: &str) -> DynResult<PathBuf> {
        Ok(required_value(flag)?.into())
    }

    fn append_lifecycle_event(
        events: &ContinuityEventLog,
        kernel: &ActivationKernel,
        kind: &str,
        artifact_sha256: &str,
        detail: Option<&str>,
    ) -> Result<(), ContinuityError> {
        let tx = kernel.payload().transaction.as_ref();
        events
            .append(
                "supervisor",
                kind,
                tx.map(|v| v.id.as_str()),
                Some(artifact_sha256),
                tx.map(|v| activation_phase_label(v.phase))
                    .or(Some("stable")),
                detail,
            )
            .map(|_| ())
    }

    fn append_kernel_event(
        events: &ContinuityEventLog,
        kernel: &ActivationKernel,
        kind: &str,
        phase: &str,
        detail: Option<&str>,
    ) -> Result<(), ContinuityError> {
        events
            .append(
                "supervisor",
                kind,
                kernel.payload().transaction.as_ref().map(|v| v.id.as_str()),
                kernel
                    .payload()
                    .candidate
                    .as_ref()
                    .map(|v| v.sha256.as_str()),
                Some(phase),
                detail,
            )
            .map(|_| ())
    }
}
