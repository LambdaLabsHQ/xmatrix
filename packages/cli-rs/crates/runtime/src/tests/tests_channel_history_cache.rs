// Machine-level history cache: stub-Hub integration tests. Wrapped in its own
// module because this file is include!'d into the shared tests scope.
mod channel_history_cache_tests {
    use crate::runtime_channel_history_cache::{
        DaemonChannelHistoryPayload, HistoryCacheLock, serve_daemon_channel_history,
    };
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use xmatrix_test_support::{EnvGuard, TempDir};

    struct StubHub {
        url: String,
        fetches: Arc<AtomicUsize>,
        total_messages: Arc<AtomicU64>,
        content_revision: Arc<AtomicU64>,
        pause_tail: Arc<AtomicBool>,
        tail_started: Arc<tokio::sync::Notify>,
        release_tail: Arc<tokio::sync::Notify>,
    }

    fn run_with_config_dir<F, Fut>(label: &str, multi_thread: bool, f: F)
    where
        F: FnOnce(std::path::PathBuf) -> Fut,
        Fut: std::future::Future<Output = ()>,
    {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let dir = TempDir::new(label);
        let _env = EnvGuard::new().set("XMATRIX_CONFIG_DIR", dir.path());
        let mut builder = if multi_thread {
            let mut b = tokio::runtime::Builder::new_multi_thread();
            b.worker_threads(2);
            b
        } else {
            tokio::runtime::Builder::new_current_thread()
        };
        builder
            .enable_all()
            .build()
            .unwrap()
            .block_on(f(dir.path().to_path_buf()));
    }

