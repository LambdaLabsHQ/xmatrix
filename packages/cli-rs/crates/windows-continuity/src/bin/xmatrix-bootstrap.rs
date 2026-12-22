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
    use std::collections::BTreeSet;
    use std::os::windows::process::CommandExt as _;
    use std::path::{Path, PathBuf};
    use std::process::{Child, Command, Stdio};

    use xmatrix_windows_continuity::{
        ActivationJournal, ActivationPhase, ActivationTransaction, ArtifactIdentity, BootJournal,
        BootPayload, BootPhase, ContinuityError, ContinuityEventLog, ControlMessage,
        InheritedControlPipe, JOURNAL_SCHEMA, JournalPayload, SUPERVISOR_PROTOCOL_MAJOR,
        TransactionKind, canonicalize_under_root, current_unix_time, insert_bounded_quarantine,
        optional_process_argument as optional_value, required_process_argument as required_value,
        sha256_file, verify_authenticode_publisher, verify_signed_artifact,
    };

    type DynResult<T = ()> = Result<T, Box<dyn std::error::Error>>;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    fn required_path(flag: &str) -> DynResult<PathBuf> {
        Ok(required_value(flag)?.into())
    }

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
            let err = "selected Supervisor escaped its managed root";
            let executable =
                canonicalize_under_root(&canonical_root, &selected.executable_path, err)?;
            canonicalize_under_root(&canonical_root, &selected.release_envelope_path, err)?;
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
            let hello_ok = matches!(
                control.receive(),
                Ok(ControlMessage::Hello { protocol_major, nonce: rx })
                    if protocol_major == SUPERVISOR_PROTOCOL_MAJOR && rx == nonce
            );
            if !hello_ok {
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
                let Some(reason) = complete_pending_boot(&mut control, &nonce)? else {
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
                    return wait_supervisor(child);
                };
                fail_pending_boot(&mut child, &journal, &events, &mut payload, reason)?;
                continue;
            }
            return wait_supervisor(child);
        }
    }

    fn complete_pending_boot(
        control: &mut InheritedControlPipe,
        nonce: &str,
    ) -> DynResult<Option<&'static str>> {
        if !matches!(
            control.receive(),
            Ok(ControlMessage::BootPreflightReady { nonce: rx }) if rx == nonce
        ) {
            return Ok(Some("preflight_failed"));
        }
        control.send(&ControlMessage::BootCommitGranted {
            nonce: nonce.to_string(),
        })?;
        if !matches!(
            control.receive(),
            Ok(ControlMessage::BootStable { nonce: rx }) if rx == nonce
        ) {
            return Ok(Some("boot_stable_missing"));
        }
        Ok(None)
    }

    fn wait_supervisor(mut child: Child) -> DynResult {
        let status = child.wait()?;
        if status.success() {
            Ok(())
        } else {
            Err(format!("Supervisor exited with {status}").into())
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
        let err = "pending Supervisor escapes the managed root";
        let supervisor = canonicalize_under_root(&root, &required_path("--supervisor")?, err)?;
        let release_envelope =
            canonicalize_under_root(&root, &required_path("--release-envelope")?, err)?;
        let artifact = build_artifact_identity(
            generation_from_parent(&supervisor, "pending Supervisor generation is invalid")?,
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
        let sha = artifact.sha256.clone();
        payload.pending = Some(artifact);
        payload.phase = BootPhase::Pending;
        payload.revision = payload.revision.saturating_add(1);
        journal.store(&payload)?;
        ContinuityEventLog::new(root.join("continuity-events.json")).append(
            "bootstrap",
            "supervisor_staged",
            None,
            Some(&sha),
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
        let quarantined = payload
            .pending
            .take()
            .ok_or("pending boot lost its Supervisor artifact")?
            .sha256;
        insert_bounded_quarantine(&mut payload.quarantined_sha256, quarantined.clone());
        payload.phase = BootPhase::Stable;
        payload.revision = payload.revision.saturating_add(1);
        journal.store(payload)?;
        events.append(
            "bootstrap",
            "supervisor_quarantined",
            None,
            Some(&quarantined),
            Some("quarantined"),
            Some(detail_code),
        )?;
        Ok(())
    }

    fn init_journal_if_absent<T>(
        loaded: Result<T, ContinuityError>,
        matches: impl FnOnce(&T) -> bool,
        conflict_err: &'static str,
        store: impl FnOnce() -> Result<(), ContinuityError>,
    ) -> DynResult {
        match loaded {
            Ok(existing) if matches(&existing) => Ok(()),
            Ok(_) => Err(conflict_err.into()),
            Err(ContinuityError::Io(e)) if e.kind() == std::io::ErrorKind::NotFound => Ok(store()?),
            Err(error) => Err(error.into()),
        }
    }

    fn initialize(root: &Path) -> DynResult {
        std::fs::create_dir_all(root)?;
        let root = std::fs::canonicalize(root)?;
        let in_root = |path: PathBuf| {
            canonicalize_under_root(
                &root,
                &path,
                "initial continuity artifacts escape the managed root",
            )
        };
        let (version, target) = (required_value("--version")?, required_value("--target")?);
        let release_sequence = required_value("--release-sequence")?.parse::<u64>()?;
        if release_sequence == 0 {
            return Err("release sequence must be positive".into());
        }
        let make_identity = |path: PathBuf, envelope: PathBuf| -> DynResult<ArtifactIdentity> {
            let path = in_root(path)?;
            let envelope = in_root(envelope)?;
            build_artifact_identity(
                generation_from_parent(&path, "artifact generation is invalid")?,
                path,
                envelope,
                version.clone(),
                target.clone(),
                release_sequence,
            )
        };
        let supervisor = make_identity(
            required_path("--supervisor")?,
            required_path("--supervisor-envelope")?,
        )?;
        let daemon = make_identity(
            required_path("--daemon")?,
            required_path("--daemon-envelope")?,
        )?;
        let recovery = optional_value("--recovery-supervisor")
            .zip(optional_value("--recovery-envelope"))
            .map(|(p, e)| make_identity(p.into(), e.into()))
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

        let migration_tx = optional_value("--migration-transaction");
        let migration_nonce = optional_value("--migration-nonce");
        let migration_epoch = optional_value("--migration-source-epoch")
            .map(|v| v.parse::<u64>())
            .transpose()?;
        if (migration_tx.is_some() || migration_nonce.is_some() || migration_epoch.is_some())
            && !(migration_tx.is_some()
                && migration_nonce.as_ref().is_some_and(|v| v.len() >= 32)
                && migration_epoch.is_some_and(|v| v > 0))
        {
            return Err("Bridge migration transaction is incomplete".into());
        }
        if migration_tx.is_some() != recovery.is_some() {
            return Err("Bridge migration recovery adapter is incomplete".into());
        }

        let boot = BootJournal::new(root.join("boot-journal.json"));
        let desired_committed = recovery.as_ref().unwrap_or(&supervisor);
        let desired_pending = recovery.as_ref().map(|_| supervisor.clone());
        let desired_pending_sha = desired_pending.as_ref().map(|v| v.sha256.clone());
        init_journal_if_absent(
            boot.load(),
            |existing| {
                existing.committed.sha256 == desired_committed.sha256
                    && existing.pending.as_ref().map(|v| v.sha256.as_str())
                        == desired_pending_sha.as_deref()
            },
            "Boot journal already commits a different Supervisor",
            || {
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
                })
            },
        )?;

        let event_tx = migration_tx.clone();
        let event_daemon_sha = daemon.sha256.clone();
        let activation = ActivationJournal::new(root.join("activation-journal.json"));
        init_journal_if_absent(
            activation.load(),
            |existing| existing.committed.sha256 == event_daemon_sha,
            "Activation journal already commits a different daemon",
            || {
                let transaction = migration_tx.map(|id| {
                    ActivationTransaction::new(
                        id,
                        migration_nonce.expect("validated migration nonce"),
                        TransactionKind::CrashRecovery,
                        ActivationPhase::Recovering,
                        daemon.sha256.clone(),
                        daemon.sha256.clone(),
                        migration_epoch,
                    )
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
                    last_hub_epoch: migration_epoch,
                })
            },
        )?;
        ContinuityEventLog::new(root.join("continuity-events.json")).append(
            "bootstrap",
            "continuity_initialized",
            event_tx.as_deref(),
            Some(&event_daemon_sha),
            Some(if event_tx.is_some() {
                "recovering"
            } else {
                "stable"
            }),
            None,
        )?;
        Ok(())
    }
}
