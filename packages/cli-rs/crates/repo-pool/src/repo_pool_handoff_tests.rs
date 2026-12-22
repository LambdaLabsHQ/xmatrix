#[tokio::test]
async fn retained_handoff_captures_exact_work_before_and_after_eviction() {
    require_git!();
    let _floors = no_idle_floors();
    let fx = PoolFixture::new("https://github.com/acme/retained-handoff");
    let request = req("he1");
    let lease = fx.lease_req(&request).await;
    commit_unpushed_work(&lease.worktree_path, "feat/unfinished");
    write(&lease.worktree_path.join("draft.txt"), "half done\n");
    let exact = authority_for(&request, &lease.slot_id);
    assert!(
        retained_handoff_source_at(&fx.layout, &exact)
            .await
            .is_err()
    );
    fx.retain_req(&request).await;

    for field in ["session", "instance", "run", "execution", "slot"] {
        let mut stale = exact.clone();
        match field {
            "session" => stale.session_key = "another".into(),
            "instance" => stale.instance_id = "another".into(),
            "run" => stale.run_id = "another".into(),
            "execution" => stale.execution_key = "another".into(),
            _ => stale.slot_id = "a".repeat(32),
        }
        assert!(
            retained_handoff_source_at(&fx.layout, &stale)
                .await
                .is_err(),
            "{field}"
        );
    }

    let source = retained_handoff_source_at(&fx.layout, &exact)
        .await
        .unwrap();
    assert!(source.cwd == lease.worktree_path && source.captured.is_none());
    assert!(
        tokio::time::timeout(Duration::from_millis(50), fx.reclaim_idle(8))
            .await
            .is_err()
    );
    let work = crate::run_worktree::capture_handoff_work(&source.cwd, "sleeping source")
        .await
        .unwrap();
    for (file, exp) in [("landed.txt", "committed"), ("draft.txt", "half done")] {
        assert_eq!(
            fx.git_out(&source.cwd, &["show", &format!("{}:{file}", work.commit)])
                .await,
            exp
        );
    }
    drop(source);

    assert_evicted(
        &fx.reclaim_idle(8).await,
        lease.slot_id.as_str(),
        &lease.worktree_path,
    );
    let source = retained_handoff_source_at(&fx.layout, &exact)
        .await
        .unwrap();
    let captured = source.captured.as_ref().unwrap();
    assert!(captured.dirty);
    for (file, exp) in [("landed.txt", "committed"), ("draft.txt", "half done")] {
        assert_eq!(
            fx.git_out(
                &source.cwd,
                &["show", &format!("{}:{file}", captured.commit)]
            )
            .await,
            exp
        );
    }
    let stale = BindingAuthority {
        run_id: "later-run".into(),
        ..exact
    };
    drop(source);
    assert!(
        retained_handoff_source_at(&fx.layout, &stale)
            .await
            .is_err()
    );
}
