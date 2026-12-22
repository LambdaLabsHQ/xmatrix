use super::super::tests::{Fixture, report};
use super::*;

fn receipt(body: &Value) -> Value {
    json!({
        "requestId": body["requestId"], "runId": body["scope"]["runId"],
        "executionId": body["report"]["executionId"], "revision": body["report"]["revision"], "status": "recorded"
    })
}

fn cursor() -> Arc<Mutex<Option<String>>> {
    Arc::new(Mutex::new(None))
}

fn entries(root: &Path) -> Vec<String> {
    let mut names: Vec<_> = fs::read_dir(root)
        .unwrap()
        .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

#[tokio::test]
async fn outbox_delivery_receipts_revisions_rotation_overfull_and_lock_reclamation() {
    // 1. Offline & mismatched receipt fields retain exact record; valid receipt clears it.
    let f = Fixture::new();
    let o = f.outbox();
    let r = report();
    o.save(&r).unwrap();
    let p = o.path(&r.execution_id).unwrap();
    let orig = fs::read(&p).unwrap();
    let pos = cursor();
    assert_eq!(
        drain_with(
            o.root.clone(),
            o.scope.hub_origin.clone(),
            pos.clone(),
            |_| async { Err("offline".into()) }
        )
        .await
        .unwrap(),
        0
    );
    for field in ["requestId", "runId", "executionId", "revision", "status"] {
        assert_eq!(
            drain_with(
                o.root.clone(),
                o.scope.hub_origin.clone(),
                pos.clone(),
                |b| async move {
                    let mut reply = receipt(&b);
                    reply[field] = json!("wrong");
                    Ok(reply)
                }
            )
            .await
            .unwrap(),
            0
        );
        assert_eq!(fs::read(&p).unwrap(), orig);
    }
    assert_eq!(
        drain_with(
            o.root.clone(),
            o.scope.hub_origin.clone(),
            pos,
            |b| async move {
                assert!(b["scope"].get("executionKey").is_none());
                Ok(receipt(&b))
            }
        )
        .await
        .unwrap(),
        1
    );
    assert!(!p.exists());

    // 2. Older ack cannot delete a newer persisted revision.
    let f2 = Fixture::new();
    let o2 = f2.outbox();
    let r1 = report();
    o2.save(&r1).unwrap();
    let mut r2 = r1.clone();
    r2.revision += 1;
    r2.state = "completed".into();
    r2.finished_at_millis = Some(200);
    r2.updated_at_millis = 200;
    assert_eq!(
        drain_with(
            o2.root.clone(),
            o2.scope.hub_origin.clone(),
            cursor(),
            |b| {
                o2.save(&r2).unwrap();
                std::future::ready(Ok(receipt(&b)))
            }
        )
        .await
        .unwrap(),
        0
    );
    assert_eq!(
        read(&o2.path(&r1.execution_id).unwrap()).unwrap().report,
        r2
    );

    // 3. Bounded batches rotate past failures & stay hub-scoped.
    let f3 = Fixture::new();
    let o3 = f3.outbox();
    for _ in 0..20 {
        o3.save(&report()).unwrap();
    }
    let mut foreign = o3.clone();
    foreign.scope.hub_origin = "https://other.test".into();
    let fr = report();
    foreign.save(&fr).unwrap();
    let pos = cursor();
    let initial = batch(&o3.root, &o3.scope.hub_origin, None).unwrap();
    assert_eq!(initial.len(), 8);
    let denied: std::collections::HashSet<_> = initial
        .into_iter()
        .map(|(_, rec)| rec.report.execution_id)
        .collect();
    let mut count = 0;
    for _ in 0..4 {
        count += drain_with(
            o3.root.clone(),
            o3.scope.hub_origin.clone(),
            pos.clone(),
            |b| {
                assert_eq!(b["scope"]["hubOrigin"], "https://hub.test");
                let id = b["report"]["executionId"].as_str().unwrap().to_string();
                std::future::ready(if denied.contains(&id) {
                    Err("refused".into())
                } else {
                    Ok(receipt(&b))
                })
            },
        )
        .await
        .unwrap();
    }
    assert_eq!(count, 12);
    assert!(foreign.path(&fr.execution_id).unwrap().exists());
    assert_eq!(
        fs::read_dir(&o3.root)
            .unwrap()
            .filter_map(Result::ok)
            .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
            .count(),
        9
    );
    assert!(
        batch(&o3.root, &o3.scope.hub_origin, None)
            .unwrap()
            .iter()
            .all(|(p, _)| p.extension().is_some_and(|x| x == "json"))
    );

    // 4. Delivered report removes its lock; over-full & leftover-lock outboxes still drain and recover.
    let f4 = Fixture::new();
    let o4 = f4.outbox();
    let r4 = report();
    o4.save(&r4).unwrap();
    assert!(o4.record_lock(&r4.execution_id).unwrap().exists());
    assert_eq!(
        drain_with(
            o4.root.clone(),
            o4.scope.hub_origin.clone(),
            cursor(),
            |b| async move { Ok(receipt(&b)) }
        )
        .await
        .unwrap(),
        1
    );
    batch(&o4.root, &o4.scope.hub_origin, None).unwrap();
    assert!(entries(&o4.root).is_empty());

    let f5 = Fixture::new();
    let o5 = f5.outbox();
    let r5 = report();
    o5.save(&r5).unwrap();
    for n in 0..(MAX_ENTRIES + 4) {
        fs::write(o5.root.join(format!("filler-{n}.txt")), b"x").unwrap();
    }
    assert!(
        batch(&o5.root, &o5.scope.hub_origin, None)
            .unwrap()
            .iter()
            .any(|(_, rec)| rec.report.execution_id == r5.execution_id)
    );

    let f6 = Fixture::new();
    let o6 = f6.outbox();
    fs::create_dir_all(&o6.root).unwrap();
    for n in 0..MAX_ENTRIES - 1 {
        fs::write(o6.root.join(format!("{n:064}.lock")), b"").unwrap();
    }
    let pend = report();
    assert!(o6.save(&pend).unwrap_err().contains("full"));
    let holder =
        crate::runtime_private_journal::lock(&o6.root.join(format!("{:064}.lock", 0))).unwrap();
    batch(&o6.root, &o6.scope.hub_origin, None).unwrap();
    assert_eq!(entries(&o6.root), [format!("{:064}.lock", 0)]);
    drop(holder);
    o6.save(&pend).unwrap();
    batch(&o6.root, &o6.scope.hub_origin, None).unwrap();
    assert!(
        o6.path(&pend.execution_id).unwrap().exists()
            && o6.record_lock(&pend.execution_id).unwrap().exists()
    );
}

#[tokio::test]
async fn terminal_http_rejection_drops_poison_pill_without_blocking_siblings() {
    let fixture = Fixture::new();
    let outbox = fixture.outbox();
    let poison = report();
    let healthy = report();
    outbox.save(&poison).unwrap();
    outbox.save(&healthy).unwrap();
    let poison_id = poison.execution_id.clone();
    let position = cursor();
    let backoff: RecordBackoffMap = Arc::new(Mutex::new(std::collections::HashMap::new()));
    let delivered = drain_with_policy(
        outbox.root.clone(),
        outbox.scope.hub_origin.clone(),
        position,
        Some(backoff),
        move |body| {
            let poison_id = poison_id.clone();
            async move {
                if body["report"]["executionId"].as_str() == Some(poison_id.as_str()) {
                    Err(DrainSendError::Terminal {
                        status: 404,
                        message: "not found".into(),
                    })
                } else {
                    Ok(receipt(&body))
                }
            }
        },
    )
    .await
    .unwrap();
    assert_eq!(delivered, 1);
    assert!(!outbox.path(&poison.execution_id).unwrap().exists());
    assert!(!outbox.path(&healthy.execution_id).unwrap().exists());
}
