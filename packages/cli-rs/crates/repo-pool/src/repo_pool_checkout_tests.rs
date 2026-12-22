#[tokio::test]
async fn agent_checkout_lifecycle_and_nonblocking_bindings_scan() {
    require_git!();
    let fx = PoolFixture::new("https://github.com/acme/checkout.git");
    let first = fx.checkout(&req("co1")).await;
    assert_eq!(first.outcome, CheckoutOutcome::Created);
    assert_eq!(fx.state(first.slot_id.as_str()), SlotState::Leased);

    let again = fx.checkout(&req("co1")).await;
    assert_eq!(again.outcome, CheckoutOutcome::Held);
    assert_eq!(again.worktree_path, first.worktree_path);

    let manifest = fx.manifest();
    let live = PoolLiveness {
        sessions: ["co1".into()].into_iter().collect(),
        ..PoolLiveness::default()
    };
    assert!(live.claims_in(&manifest, first.slot_id.as_str(), &first.worktree_path));
    assert!(!PoolLiveness::default().claims_in(
        &manifest,
        first.slot_id.as_str(),
        &first.worktree_path
    ));

    let found = bindings_where_at(&fx.pools, |h| h.session_key == "co1").await;
    assert!(found.len() == 1 && found[0].1.slot_id == first.slot_id.as_str());
    assert!(
        bindings_where_at(&fx.pools, |h| h.session_key == "other")
            .await
            .is_empty()
    );

    assert!(retain_exited_at(&fx.layout, &req("co1")).await.unwrap());
    let reborn = fx.checkout(&req_next(&req("co1"), "co1-b")).await;
    assert_eq!(reborn.outcome, CheckoutOutcome::Reborn);
    assert_eq!(reborn.worktree_path, first.worktree_path);
    let m2 = fx.manifest();
    assert_eq!(m2.slots[first.slot_id.as_str()].state, SlotState::Leased);
    assert!(m2.bindings.len() == 1 && m2.bindings[0].run_id == "run-co1-b");
    let other = fx.checkout(&req("co2")).await;
    assert_ne!(other.worktree_path, first.worktree_path);

    let repo_b = "https://github.com/acme/free-b.git";
    let (base_b, _rb) = setup_base_with_local_fetch(repo_b);
    let layout_b = layout_for(repo_b, &fx.pools);
    let lease_b = checkout_for_session_at(&layout_b, &base_b, repo_b, &req("sess-b"))
        .await
        .unwrap();
    let _busy = acquire_pool_guard(&fx.layout).await.unwrap();
    let scanned = tokio::time::timeout(
        Duration::from_secs(2),
        bindings_where_at(&fx.pools, |h| h.session_key == "sess-b"),
    )
    .await
    .expect("must not block on unrelated busy pool");
    assert!(scanned.len() == 1 && scanned[0].1.slot_id == lease_b.slot_id.as_str());
}
