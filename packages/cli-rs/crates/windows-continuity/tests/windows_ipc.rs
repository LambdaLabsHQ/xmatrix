#![cfg(windows)]

use std::collections::BTreeSet;
use std::fs;
use std::io::Write as _;
use std::path::{Path, PathBuf};

use xmatrix_windows_continuity::{
    ActivationJournal, ArtifactIdentity, BootJournal, BootPayload, BootPhase,
    EmbeddedReleaseEnvelope, JOURNAL_SCHEMA, JournalPayload, ReleaseEnvelopePayload,
    encode_release_envelope_trailer, release_sequence_from_version, sha256_file,
};

struct TempDir(PathBuf);
impl TempDir {
    fn new(label: &str) -> Self {
        let p =
            std::env::temp_dir().join(format!("xmatrix-{label}-{}", uuid::Uuid::new_v4().simple()));
        fs::create_dir_all(&p).unwrap();
        Self(p)
    }
    fn copy(&self, src: &str, rel: &str) -> PathBuf {
        copy_artifact(src, &self.0.join(rel))
    }
}
impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn bootstrap(flag: Option<&str>, pairs: &[(&str, &str)]) {
    let mut cmd = std::process::Command::new(env!("CARGO_BIN_EXE_xmatrix-bootstrap"));
    if let Some(f) = flag {
        cmd.arg(f);
    }
    for (k, v) in pairs {
        cmd.arg(k).arg(v);
    }
    let status = cmd
        .env("XMATRIX_TEST_ALLOW_UNSIGNED_CONTINUITY", "1")
        .status()
        .expect("run xmatrix-bootstrap");
    assert!(status.success(), "xmatrix-bootstrap failed: {status}");
}

#[test]
fn bootstrap_supervisor_daemon_use_inherited_private_pipes() {
    let root = TempDir::new("inherited-pipe-e2e");
    let sup = root.copy(
        env!("CARGO_BIN_EXE_xmatrix-supervisor"),
        "supervisors/stable/xmatrix-supervisor.exe",
    );
    // Generation directory name must match `ArtifactIdentity::generation` so GC spares it.
    let daemon = root.copy(
        env!("CARGO_BIN_EXE_xmatrix-control-probe"),
        "generations/daemon-stable/xmatrix.exe",
    );
    let daemon_art = artifact("daemon-stable", &daemon);
    BootJournal::new(root.0.join("boot-journal.json"))
        .store(&BootPayload {
            schema: JOURNAL_SCHEMA,
            revision: 1,
            phase: BootPhase::Stable,
            committed: artifact("supervisor-stable", &sup),
            previous: None,
            pending: None,
            quarantined_sha256: BTreeSet::new(),
        })
        .unwrap();
    ActivationJournal::new(root.0.join("activation-journal.json"))
        .store(&JournalPayload {
            schema: JOURNAL_SCHEMA,
            revision: 1,
            generation_pins: BTreeSet::from([daemon_art.generation.clone()]),
            committed: daemon_art,
            previous: None,
            candidate: None,
            transaction: None,
            quarantined_sha256: BTreeSet::new(),
            last_hub_epoch: None,
        })
        .unwrap();

    let root_s = root.0.to_string_lossy();
    bootstrap(
        None,
        &[
            ("--root", &root_s),
            ("--hub-url", "https://xmatrix.invalid"),
        ],
    );
}

