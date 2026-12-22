#![deny(warnings)]
#![cfg_attr(windows, windows_subsystem = "windows")]

#[cfg(not(windows))]
fn main() {
    eprintln!("xmatrix-bootstrap is a Windows-only artifact");
    std::process::exit(2);
}

#[cfg(windows)]
fn main() {
    if let Err(error) = win::run() {
        eprintln!("xMatrix Boot Verifier failed closed: {error}");
        std::process::exit(1);
    }
}

#[cfg(windows)]
mod win {
    use std::collections::{BTreeMap, BTreeSet};
    use std::os::windows::process::CommandExt as _;
    use std::path::{Path, PathBuf};
    use std::process::{Child, Command, Stdio};

    use xmatrix_windows_continuity::{
        ActivationJournal, ActivationPhase, ActivationTransaction, ArtifactIdentity, BootJournal,
        BootPayload, BootPhase, ContinuityError, ContinuityEventLog, ControlMessage,
        InheritedControlPipe, JOURNAL_SCHEMA, JournalPayload, SUPERVISOR_PROTOCOL_MAJOR,
        TransactionKind, current_unix_time, insert_bounded_quarantine,
        required_process_argument as required_value, sha256_file, verify_authenticode_publisher,
        verify_signed_artifact,
    };

    type DynResult<T = ()> = Result<T, Box<dyn std::error::Error>>;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    pub(super) fn run() -> DynResult {
        if std::env::args().any(|v| v == "--verify-release-artifact") {
            return verify_release_artifact();
        }
        let root = required_path("--root")?;
        if std::env::args().any(|v| v == "--initialize") {
            return initialize(&root);
        }
        if std::env::args().any(|v| v == "--stage-supervisor") {
            return stage_supervisor(&root);
        }
        let hub_url = required_value("--hub-url")?;
        let journal = BootJournal::new(root.join("boot-journal.json"));
        let events = ContinuityEventLog::new(root.join("continuity-events.json"));
        let canonical_root = std::fs::canonicalize(&root)?;
        let mut payload = journal.load()?;
        loop {
            let pending_boot = payload.phase == BootPhase::Pending;
            let selected = payload.selected()?.clone();
            let executable = std::fs::canonicalize(&selected.executable_path)?;
            let envelope = std::fs::canonicalize(&selected.release_envelope_path)?;
            if !executable.starts_with(&canonical_root) || !envelope.starts_with(&canonical_root) {
                return Err("selected Supervisor escaped its managed root".into());
            }
            verify_signed_artifact(
                &selected,
                current_unix_time()?,
                selected.release_sequence,
                Some(&payload.committed.publisher_sha256),
                !pending_boot,
            )?;
            events.append(
                "bootstrap",
                "supervisor_selected",
                None,
                Some(&selected.sha256),
                Some(if pending_boot { "pending" } else { "stable" }),
                None,
            )?;
            let nonce = uuid::Uuid::new_v4().simple().to_string();
            let mut control = InheritedControlPipe::create()?;
            let mut command = Command::new(&executable);
            command
                .args([
                    "--daemon-root",
                    root.to_string_lossy().as_ref(),
                    "--hub-url",
                    &hub_url,
                ])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .env("XMATRIX_SUPERVISOR_TRANSACTION_NONCE", &nonce)
                .env(
                    "XMATRIX_SUPERVISOR_BOOT_PENDING",
                    if pending_boot { "1" } else { "0" },
                );
            control.child_handles()?.apply(&mut command);
            command.creation_flags(CREATE_NO_WINDOW);
            let mut child = command.spawn()?;
            control.release_child_handles();
            if !matches!(
                control.receive(),
                Ok(ControlMessage::Hello { protocol_major, nonce: received })
                    if protocol_major == SUPERVISOR_PROTOCOL_MAJOR && received == nonce
            ) {
                if pending_boot {
                    fail_pending_boot(
                        &mut child,
                        &journal,
                        &events,
                        &mut payload,
                        "handshake_failed",
                    )?;
                    continue;
                }
                return Err("Supervisor inherited-pipe handshake failed".into());
            }
            if pending_boot {
                if !matches!(
                    control.receive(),
                    Ok(ControlMessage::BootPreflightReady { nonce: received }) if received == nonce
                ) {
                    fail_pending_boot(
                        &mut child,
                        &journal,
                        &events,
                        &mut payload,
                        "preflight_failed",
                    )?;
                    continue;
                }
                control.send(&ControlMessage::BootCommitGranted {
                    nonce: nonce.clone(),
                })?;
                if !matches!(
                    control.receive(),
                    Ok(ControlMessage::BootStable { nonce: received }) if received == nonce
                ) {
                    fail_pending_boot(
                        &mut child,
                        &journal,
                        &events,
                        &mut payload,
                        "boot_stable_missing",
                    )?;
                    continue;
                }
                let promoted = payload
                    .pending
                    .take()
                    .ok_or("pending boot lost its Supervisor artifact")?;
                payload.previous = Some(std::mem::replace(&mut payload.committed, promoted));
                payload.phase = BootPhase::Stable;
                payload.revision = payload.revision.saturating_add(1);
                journal.store(&payload)?;
                events.append(
                    "bootstrap",
                    "supervisor_committed",
                    None,
                    Some(&payload.committed.sha256),
                    Some("stable"),
                    None,
                )?;
            }
            let status = child.wait()?;
            return if status.success() {
                Ok(())
            } else {
                Err(format!("Supervisor exited with {status}").into())
            };
        }
    }

