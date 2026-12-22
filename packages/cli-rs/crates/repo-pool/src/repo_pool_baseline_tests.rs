#[tokio::test]
async fn baseline_tracks_actual_fetch_tip_and_avoids_false_rewrite_notices() {
    require_git!();
    let fx = PoolFixture::new("https://github.com/acme/baseline-race");
    let old = rev(&fx.remote, "main");
    let advertised = commit_on_remote(&fx.remote, &old, "advertised");
    let fetched_tip = commit_on_remote(&fx.remote, &advertised, "moved before fetch");
    run_git(&fx.remote, &["update-ref", "refs/heads/main", &fetched_tip]);
    let res = materialize_advertised_default(&fx.base, "main", &advertised, now_rfc3339(), false)
        .await
        .ok()
        .unwrap();
    assert_eq!(res.oid, fetched_tip);
    assert_eq!(res.history_rewritten, Some(false));
    validate_updated_at(&res.confirmed_at).unwrap();
    let path = tmp("actual-base");
    fs::remove_dir(&path).unwrap();
    let (_, used) = create_linked_slot_required_fetch(&fx.base, &path, &res)
        .await
        .unwrap();
    assert_eq!(used, fetched_tip);
    assert_eq!(rev(&path, "HEAD"), fetched_tip);

    let confirm_rewritten = || async {
        confirm_origin_default_once(&fx.base, false)
            .await
            .ok()
            .unwrap()
            .history_rewritten
    };
    run_git(&fx.remote, &["update-ref", "refs/heads/main", &old]);
    assert_eq!(confirm_rewritten().await, Some(true));
    run_git(&fx.remote, &["update-ref", "refs/heads/trunk", &advertised]);
    run_git(&fx.remote, &["symbolic-ref", "HEAD", "refs/heads/trunk"]);
    assert_eq!(confirm_rewritten().await, None);
    run_git(&fx.base, &["update-ref", "-d", "refs/remotes/origin/trunk"]);
    assert_eq!(confirm_rewritten().await, None);

    let oid = rev(&fx.base, "HEAD");
    assert_eq!(proven_ancestor(&fx.base, &oid, &oid).await, Some(true));
    assert_eq!(proven_ancestor(&fx.base, &"0".repeat(40), &oid).await, None);
    let shallow = tmp("shallow");
    let url = format!("file://{}", fx.remote.display());
    run_git(&shallow, &["clone", "--quiet", "--depth", "1", &url, "."]);
    assert_eq!(proven_ancestor(&shallow, &oid, &oid).await, None);
}

#[tokio::test]
async fn retained_baseline_uses_recorded_base_preserves_work_and_warns_once() {
    require_git!();
    let fx = PoolFixture::new("https://github.com/acme/baseline-retained");
    let request = req("baseline");
    let lease = fx.lease_req(&request).await;
    let fresh = fx.obs(&request, &lease, false).await;
    assert_eq!(fresh.base_oid, rev(&lease.worktree_path, "HEAD"));
    assert!(fresh.confirmed_at.is_some());
    commit_unpushed_work(&lease.worktree_path, "normal-work");
    write(&lease.worktree_path.join("dirty.txt"), "keep this\n");
    let head = rev(&lease.worktree_path, "HEAD");
    let ordinary = fx.obs(&request, &lease, true).await;
    assert_eq!(ordinary.relationship, Some(BaseRelationship::Ancestor));
    assert!(!ordinary.warn_agent);

    let tree_ref = format!("{}^{{tree}}", fresh.base_oid);
    let root = fx
        .git_out(
            &fx.remote,
            &[
                "-c",
                "user.name=T",
                "-c",
                "user.email=t@t",
                "commit-tree",
                &tree_ref,
                "-m",
                "root",
            ],
        )
        .await;
    run_git(&fx.remote, &["update-ref", "refs/heads/main", &root]);
    let div = fx.obs(&request, &lease, true).await;
    assert_eq!(div.relationship, Some(BaseRelationship::Diverged));
    assert!(div.warn_agent && div.notice_key.is_some());
    assert!(fx.obs(&request, &lease, true).await.warn_agent);
    acknowledge_baseline_warning_at(&fx.layout, &request)
        .await
        .unwrap();
    fx.retain_req(&request).await;

    let retained = retained_binding_for_session_at(&fx.layout, &request.session_key)
        .await
        .unwrap();
    let replacement = req_next(&request, "later");
    let resumed = fx.rebind(&retained.authority, &replacement).await.unwrap();
    let later = fx.obs(&replacement, &resumed, true).await;
    assert!(
        !later.warn_agent
            && later.notice_key == div.notice_key
            && later.confirmed_at == fresh.confirmed_at
    );
    assert_eq!(rev(&resumed.worktree_path, "HEAD"), head);
    assert_eq!(
        read_lf(&resumed.worktree_path.join("dirty.txt")),
        "keep this\n"
    );

    run_git(&fx.remote, &["symbolic-ref", "HEAD", "refs/heads/missing"]);
    let unknown = fx.obs(&replacement, &resumed, true).await;
    assert_eq!(unknown.relationship, Some(BaseRelationship::Unknown));
    assert!(unknown.notice_key.is_none() && !unknown.warn_agent);
    assert_eq!(rev(&resumed.worktree_path, "HEAD"), head);
}