#[test]
fn bootstrap_initializes_exact_generation_journals() {
    let root = TempDir::new("continuity-init");
    let sup = root.copy(
        env!("CARGO_BIN_EXE_xmatrix-supervisor"),
        "supervisors/s1/xmatrix-supervisor.exe",
    );
    let daemon = root.copy(
        env!("CARGO_BIN_EXE_xmatrix-control-probe"),
        "generations/d1/xmatrix.exe",
    );
    let rec = root.copy(
        env!("CARGO_BIN_EXE_xmatrix-recovery-adapter"),
        "supervisors/recovery/xmatrix-recovery-adapter.exe",
    );
    let (sup_env, d_env, rec_env) = (
        write_release_envelope(&sup, "0.16.129"),
        write_release_envelope(&daemon, "0.16.129"),
        write_release_envelope(&rec, "0.16.129"),
    );
    let seq = release_sequence_from_version("0.16.129")
        .unwrap()
        .to_string();
    let s = |p: &Path| p.to_string_lossy().into_owned();
    let root_s = s(&root.0);
    bootstrap(
        Some("--initialize"),
        &[
            ("--root", &root_s),
            ("--supervisor", &s(&sup)),
            ("--daemon", &s(&daemon)),
            ("--supervisor-envelope", &s(&sup_env)),
            ("--daemon-envelope", &s(&d_env)),
            ("--recovery-supervisor", &s(&rec)),
            ("--recovery-envelope", &s(&rec_env)),
            ("--version", "0.16.129"),
            ("--target", "x86_64-pc-windows-msvc"),
            ("--release-sequence", &seq),
            ("--migration-transaction", "migration-tx-1"),
            ("--migration-nonce", "n1234567890123456789012345678901"),
            ("--migration-source-epoch", "7"),
        ],
    );
    let boot_j = BootJournal::new(root.0.join("boot-journal.json"));
    let boot = boot_j.load().unwrap();
    let act = ActivationJournal::new(root.0.join("activation-journal.json"))
        .load()
        .unwrap();
    assert_eq!(boot.phase, BootPhase::Pending);
    assert_eq!(act.last_hub_epoch, Some(7));
    assert_eq!(
        act.transaction.as_ref().map(|v| v.id.as_str()),
        Some("migration-tx-1")
    );
    for (actual, expected) in [
        (&boot.committed.executable_path, &rec),
        (&boot.pending.as_ref().unwrap().executable_path, &sup),
        (&act.committed.executable_path, &daemon),
    ] {
        assert_eq!(actual, &fs::canonicalize(expected).unwrap());
    }

    let pending = root.copy(
        env!("CARGO_BIN_EXE_xmatrix-supervisor"),
        "supervisors/s2/xmatrix-supervisor.exe",
    );
    fs::OpenOptions::new()
        .append(true)
        .open(&pending)
        .unwrap()
        .write_all(b"pending-test")
        .unwrap();
    let pend_env = write_release_envelope(&pending, "0.16.130");
    let pend_seq = release_sequence_from_version("0.16.130")
        .unwrap()
        .to_string();
    bootstrap(
        Some("--stage-supervisor"),
        &[
            ("--root", &root_s),
            ("--supervisor", &s(&pending)),
            ("--release-envelope", &s(&pend_env)),
            ("--version", "0.16.130"),
            ("--target", "x86_64-pc-windows-msvc"),
            ("--release-sequence", &pend_seq),
        ],
    );
    assert_eq!(boot_j.load().unwrap().phase, BootPhase::Pending);
}

fn copy_artifact(source: &str, destination: &Path) -> PathBuf {
    fs::create_dir_all(destination.parent().unwrap()).unwrap();
    fs::copy(source, destination).unwrap();
    destination.to_path_buf()
}

fn artifact(generation: &str, path: &Path) -> ArtifactIdentity {
    let version = "0.16.1";
    let env_path = write_release_envelope(path, version);
    ArtifactIdentity {
        generation: generation.into(),
        sha256: sha256_file(path).unwrap(),
        executable_path: path.to_path_buf(),
        release_envelope_sha256: sha256_file(&env_path).unwrap(),
        release_envelope_path: env_path,
        publisher_sha256: "0".repeat(64),
        version: version.into(),
        target: "x86_64-pc-windows-msvc".into(),
        release_sequence: release_sequence_from_version(version).unwrap(),
        protocol_min: 1,
        protocol_max: 1,
    }
}

fn write_release_envelope(artifact: &Path, version: &str) -> PathBuf {
    let path = artifact.with_file_name("release-envelope.exe");
    copy_artifact(env!("CARGO_BIN_EXE_xmatrix-release-envelope"), &path);
    let seq = release_sequence_from_version(version).unwrap();
    let payload = ReleaseEnvelopePayload {
        workflow: "cli-release.yml".into(),
        run_id: 1,
        run_attempt: 1,
        git_sha: "a".repeat(40),
        provenance: "windows-native-test".into(),
        release_sequence: seq,
        target: "x86_64-pc-windows-msvc".into(),
        size: std::fs::metadata(artifact).unwrap().len(),
        sha256: sha256_file(artifact).unwrap(),
        publisher: "0".repeat(64),
        protocol_min: 1,
        protocol_max: 1,
        rollback_floor: seq,
        expires_at_unix: u64::MAX,
    };
    let trailer =
        encode_release_envelope_trailer(&EmbeddedReleaseEnvelope { schema: 1, payload }).unwrap();
    std::fs::OpenOptions::new()
        .append(true)
        .open(&path)
        .unwrap()
        .write_all(&trailer)
        .unwrap();
    path
}