    fn build_artifact_identity(
        generation: String,
        executable_path: PathBuf,
        release_envelope_path: PathBuf,
        version: String,
        target: String,
        release_sequence: u64,
    ) -> DynResult<ArtifactIdentity> {
        let publisher_sha256 = verify_authenticode_publisher(&executable_path)?;
        Ok(ArtifactIdentity {
            generation,
            sha256: sha256_file(&executable_path)?,
            executable_path,
            release_envelope_sha256: sha256_file(&release_envelope_path)?,
            release_envelope_path,
            publisher_sha256,
            version,
            target,
            release_sequence,
            protocol_min: 1,
            protocol_max: 1,
        })
    }

    fn generation_from_parent(path: &Path, err: &'static str) -> DynResult<String> {
        path.parent()
            .and_then(Path::file_name)
            .and_then(|v| v.to_str())
            .map(str::to_string)
            .ok_or_else(|| err.into())
    }

    fn verify_release_artifact() -> DynResult {
        let current_publisher = verify_authenticode_publisher(&std::env::current_exe()?)?;
        let identity = build_artifact_identity(
            "release-verification".into(),
            std::fs::canonicalize(required_path("--artifact")?)?,
            std::fs::canonicalize(required_path("--release-envelope")?)?,
            required_value("--version")?,
            required_value("--target")?,
            required_value("--release-sequence")?.parse()?,
        )?;
        verify_signed_artifact(
            &identity,
            current_unix_time()?,
            identity.release_sequence,
            Some(&current_publisher),
            false,
        )?;
        Ok(())
    }

    fn stage_supervisor(root: &Path) -> DynResult {
        let root = std::fs::canonicalize(root)?;
        let supervisor = std::fs::canonicalize(required_path("--supervisor")?)?;
        let release_envelope = std::fs::canonicalize(required_path("--release-envelope")?)?;
        if !supervisor.starts_with(&root) || !release_envelope.starts_with(&root) {
            return Err("pending Supervisor escapes the managed root".into());
        }
        let generation =
            generation_from_parent(&supervisor, "pending Supervisor generation is invalid")?;
        let artifact = build_artifact_identity(
            generation,
            supervisor,
            release_envelope,
            required_value("--version")?,
            required_value("--target")?,
            required_value("--release-sequence")?.parse()?,
        )?;
        artifact.validate()?;
        let journal = BootJournal::new(root.join("boot-journal.json"));
        let mut payload = journal.load()?;
        verify_signed_artifact(
            &artifact,
            current_unix_time()?,
            payload.committed.release_sequence,
            Some(&payload.committed.publisher_sha256),
            false,
        )?;
        if payload.committed.sha256 == artifact.sha256 {
            return Ok(());
        }
        if artifact.release_sequence < payload.committed.release_sequence
            || payload.quarantined_sha256.contains(&artifact.sha256)
        {
            return Err("pending Supervisor violates rollback floor or quarantine".into());
        }
        payload.pending = Some(artifact);
        payload.phase = BootPhase::Pending;
        payload.revision = payload.revision.saturating_add(1);
        journal.store(&payload)?;
        ContinuityEventLog::new(root.join("continuity-events.json")).append(
            "bootstrap",
            "supervisor_staged",
            None,
            payload.pending.as_ref().map(|v| v.sha256.as_str()),
            Some("pending"),
            None,
        )?;
        Ok(())
    }

