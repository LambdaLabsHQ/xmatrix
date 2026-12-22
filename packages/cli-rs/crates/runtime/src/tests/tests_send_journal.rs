use super::*;
use xmatrix_test_support::TempDir;

struct Fixture(TempDir);

impl Fixture {
    fn new() -> Self {
        Self(TempDir::new("send-journal"))
    }
    fn path(&self) -> &std::path::Path {
        self.0.path()
    }
    fn prepare(&self, body: &str) -> Result<SendLease, String> {
        SendLease::prepare(self.path(), scope(), serde_json::json!({"body": body}), 123)
    }
    fn record_path(&self) -> PathBuf {
        fs::read_dir(self.path())
            .unwrap()
            .map(|e| e.unwrap().path())
            .find(|p| p.extension().is_some_and(|e| e == "json"))
            .unwrap()
    }
}

fn scope() -> SendScope {
    SendScope {
        hub_origin: "https://hub.test".into(),
        channel_id: "channel".into(),
        message_id: "message".into(),
        agent_id: "agent".into(),
        instance_id: "instance".into(),
        run_id: "run".into(),
        execution_fingerprint: fingerprint(b"SECRET"),
    }
}

#[test]
fn journal_lease_lifecycle_recovery_immutability_and_limits() {
    // 1. Reopen after lost response, concurrent exclusion, redaction on confirm, and age bounds.
    let f = Fixture::new();
    let first = f.prepare("private reply").unwrap();
    assert!(!first.record.committed && f.prepare("private reply").is_err());
    drop(first);
    let reopened = f.prepare("private reply").unwrap();
    assert_eq!(
        (reopened.record.created_at, reopened.record.committed),
        (123, false)
    );
    assert_eq!(
        reopened.record.payload.as_ref().unwrap()["body"],
        "private reply"
    );
    assert!(
        !fs::read_to_string(f.record_path())
            .unwrap()
            .contains("SECRET")
    );
    drop(reopened);

    let mut wrong = scope();
    wrong.instance_id = "other".into();
    assert!(SendLease::open(f.path(), &wrong).is_err());
    let lease = SendLease::open(f.path(), &scope()).unwrap();
    assert_eq!(lease.retry_payload(123).unwrap()["body"], "private reply");
    assert!(lease.retry_payload(122).is_err() && lease.retry_payload(123 + 86401).is_err());
    assert!(SendLease::open(f.path(), &scope()).is_err());
    lease.confirm().unwrap();
    let committed = f.prepare("private reply").unwrap();
    assert!(committed.record.committed && committed.record.payload.is_none());
    assert!(committed.retry_payload(123).is_err() && committed.submission_fingerprint().is_some());
    assert!(
        !fs::read_to_string(f.record_path())
            .unwrap()
            .contains("private reply")
    );
    drop(committed);

    // 2. Different messages do not contend; identity, content, attachments, and schema fail closed.
    let mut s2 = scope();
    s2.message_id = "second".into();
    let a = f.prepare("private reply").unwrap();
    let b = SendLease::prepare(f.path(), s2, serde_json::json!({"body": "two"}), 2).unwrap();
    b.confirm().unwrap();
    drop(a);

    let f2 = Fixture::new();
    drop(f2.prepare("first").unwrap());
    let orig_bytes = fs::read(f2.record_path()).unwrap();
    assert!(f2.prepare("different").is_err());
    for field in ["agent", "instance", "run", "execution"] {
        let mut changed = scope();
        match field {
            "agent" => changed.agent_id = "other".into(),
            "instance" => changed.instance_id = "other".into(),
            "run" => changed.run_id = "other".into(),
            _ => changed.execution_fingerprint = "other".into(),
        }
        assert!(
            SendLease::prepare(f2.path(), changed, serde_json::json!({"body":"first"}), 456)
                .is_err()
        );
    }
    assert_eq!(fs::read(f2.record_path()).unwrap(), orig_bytes);

    let att_f = Fixture::new();
    let att_p = |h: &str| serde_json::json!({"body": "same", "attachments": [{"contentHash": h}]});
    drop(SendLease::prepare(att_f.path(), scope(), att_p("a"), 1).unwrap());
    assert!(SendLease::prepare(att_f.path(), scope(), att_p("b"), 2).is_err());

    let orig_str = fs::read_to_string(f2.record_path()).unwrap();
    for bad in [
        "broken".into(),
        orig_str.replace("\"schemaVersion\":1", "\"schemaVersion\":2"),
    ] {
        fs::write(f2.record_path(), &bad).unwrap();
        assert!(f2.prepare("first").is_err());
        assert_eq!(fs::read_to_string(f2.record_path()).unwrap(), bad);
    }

    // 3. Payload/storage limits preserve existing records.
    let lim = Fixture::new();
    drop(lim.prepare("reply").unwrap());
    assert!(lim.prepare(&"x".repeat(MAX_RECORD_BYTES as usize)).is_err());
    let orig = fs::read(lim.record_path()).unwrap();
    File::create(lim.path().join("interrupted.tmp"))
        .unwrap()
        .set_len(MAX_TOTAL_BYTES)
        .unwrap();
    let mut next = scope();
    next.message_id = "next".into();
    assert!(SendLease::prepare(lim.path(), next, serde_json::json!({"body":"reply"}), 2).is_err());
    assert_eq!(fs::read(lim.record_path()).unwrap(), orig);
    drop(lim.prepare("reply").unwrap());
}

