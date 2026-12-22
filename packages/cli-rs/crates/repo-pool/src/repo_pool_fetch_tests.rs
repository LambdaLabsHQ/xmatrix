#[tokio::test]
async fn lease_recovers_missing_delta_bases_and_cancelled_fetch_leader_wakes_waiter() {
    require_git!();
    let fx = PoolFixture::new("https://github.com/acme/delta-recovery");
    let writer = tmp("writer");
    run_git(
        &writer,
        &["clone", "--quiet", &fx.remote.display().to_string(), "."],
    );
    let original: String = (0..3000)
        .map(|i| format!("{i:06} stable content that is unchanged between revisions\n"))
        .collect();
    write(&writer.join("payload.txt"), &original);
    run_git(&writer, &["add", "."]);
    run_git(
        &writer,
        &[
            "-c",
            "user.name=T",
            "-c",
            "user.email=t@t",
            "commit",
            "-qm",
            "base",
        ],
    );
    run_git(&writer, &["push", "--quiet", "origin", "main"]);
    run_git(
        &fx.base,
        &[
            "-c",
            "fetch.unpackLimit=999999",
            "fetch",
            "--quiet",
            "origin",
        ],
    );
    let (old_tip, blob) = (
        rev(&fx.base, "origin/main"),
        rev(&fx.base, "origin/main:payload.txt"),
    );
    let older = fx.lease("old").await;
    commit_unpushed_work(&older.worktree_path, "keep-local-work");
    let local_tip = rev(&older.worktree_path, "HEAD");
    write(&older.worktree_path.join("README.md"), "uncommitted work\n");

    let updated = original.replace("001500 stable content", "001500 changed content");
    write(&writer.join("payload.txt"), &updated);
    run_git(&writer, &["add", "."]);
    run_git(
        &writer,
        &[
            "-c",
            "user.name=T",
            "-c",
            "user.email=t@t",
            "commit",
            "-qm",
            "delta",
        ],
    );
    run_git(&writer, &["push", "--quiet", "origin", "main"]);
    let new_tip = rev(&writer, "HEAD");
    fs::remove_file(
        fx.base
            .join(".git/objects")
            .join(&blob[..2])
            .join(&blob[2..]),
    )
    .unwrap();
    run_git(&fx.base, &["config", "fetch.unpackLimit", "1"]);
    let failed = git(
        &fx.base,
        &[
            "fetch",
            "--no-tags",
            "origin",
            "+refs/heads/main:refs/remotes/origin/main",
        ],
        GIT_FETCH_TIMEOUT,
    )
    .await
    .unwrap_err();
    assert!(
        failed.as_str().contains("unresolved delta") && rev(&fx.base, "origin/main") == old_tip
    );

    let recovered = fx.lease("new").await;
    assert_eq!(rev(&recovered.worktree_path, "HEAD"), new_tip);
    assert_eq!(
        read_lf(&recovered.worktree_path.join("payload.txt")),
        updated
    );
    assert_eq!(rev(&older.worktree_path, "HEAD"), local_tip);
    assert_eq!(current_branch(&older.worktree_path), "keep-local-work");
    assert_eq!(
        read_lf(&older.worktree_path.join("README.md")),
        "uncommitted work\n"
    );
    run_git(&fx.base, &["fsck", "--full"]);

    let key = fetch_coordinator_key(&fx.base);
    let inflight = Arc::new(InFlightFetch {
        result: StdMutex::new(None),
        done: tokio::sync::Notify::new(),
    });
    fetch_repo_states()
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .insert(
            key.clone(),
            FetchRepoState {
                inflight: Some(inflight.clone()),
            },
        );
    let lead = InFlightFetchLeadGuard {
        key,
        inflight,
        completed: false,
    };
    let base = fx.base.to_path_buf();
    let waiter = tokio::spawn(async move { required_fetch_and_resolve(&base).await });
    tokio::time::sleep(Duration::from_millis(30)).await;
    drop(lead);
    let resolved = tokio::time::timeout(Duration::from_secs(10), waiter)
        .await
        .unwrap()
        .unwrap()
        .unwrap();
    assert_eq!(resolved.base_ref, "origin/main");
}