    fn fail_pending_boot(
        child: &mut Child,
        journal: &BootJournal,
        events: &ContinuityEventLog,
        payload: &mut BootPayload,
        detail_code: &str,
    ) -> DynResult {
        let _ = child.kill();
        let _ = child.wait();
        let pending = payload
            .pending
            .take()
            .ok_or("pending boot lost its Supervisor artifact")?;
        let quarantined_sha256 = pending.sha256.clone();
        insert_bounded_quarantine(&mut payload.quarantined_sha256, quarantined_sha256.clone());
        payload.phase = BootPhase::Stable;
        payload.revision = payload.revision.saturating_add(1);
        journal.store(payload)?;
        events.append(
            "bootstrap",
            "supervisor_quarantined",
            None,
            Some(&quarantined_sha256),
            Some("quarantined"),
            Some(detail_code),
        )?;
        Ok(())
    }

    fn initialize(root: &Path) -> DynResult {
        std::fs::create_dir_all(root)?;
        let root = std::fs::canonicalize(root)?;
        let in_root = |path: PathBuf| -> DynResult<PathBuf> {
            let path = std::fs::canonicalize(path)?;
            if !path.starts_with(&root) {
                return Err("initial continuity artifacts escape the managed root".into());
            }
            Ok(path)
        };
        let supervisor = in_root(required_path("--supervisor")?)?;
        let daemon = in_root(required_path("--daemon")?)?;
        let supervisor_envelope = in_root(required_path("--supervisor-envelope")?)?;
        let daemon_envelope = in_root(required_path("--daemon-envelope")?)?;
        let recovery_supervisor = optional_value("--recovery-supervisor")
            .map(|p| in_root(p.into()))
            .transpose()?;
        let recovery_envelope = optional_value("--recovery-envelope")
            .map(|p| in_root(p.into()))
            .transpose()?;

        let version = required_value("--version")?;
        let target = required_value("--target")?;
        let release_sequence = required_value("--release-sequence")?.parse::<u64>()?;
        if release_sequence == 0 {
            return Err("release sequence must be positive".into());
        }
        let make_identity = |path: PathBuf, envelope: PathBuf| -> DynResult<ArtifactIdentity> {
            let generation = generation_from_parent(&path, "artifact generation is invalid")?;
            build_artifact_identity(
                generation,
                path,
                envelope,
                version.clone(),
                target.clone(),
                release_sequence,
            )
        };
        let supervisor = make_identity(supervisor, supervisor_envelope)?;
        let daemon = make_identity(daemon, daemon_envelope)?;
        let recovery = recovery_supervisor
            .zip(recovery_envelope)
            .map(|(path, envelope)| make_identity(path, envelope))
            .transpose()?;
        if supervisor.publisher_sha256 != daemon.publisher_sha256
            || recovery
                .as_ref()
                .is_some_and(|a| a.publisher_sha256 != supervisor.publisher_sha256)
        {
            return Err("initial continuity artifacts have different publishers".into());
        }
        let now = current_unix_time()?;
        for (artifact, expected_pub) in [
            (&supervisor, &daemon.publisher_sha256),
            (&daemon, &supervisor.publisher_sha256),
        ]
        .into_iter()
        .chain(recovery.as_ref().map(|r| (r, &supervisor.publisher_sha256)))
        {
            verify_signed_artifact(artifact, now, release_sequence, Some(expected_pub), false)?;
        }

        let migration_transaction = optional_value("--migration-transaction");
        let migration_nonce = optional_value("--migration-nonce");
        let migration_source_epoch = optional_value("--migration-source-epoch")
            .map(|v| v.parse::<u64>())
            .transpose()?;
        if [
            migration_transaction.is_some(),
            migration_nonce.is_some(),
            migration_source_epoch.is_some(),
        ]
        .into_iter()
        .any(|present| present)
            && !(migration_transaction.is_some()
                && migration_nonce.as_ref().is_some_and(|v| v.len() >= 32)
                && migration_source_epoch.is_some_and(|v| v > 0))
        {
            return Err("Bridge migration transaction is incomplete".into());
        }
        if migration_transaction.is_some() != recovery.is_some() {
            return Err("Bridge migration recovery adapter is incomplete".into());
        }

        let event_transaction_id = migration_transaction.clone();
        let event_daemon_sha256 = daemon.sha256.clone();
        let boot = BootJournal::new(root.join("boot-journal.json"));
        let desired_committed = recovery.as_ref().unwrap_or(&supervisor);
        let desired_pending = recovery.as_ref().map(|_| supervisor.clone());
        match boot.load() {
            Ok(existing)
                if existing.committed.sha256 == desired_committed.sha256
                    && existing.pending.as_ref().map(|v| v.sha256.as_str())
                        == desired_pending.as_ref().map(|v| v.sha256.as_str()) => {}
            Ok(_) => return Err("Boot journal already commits a different Supervisor".into()),
            Err(ContinuityError::Io(error)) if error.kind() == std::io::ErrorKind::NotFound => {
                boot.store(&BootPayload {
                    schema: JOURNAL_SCHEMA,
                    revision: 1,
                    phase: if desired_pending.is_some() {
                        BootPhase::Pending
                    } else {
                        BootPhase::Stable
                    },
                    committed: desired_committed.clone(),
                    previous: None,
                    pending: desired_pending,
                    quarantined_sha256: BTreeSet::new(),
                })?;
            }
            Err(error) => return Err(error.into()),
        }

        let activation = ActivationJournal::new(root.join("activation-journal.json"));
        match activation.load() {
            Ok(existing) if existing.committed.sha256 == daemon.sha256 => {}
            Ok(_) => return Err("Activation journal already commits a different daemon".into()),
            Err(ContinuityError::Io(error)) if error.kind() == std::io::ErrorKind::NotFound => {
                let transaction = migration_transaction.map(|id| ActivationTransaction {
                    id,
                    nonce: migration_nonce.expect("validated migration nonce"),
                    kind: TransactionKind::CrashRecovery,
                    phase: ActivationPhase::Recovering,
                    source_sha256: daemon.sha256.clone(),
                    target_sha256: daemon.sha256.clone(),
                    run_set_digest: None,
                    hub_receipt_ids: BTreeMap::new(),
                    attempt: 1,
                    source_hub_epoch: migration_source_epoch,
                    observed_hub_epoch: migration_source_epoch,
                });
                activation.store(&JournalPayload {
                    schema: JOURNAL_SCHEMA,
                    revision: 1,
                    generation_pins: BTreeSet::from([daemon.generation.clone()]),
                    committed: daemon,
                    previous: None,
                    candidate: None,
                    transaction,
                    quarantined_sha256: BTreeSet::new(),
                    last_hub_epoch: migration_source_epoch,
                })?;
            }
            Err(error) => return Err(error.into()),
        }
        ContinuityEventLog::new(root.join("continuity-events.json")).append(
            "bootstrap",
            "continuity_initialized",
            event_transaction_id.as_deref(),
            Some(&event_daemon_sha256),
            Some(if event_transaction_id.is_some() {
                "recovering"
            } else {
                "stable"
            }),
            None,
        )?;
        Ok(())
    }

    fn optional_value(flag: &str) -> Option<String> {
        let mut args = std::env::args().skip(1);
        while let Some(value) = args.next() {
            if value == flag {
                return args.next();
            }
        }
        None
    }

    fn required_path(flag: &str) -> DynResult<PathBuf> {
        Ok(required_value(flag)?.into())
    }
}