#[cfg(unix)]
#[test]
fn unix_permissions_symlink_refusal_and_inherited_fd_unlock() {
    use std::os::unix::fs::{PermissionsExt as _, symlink};
    let f = Fixture::new();
    let first = f.prepare("private reply").unwrap();
    let inherited = first._operation_lock.0.try_clone().unwrap();
    drop(first);
    let next = f.prepare("private reply");
    drop(inherited);
    assert!(next.is_ok());
    drop(next);

    let path = f.record_path();
    assert_eq!(
        fs::metadata(f.path()).unwrap().permissions().mode() & 0o777,
        0o700
    );
    assert_eq!(
        fs::metadata(&path).unwrap().permissions().mode() & 0o777,
        0o600
    );
    let target = f.path().join("target.txt");
    fs::write(&target, "keep").unwrap();
    fs::remove_file(&path).unwrap();
    symlink(&target, &path).unwrap();
    assert!(f.prepare("private reply").is_err());
    assert_eq!(fs::read_to_string(&target).unwrap(), "keep");
}

#[test]
fn reclamation_recovery_inventory_and_full_journal_compaction() {
    // 1. Reclamation preserves pending and busy confirmed records, then reclaims idle confirmed.
    let f = Fixture::new();
    drop(f.prepare("pending").unwrap());
    let pending_path = f.record_path();
    let mut next = scope();
    next.message_id = "confirmed".into();
    let payload = serde_json::json!({"body": "committed reply"});
    SendLease::prepare(f.path(), next.clone(), payload.clone(), 2)
        .unwrap()
        .confirm()
        .unwrap();
    let committed_path = f.path().join(format!("{}.json", scope_key(&next).unwrap()));
    let active = SendLease::prepare(f.path(), next, payload, 3).unwrap();
    let (mut count, mut total) = (5, 1);
    reclaim_confirmed(f.path(), &mut count, &mut total, MAX_TOTAL_BYTES).unwrap();
    assert!(pending_path.exists() && committed_path.exists());
    drop(active);
    reclaim_confirmed(f.path(), &mut count, &mut total, MAX_TOTAL_BYTES).unwrap();
    assert!(pending_path.exists() && !committed_path.exists() && count == 3);
    assert_eq!(
        f.prepare("pending").unwrap().record.payload.unwrap()["body"],
        "pending"
    );

    // 2. Execution recovery inventory survives compaction & rejects mismatched reference.
    let inv = Fixture::new();
    let exec = "11111111-1111-4111-8111-111111111111";
    let p = serde_json::json!({"body":"PRIVATE_BODY", "finalReplyExecutionId":exec});
    drop(SendLease::prepare(inv.path(), scope(), p.clone(), 123).unwrap());
    let mut peer = scope();
    peer.run_id = "other-run".into();
    peer.message_id = "other-message".into();
    drop(SendLease::prepare(inv.path(), peer, p.clone(), 124).unwrap());
    assert_eq!(
        execution_sends(inv.path(), &scope(), exec).unwrap(),
        [("message".into(), 123)]
    );
    SendLease::open(inv.path(), &scope())
        .unwrap()
        .confirm()
        .unwrap();
    assert_eq!(
        execution_sends(inv.path(), &scope(), exec).unwrap(),
        [("message".into(), 123)]
    );
    assert!(
        !fs::read_to_string(
            inv.path()
                .join(format!("{}.json", scope_key(&scope()).unwrap()))
        )
        .unwrap()
        .contains("PRIVATE_BODY")
    );
    assert!(
        execution_sends(inv.path(), &scope(), "22222222-2222-4222-8222-222222222222")
            .unwrap()
            .is_empty()
    );
    let mut s2 = scope();
    s2.message_id = "message-2".into();
    drop(SendLease::prepare(inv.path(), s2, p, 125).unwrap());
    assert_eq!(
        execution_sends(inv.path(), &scope(), exec).unwrap().len(),
        2
    );

    let bad = Fixture::new();
    drop(
        SendLease::prepare(
            bad.path(),
            scope(),
            serde_json::json!({"body":"r","finalReplyExecutionId":exec}),
            123,
        )
        .unwrap(),
    );
    let bp = bad.record_path();
    let mut rec: Value = serde_json::from_slice(&fs::read(&bp).unwrap()).unwrap();
    rec["finalReplyExecutionId"] = serde_json::json!("22222222-2222-4222-8222-222222222222");
    fs::write(&bp, serde_json::to_vec(&rec).unwrap()).unwrap();
    assert!(execution_sends(bad.path(), &scope(), "22222222-2222-4222-8222-222222222222").is_err());

    // 3. Full journal with stray file reclaims down to RECLAIM_TO_ENTRIES.
    let full = Fixture::new();
    let sent_p = serde_json::json!({"body": "sent"});
    let mut s0 = scope();
    s0.message_id = "sent-0".into();
    SendLease::prepare(full.path(), s0, sent_p.clone(), 0)
        .unwrap()
        .confirm()
        .unwrap();
    let mut record: Record =
        serde_json::from_slice(&fs::read(full.record_path()).unwrap()).unwrap();
    for i in 1..(MAX_ENTRIES - 1) / 2 {
        record.scope.message_id = format!("sent-{i}");
        record.created_at = i as u64;
        record.agent_send_fingerprint =
            crate::runtime_send_submission::submission_fingerprint(&record.scope, &sent_p);
        let p = full
            .path()
            .join(format!("{}.json", scope_key(&record.scope).unwrap()));
        fs::write(&p, serde_json::to_vec(&record).unwrap()).unwrap();
        private(&p, false).unwrap();
        let lp = p.with_extension("lock");
        File::create(&lp).unwrap();
        private(&lp, false).unwrap();
    }
    assert!(
        SendLease::open(full.path(), &record.scope)
            .unwrap()
            .record
            .committed
    );
    assert_eq!(fs::read_dir(full.path()).unwrap().count(), MAX_ENTRIES);
    File::create(full.path().join("interrupted.tmp")).unwrap();
    let admitted = full.prepare("next").unwrap();
    assert!(fs::read_dir(full.path()).unwrap().count() <= RECLAIM_TO_ENTRIES + 3);
    admitted.confirm().unwrap();
}