    async fn spawn_stub_hub(total: u64, rev: u64) -> StubHub {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let hub = StubHub {
            url: format!("http://{}", listener.local_addr().unwrap()),
            fetches: Arc::new(AtomicUsize::new(0)),
            total_messages: Arc::new(AtomicU64::new(total)),
            content_revision: Arc::new(AtomicU64::new(rev)),
            pause_tail: Arc::new(AtomicBool::new(false)),
            tail_started: Arc::new(tokio::sync::Notify::new()),
            release_tail: Arc::new(tokio::sync::Notify::new()),
        };
        let (fetches, total_messages, content_revision, pause_tail, tail_started, release_tail) = (
            hub.fetches.clone(),
            hub.total_messages.clone(),
            hub.content_revision.clone(),
            hub.pause_tail.clone(),
            hub.tail_started.clone(),
            hub.release_tail.clone(),
        );
        tokio::spawn(async move {
            while let Ok((mut stream, _)) = listener.accept().await {
                let (
                    fetches,
                    total_messages,
                    content_revision,
                    pause_tail,
                    tail_started,
                    release_tail,
                ) = (
                    fetches.clone(),
                    total_messages.clone(),
                    content_revision.clone(),
                    pause_tail.clone(),
                    tail_started.clone(),
                    release_tail.clone(),
                );
                tokio::spawn(async move {
                    let mut buf = vec![0_u8; 16 * 1024];
                    let mut read = 0;
                    while !buf[..read].windows(4).any(|b| b == b"\r\n\r\n") {
                        match stream.read(&mut buf[read..]).await {
                            Ok(0) | Err(_) => return,
                            Ok(n) => {
                                read += n;
                                if read == buf.len() {
                                    return;
                                }
                            }
                        }
                    }
                    let req = String::from_utf8_lossy(&buf[..read]);
                    let first_line = req.lines().next().unwrap_or_default().to_string();
                    let (status, body) = if req.to_ascii_lowercase().contains("bearer denied") {
                        ("403 Forbidden", r#"{"error":"forbidden"}"#.to_string())
                    } else {
                        let before = first_line
                            .split("beforeSequence=")
                            .nth(1)
                            .and_then(|r| {
                                r.split(|c: char| !c.is_ascii_digit())
                                    .next()
                                    .and_then(|d| d.parse::<u64>().ok())
                            })
                            .unwrap_or(u64::MAX);
                        let newest = total_messages
                            .load(Ordering::SeqCst)
                            .min(before.saturating_sub(1));
                        let oldest = newest.saturating_sub(199).max(1);
                        let page: Vec<_> = if newest == 0 {
                            Vec::new()
                        } else {
                            (oldest..=newest)
                                .map(|seq| {
                                    serde_json::json!({
                                        "messageId": format!("m{seq}"),
                                        "sequence": seq,
                                        "sentAt": format!("2026-08-19T00:00:{:02}.{:03}Z", seq / 1000, seq % 1000),
                                        "body": format!("b{seq}"),
                                    })
                                })
                                .collect()
                        };
                        fetches.fetch_add(1, Ordering::SeqCst);
                        (
                            "200 OK",
                            serde_json::json!({
                                "messages": page,
                                "hasMore": oldest > 1,
                                "contentAuthority": {
                                    "protocolVersion": 1,
                                    "contentRevision": content_revision.load(Ordering::SeqCst),
                                },
                            })
                            .to_string(),
                        )
                    };
                    let resp = format!(
                        "HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                        body.len()
                    );
                    if first_line.contains("beforeSequence=") && pause_tail.load(Ordering::SeqCst) {
                        tail_started.notify_one();
                        release_tail.notified().await;
                    }
                    let _ = stream.write_all(resp.as_bytes()).await;
                    let _ = stream.shutdown().await;
                });
            }
        });
        hub
    }

    fn history_payload(channel_id: &str) -> DaemonChannelHistoryPayload {
        serde_json::from_value(serde_json::json!({ "channelId": channel_id, "runToken": "token" }))
            .unwrap()
    }

    fn served_count(body: &str) -> usize {
        serde_json::from_str::<serde_json::Value>(body).unwrap()["messages"]
            .as_array()
            .map_or(0, Vec::len)
    }

    #[test]
    fn cached_reads_revision_drift_and_rev0_authority() {
        run_with_config_dir("history-cache", false, |_| async {
            let hub = spawn_stub_hub(250, 3).await;
            let channel = uuid::Uuid::new_v4().to_string();
            for (total, rev, expected_count, expected_fetches) in [
                (250, 3, 250, 2),
                (250, 3, 250, 3),
                (260, 3, 260, 4),
                (260, 4, 260, 6),
            ] {
                hub.total_messages.store(total, Ordering::SeqCst);
                hub.content_revision.store(rev, Ordering::SeqCst);
                let body = serve_daemon_channel_history(&hub.url, history_payload(&channel))
                    .await
                    .unwrap();
                assert_eq!(served_count(&body), expected_count);
                assert_eq!(hub.fetches.load(Ordering::SeqCst), expected_fetches);
            }

            let hub0 = spawn_stub_hub(10, 0).await;
            let ch0 = uuid::Uuid::new_v4().to_string();
            for expected in [1, 2] {
                let body = serve_daemon_channel_history(&hub0.url, history_payload(&ch0))
                    .await
                    .unwrap();
                assert_eq!(served_count(&body), 10);
                assert_eq!(hub0.fetches.load(Ordering::SeqCst), expected);
            }
        });
    }

    #[test]
    fn waiting_for_a_cache_lock_keeps_the_runtime_responsive() {
        run_with_config_dir("history-lock-responsive", false, |dir| async move {
            let lock = HistoryCacheLock::acquire_in(&dir.join("history-cache")).unwrap();
            let (release, wait) = std::sync::mpsc::channel();
            let holder = std::thread::spawn(move || {
                let _ = wait.recv_timeout(std::time::Duration::from_secs(2));
                drop(lock);
            });
            let hub = spawn_stub_hub(10, 1).await;
            let channel = uuid::Uuid::new_v4().to_string();
            let started = std::time::Instant::now();
            let read = tokio::spawn(async move {
                serve_daemon_channel_history(&hub.url, history_payload(&channel)).await
            });
            tokio::time::sleep(std::time::Duration::from_millis(100)).await;
            let elapsed = started.elapsed();
            let _ = release.send(());
            let result = read.await.unwrap().unwrap();
            holder.join().unwrap();
            assert_eq!(served_count(&result), 10);
            assert!(
                elapsed < std::time::Duration::from_secs(1),
                "blocked for {elapsed:?}"
            );
        });
    }

    #[test]
    fn a_slow_history_page_does_not_lock_out_another_channel() {
        run_with_config_dir("history-lock-network", true, |dir| async move {
            let hub = spawn_stub_hub(250, 1).await;
            hub.pause_tail.store(true, Ordering::SeqCst);
            let url = hub.url.clone();
            let channel = uuid::Uuid::new_v4().to_string();
            let slow = tokio::spawn(async move {
                serve_daemon_channel_history(&url, history_payload(&channel)).await
            });
            tokio::time::timeout(
                std::time::Duration::from_secs(2),
                hub.tail_started.notified(),
            )
            .await
            .expect("slow read reached its second Hub page");
            let cache_dir = dir.join("history-cache");
            let (signal, acquired) = std::sync::mpsc::channel();
            let probe = std::thread::spawn(move || {
                let lock = HistoryCacheLock::acquire_in(&cache_dir)?;
                let _ = signal.send(());
                drop(lock);
                Ok::<_, std::io::Error>(())
            });
            let free = tokio::task::spawn_blocking(move || {
                acquired
                    .recv_timeout(std::time::Duration::from_millis(500))
                    .is_ok()
            })
            .await
            .unwrap();
            hub.release_tail.notify_one();
            let slow_result = slow.await.unwrap().unwrap();
            probe.join().unwrap().unwrap();
            assert_eq!(served_count(&slow_result), 250);
            assert!(free, "a Hub request held the shared cache lock");
        });
    }

    #[test]
    fn blocking_cache_operations_keep_the_configured_state_root() {
        run_with_config_dir("history-state-root", false, |dir| async move {
            let scoped_root = dir.join("scoped");
            let hub = spawn_stub_hub(10, 1).await;
            let channel = uuid::Uuid::new_v4().to_string();
            let results =
                xmatrix_cli_core::config::scope_config_dir_for_test(scoped_root.clone(), async {
                    let cold = serve_daemon_channel_history(&hub.url, history_payload(&channel))
                        .await
                        .unwrap();
                    let warm = serve_daemon_channel_history(&hub.url, history_payload(&channel))
                        .await
                        .unwrap();
                    (served_count(&cold), served_count(&warm))
                })
                .await;
            let rel = std::path::Path::new("history-cache").join(format!("{channel}.json"));
            assert_eq!(results, (10, 10));
            assert_eq!(hub.fetches.load(Ordering::SeqCst), 2);
            assert!(scoped_root.join(&rel).is_file());
            assert!(!dir.join(&rel).exists());
        });
    }
}
