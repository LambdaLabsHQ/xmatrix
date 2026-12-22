/// Fake Hub recording each bearer token: posts card, 404s first read, 200s second read.
async fn serve_secret_hub(
    listener: tokio::net::TcpListener,
    seen: Arc<std::sync::Mutex<Vec<String>>>,
) {
    let mut reads = 0;
    while let Ok((mut stream, _)) = listener.accept().await {
        let req = super::read_daemon_local_http_request(&mut stream)
            .await
            .unwrap();
        let token = req
            .headers
            .get("authorization")
            .and_then(|v| v.strip_prefix("Bearer "))
            .unwrap_or("")
            .to_string();
        seen.lock().unwrap().push(token);
        let (status, body) = if req.method == "POST" && req.path.starts_with("/api/secret-requests")
        {
            ("200 OK", r#"{"readable":false,"request":{"id":"card"}}"#)
        } else {
            reads += 1;
            if reads == 1 {
                (
                    "404 Not Found",
                    r#"{"error":"Secret 'deploy-key' is not saved"}"#,
                )
            } else {
                (
                    "200 OK",
                    r#"{"secrets":[{"secretRef":"deploy-key","envName":"DEPLOY_KEY","value":"v"}]}"#,
                )
            }
        };
        super::write_daemon_auth_broker_response(&mut stream, status, body).await;
    }
}

async fn serve_rotating_auth_broker(listener: tokio::net::TcpListener, revoke_after: usize) {
    for issued in 1..=usize::MAX {
        let Ok((mut stream, _)) = listener.accept().await else {
            break;
        };
        let _ = super::read_daemon_local_http_request(&mut stream).await;
        if issued > revoke_after {
            super::write_daemon_auth_broker_response(
                &mut stream,
                "401 Unauthorized",
                r#"{"error":"unauthorized"}"#,
            )
            .await;
        } else {
            let body = format!(r#"{{"token":"RUN_TOKEN_{issued}"}}"#);
            super::write_daemon_auth_broker_response(&mut stream, "200 OK", &body).await;
        }
    }
}

fn wait_for_deploy_key(revoke_after: usize) -> (crate::error::Result<Option<String>>, Vec<String>) {
    let root = TempDir::new("secret-wait");
    let mut env = EnvGuard::new()
        .set("XMATRIX_CONFIG_DIR", root.path())
        .set("XMATRIX_DAEMON_AUTH_CAPABILITY", "run-auth-capability")
        .set("XMATRIX_AGENT_SESSION", "1");
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async {
            let _ = rustls::crypto::ring::default_provider().install_default();
            let hub = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let auth = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let hub_url = format!("http://{}", hub.local_addr().unwrap());
            env.set_var(
                "XMATRIX_DAEMON_AUTH_URL",
                format!("http://{}", auth.local_addr().unwrap()),
            );
            let seen = Arc::new(std::sync::Mutex::new(Vec::new()));
            let h = tokio::spawn(serve_secret_hub(hub, seen.clone()));
            let b = tokio::spawn(serve_rotating_auth_broker(auth, revoke_after));
            let req = super::SecretAddRequest {
                secret_ref: "deploy-key".into(),
                env_name: None,
                reason: None,
                description: None,
            };
            let result = super::request_secret_and_wait(
                &super::HubAuth {
                    hub_url: &hub_url,
                    cli_token: None,
                },
                &req,
                true,
            )
            .await;
            h.abort();
            b.abort();
            let tokens = seen.lock().unwrap().clone();
            (result, tokens)
        })
}

#[test]
fn secret_card_wait_rotates_run_broker_tokens_and_fails_closed_on_revocation() {
    let (ok, seen) = wait_for_deploy_key(usize::MAX);
    assert_eq!(ok.unwrap().as_deref(), Some("DEPLOY_KEY"));
    assert_eq!(seen, ["RUN_TOKEN_1", "RUN_TOKEN_2", "RUN_TOKEN_3"]);

    let (revoked, seen) = wait_for_deploy_key(2);
    let err = revoked.expect_err("revoked Run reads no secret");
    assert!(
        err.to_string().contains("refusing to authenticate"),
        "{err}"
    );
    assert_eq!(seen, ["RUN_TOKEN_1", "RUN_TOKEN_2"]);
}
