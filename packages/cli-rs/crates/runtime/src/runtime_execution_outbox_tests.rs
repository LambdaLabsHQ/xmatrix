use super::*;
use xmatrix_test_support::TempDir;

pub(super) struct Fixture(TempDir);
impl Fixture {
    pub(super) fn new() -> Self {
        Self(TempDir::new("execution-outbox"))
    }
    pub(super) fn path(&self) -> &std::path::Path {
        self.0.path()
    }
    pub(super) fn outbox(&self) -> ExecutionOutbox {
        ExecutionOutbox::for_test(self.0.join("outbox"))
    }
}

pub(super) fn report() -> AgentRuntimeExecutionEvidence {
    AgentRuntimeExecutionEvidence {
        execution_id: uuid::Uuid::new_v4().to_string(),
        revision: 1,
        source_count: 1,
        sources: vec![xmatrix_cli_core::protocol::AgentRuntimeMessageSource {
            channel_id: "channel".into(),
            message_id: "message".into(),
            sequence: 1,
            entity_version: 1,
            body_hash: "a".repeat(64),
        }],
        state: "accepted".into(),
        input_disposition: Some("pending".into()),
        started_at_millis: 100,
        updated_at_millis: 100,
        finished_at_millis: None,
    }
}

#[test]
fn outbox_tracker_revisions_limits_validation_concurrency_and_staging() {
    // 1. Rapid executions survive the 8-entry snapshot and foreign marker PID cannot write.
    let f = Fixture::new();
    let outbox = f.outbox();
    let marker = f.path().join("run.status.json");
    crate::write_daemon_run_status_marker_to_path(&marker, "runtime_ready", false, None);
    let mut tracker = crate::AgentRuntimeStateTracker::new("test");
    tracker.marker_path = Some(marker.clone());
    tracker.execution_outbox = Some(outbox.clone());
    let mut ids = Vec::new();
    for n in 0..40 {
        let mut src = report().sources.remove(0);
        src.message_id = format!("message-{n}");
        let mid = src.message_id.clone();
        let mut turn = tracker.begin_message_turn(Some("channel"), Some(&mid), 1, vec![src]);
        ids.push(turn.execution_id.clone());
        turn.finish_as(if n % 2 == 0 { "completed" } else { "failed" });
    }
    assert_eq!(tracker.snapshot().recent_executions.len(), 8);
    drop(tracker);
    for (n, id) in ids.iter().enumerate() {
        let s = read(&f.outbox().path(id).unwrap()).unwrap();
        assert_eq!(
            s.report.state,
            if n % 2 == 0 { "completed" } else { "failed" }
        );
        assert_eq!(s.report.sources[0].message_id, format!("message-{n}"));
    }
    let mut foreign = crate::read_daemon_run_status_marker(Some(&marker)).unwrap();
    foreign.pid += 1;
    fs::write(&marker, serde_json::to_vec(&foreign).unwrap()).unwrap();
    let mut t2 = crate::AgentRuntimeStateTracker::new("test");
    t2.marker_path = Some(marker);
    t2.execution_outbox = Some(outbox.clone());
    let turn = t2.begin_message_turn(Some("channel"), Some("message"), 1, report().sources);
    assert!(!outbox.path(&turn.execution_id).unwrap().exists());

    // 2. Revisions & terminal states cannot be rebound or reopened; malformed/oversized/invalid rejected.
    let f2 = Fixture::new();
    let o2 = f2.outbox();
    let first = report();
    o2.save(&first).unwrap();
    let p = o2.path(&first.execution_id).unwrap();
    let orig = fs::read(&p).unwrap();
    o2.save(&first).unwrap();
    assert_eq!(fs::read(&p).unwrap(), orig);
    let mut conflict = first.clone();
    conflict.state = "running".into();
    assert!(o2.save(&conflict).is_err() && fs::read(&p).unwrap() == orig);
    let mut fin = first.clone();
    fin.revision = 2;
    fin.state = "completed".into();
    fin.updated_at_millis = 200;
    fin.finished_at_millis = Some(200);
    o2.save(&fin).unwrap();
    o2.save(&first).unwrap();
    assert_eq!(read(&p).unwrap().report, fin);
    let mut reopened = fin.clone();
    reopened.revision += 1;
    let mut rebound = fin.clone();
    rebound.sources[0].entity_version = 2;
    assert!(
        o2.save(&reopened).is_err()
            && o2.save(&rebound).is_err()
            && read(&p).unwrap().report == fin
    );

    fs::write(&p, b"unrecognized").unwrap();
    assert!(o2.save(&first).is_err() && fs::read(&p).unwrap() == b"unrecognized");
    std::fs::File::create(&p)
        .unwrap()
        .set_len(MAX_RECORD_BYTES + 1)
        .unwrap();
    assert!(o2.save(&first).is_err() && fs::metadata(&p).unwrap().len() == MAX_RECORD_BYTES + 1);
    let invalids = [
        {
            let mut r = report();
            r.sources[0].channel_id = "other".into();
            r
        },
        {
            let mut r = report();
            r.sources.push(r.sources[0].clone());
            r.source_count = 2;
            r
        },
        {
            let mut r = report();
            r.updated_at_millis = u64::MAX;
            r
        },
        {
            let mut r = report();
            r.sources[0].sequence = u64::MAX;
            r
        },
        {
            let mut r = report();
            r.input_disposition = Some("resumed_existing".into());
            r.state = "running".into();
            r
        },
    ];
    for inv in &invalids {
        assert!(o2.save(inv).is_err());
    }

    // 3. Byte/count limits preserve existing & unknown files; staging after enumeration succeeds.
    let f3 = Fixture::new();
    let o3 = f3.outbox();
    let r3 = report();
    o3.save(&r3).unwrap();
    let orig3 = fs::read(o3.path(&r3.execution_id).unwrap()).unwrap();
    let unk = o3.root.join("retained-unknown");
    std::fs::File::create(&unk)
        .unwrap()
        .set_len(MAX_BYTES)
        .unwrap();
    assert!(o3.save(&report()).unwrap_err().contains("full"));
    assert_eq!(fs::read(o3.path(&r3.execution_id).unwrap()).unwrap(), orig3);
    fs::remove_file(&unk).unwrap();
    for n in 0..MAX_ENTRIES - 2 {
        fs::write(o3.root.join(format!("unknown-{n}")), b"").unwrap();
    }
    assert!(
        o3.save(&report()).unwrap_err().contains("full")
            && fs::read_dir(&o3.root).unwrap().count() == MAX_ENTRIES
    );

    let f4 = Fixture::new();
    let o4 = f4.outbox();
    fs::create_dir_all(&o4.root).unwrap();
    let staged = o4.root.join("staged.tmp");
    fs::write(&staged, b"durable report").unwrap();
    let entries = fs::read_dir(&o4.root).unwrap().collect::<Vec<_>>();
    let installed = o4.root.join("installed.json");
    fs::rename(&staged, &installed).unwrap();
    assert!(
        !super::measure_capacity(entries.into_iter(), &installed)
            .unwrap()
            .would_exceed(100, true)
    );
    fs::create_dir(o4.root.join("unexpected-dir")).unwrap();
    assert!(
        o4.capacity(&installed)
            .err()
            .unwrap()
            .contains("unsupported artifact")
    );

    // 4. Independent writers serialize cleanly; different Runs use disjoint locks.
    let f5 = Fixture::new();
    let o5 = f5.outbox();
    let reps: Vec<_> = (0..8).map(|_| report()).collect();
    let barrier = std::sync::Arc::new(std::sync::Barrier::new(reps.len()));
    let threads: Vec<_> = reps
        .iter()
        .cloned()
        .map(|r| {
            let (o, b) = (o5.clone(), barrier.clone());
            std::thread::spawn(move || {
                b.wait();
                o.save(&r)
            })
        })
        .collect();
    for t in threads {
        t.join().unwrap().unwrap();
    }
    for r in &reps {
        assert_eq!(&read(&o5.path(&r.execution_id).unwrap()).unwrap().report, r);
    }

    let f6 = Fixture::new();
    let root6 = f6.path().join("outbox");
    let runs: Vec<_> = (0..8)
        .map(|n| {
            let mut o = ExecutionOutbox::for_test(root6.clone());
            o.scope.run_id = format!("run-{n}");
            o.scope.instance_id = format!("instance-{n}");
            o
        })
        .collect();
    let r6 = report();
    assert_eq!(
        runs.iter()
            .map(|o| o.record_lock(&r6.execution_id).unwrap())
            .collect::<std::collections::HashSet<_>>()
            .len(),
        runs.len()
    );
    fs::create_dir_all(&root6).unwrap();
    let held: Vec<_> = runs[1..]
        .iter()
        .map(|o| {
            crate::runtime_private_journal::lock(&o.record_lock(&r6.execution_id).unwrap()).unwrap()
        })
        .collect();
    runs[0].save(&r6).unwrap();
    drop(held);
    for o in &runs[1..] {
        o.save(&r6).unwrap();
    }
    for o in &runs {
        assert_eq!(read(&o.path(&r6.execution_id).unwrap()).unwrap().report, r6);
    }
}

#[cfg(unix)]
#[test]
fn symlinks_and_nonregular_files_are_rejected_without_touching_targets() {
    use std::os::unix::{
        ffi::OsStrExt,
        fs::{PermissionsExt, symlink},
    };
    let f = Fixture::new();
    let outbox = f.outbox();
    let first = report();
    outbox.save(&first).unwrap();
    assert_eq!(
        fs::metadata(&outbox.root).unwrap().permissions().mode() & 0o777,
        0o700
    );
    let path = outbox.path(&first.execution_id).unwrap();
    assert_eq!(
        fs::metadata(&path).unwrap().permissions().mode() & 0o777,
        0o600
    );
    let foreign = f.path().join("foreign");
    fs::write(&foreign, b"keep").unwrap();
    fs::remove_file(&path).unwrap();
    symlink(&foreign, &path).unwrap();
    assert!(outbox.save(&first).is_err() && fs::read(&foreign).unwrap() == b"keep");
    fs::remove_file(&path).unwrap();
    let c_path = std::ffi::CString::new(path.as_os_str().as_bytes()).unwrap();
    assert_eq!(unsafe { libc::mkfifo(c_path.as_ptr(), 0o600) }, 0);
    assert!(read(&path).is_err());
}
