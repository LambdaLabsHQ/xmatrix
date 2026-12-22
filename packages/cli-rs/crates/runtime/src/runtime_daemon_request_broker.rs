async fn spawn_daemon_request_broker(
    hub_url: String,
    machine_id: Option<String>,
    auth_broker: Option<&DaemonAuthBroker>,
    run_registry: DaemonRunRegistry,
    relay: SharedMachineDaemonConnection,
) -> error::Result<Option<DaemonRequestBroker>> {
    let (listener, addr) = bind_daemon_broker_tcp("daemon request broker")?;
    let broker = DaemonRequestBroker {
        url: format!("http://{addr}"),
        owner_capability: uuid::Uuid::new_v4().to_string(),
        agent_capabilities: Arc::new(Mutex::new(HashMap::new())),
        machine_id,
        hub_url: Some(hub_url),
        auth_broker_url: auth_broker.map(|broker| broker.url.clone()),
        run_registry,
        relay: Some(relay),
        git_credentials: auth_broker.map(|broker| broker.git_credentials.clone()),
    };
    persist_daemon_request_broker_state(&broker.url, &broker.owner_capability);
    let broker_for_task = broker.clone();

    #[cfg(unix)]
    {
        let socket_broker = broker.clone();
        spawn_daemon_broker_unix_socket(
            "request-broker",
            "request broker socket",
            |record, path| record.request_broker_socket = path,
            move |stream| handle_daemon_request_broker_request(stream, socket_broker.clone()),
        )
        .await;
    }

    spawn_daemon_broker_tcp_loop(listener, "request broker", move |stream| {
        handle_daemon_request_broker_request(stream, broker_for_task.clone())
    });

    Ok(Some(broker))
}

type DaemonLocalHttpRequest = xmatrix_cli_core::local_http_response::LocalHttpRequest;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DaemonHubJsonRequest {
    url: String,
    method: String,
    #[serde(default)]
    token: Option<String>,
    #[serde(default)]
    body: Option<Value>,
    #[serde(default)]
    journal_send: bool,
}

fn validate_daemon_hub_json_request(
    hub_url: &str,
    payload: &DaemonHubJsonRequest,
) -> Result<(), String> {
    let configured = reqwest::Url::parse(hub_url).map_err(|_| "invalid daemon Hub URL")?;
    let requested = reqwest::Url::parse(&payload.url).map_err(|_| "invalid Hub request URL")?;
    if requested.origin() != configured.origin()
        || requested.username() != ""
        || requested.password().is_some()
        || requested.fragment().is_some()
    {
        return Err("Hub request target is outside the daemon environment".into());
    }
    if !matches!(
        payload.method.as_str(),
        "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
    ) {
        return Err("Hub request method is not allowed".into());
    }
    let path = requested.path();
    if !path.starts_with("/api/")
        || path.starts_with("/api/auth/")
        || path.starts_with("/api/admin/")
        || path.starts_with("/api/platform-admin/")
    {
        return Err("Hub request route is not available to Agent broker calls".into());
    }
    if payload
        .token
        .as_deref()
        .map(str::trim)
        .is_none_or(str::is_empty)
    {
        return Err("Hub request is missing the run-scoped token".into());
    }
    Ok(())
}

async fn read_daemon_local_http_request<S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin>(
    stream: &mut S,
) -> Option<DaemonLocalHttpRequest> {
    xmatrix_cli_core::local_http_response::read_local_http_request(
        stream,
        64 * 1024,
        DAEMON_REQUEST_OUTPUT_LIMIT,
        Duration::from_secs(5),
        false,
    )
    .await
    .ok()
}

fn daemon_request_capability(request: &DaemonLocalHttpRequest) -> Option<&str> {
    request
        .header("x-xmatrix-request-capability")
        .or_else(|| request.header(DAEMON_REQUEST_CAPABILITY_ENV))
}

fn daemon_request_agent_context(
    broker: &DaemonRequestBroker,
    request: &DaemonLocalHttpRequest,
) -> Option<DaemonRequestAgentContext> {
    let capability = daemon_request_capability(request)?;
    // The same admission rule the auth broker uses. This side only ever saw raw
    // capabilities from a live Run's environment, so it never hit the restored
    // Run failure — but two copies of one rule is what produced that failure,
    // and only one copy was ever fixed.
    broker
        .agent_capabilities
        .lock()
        .ok()
        .and_then(|capabilities| {
            daemon_capability_candidates(capability).find_map(|key| capabilities.get(&key).cloned())
        })
}

fn daemon_request_unauthorized_detail(
    request: &DaemonLocalHttpRequest,
) -> (&'static str, Option<&'static str>) {
    match daemon_request_capability(request)
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        None => ("unauthorized", None),
        Some(capability)
            if capability.starts_with("sha256:")
                && persisted_daemon_capability_key(capability).is_none() =>
        {
            (
                "unauthorized: malformed request capability",
                Some("capability_malformed"),
            )
        }
        Some(_) => (
            "unauthorized: capability not granted by this daemon (stale after update?)",
            Some("capability_not_granted"),
        ),
    }
}

async fn serve_parsed_route<P, F, Fut>(
    body: &str,
    invalid_label: &str,
    handler: F,
) -> DaemonRequestOutcome
where
    P: for<'de> Deserialize<'de>,
    F: FnOnce(P) -> Fut,
    Fut: std::future::Future<Output = error::Result<String>>,
{
    match serde_json::from_str::<P>(body) {
        Ok(payload) => match handler(payload).await {
            Ok(body) => DaemonRequestOutcome::Served(body),
            Err(err) => DaemonRequestOutcome::Failed(err.to_string()),
        },
        Err(err) => DaemonRequestOutcome::Invalid(format!("invalid {invalid_label}: {err}")),
    }
}

async fn handle_daemon_request_broker_request<
    S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin,
>(
    mut stream: S,
    broker: DaemonRequestBroker,
) {
    let Some(request) = read_daemon_local_http_request(&mut stream).await else {
        write_daemon_auth_broker_response(
            &mut stream,
            "400 Bad Request",
            r#"{"error":"bad request"}"#,
        )
        .await;
        return;
    };
    let request_body = request.body_text().unwrap_or_default();

    use DaemonRequestOutcome::{Failed, Invalid, Served, Unauthorized, Unavailable, Unknown};
    let unauthorized = || {
        let (msg, reason) = daemon_request_unauthorized_detail(&request);
        Unauthorized(msg, reason)
    };
    let outcome = match (request.method.as_str(), request.path.as_str()) {
        ("POST", "/request/send-recovery") => {
            match serde_json::from_str::<runtime_send_recovery::RecoveryRequest>(request_body) {
                Ok(selection) => {
                    match runtime_send_recovery::recover(&broker, &request, selection).await {
                        Ok(value) => Served(serde_json::json!({ "value": value }).to_string()),
                        Err(err) => Failed(err.to_string()),
                    }
                }
                Err(_) => Invalid("Invalid send recovery request".into()),
            }
        }
        ("POST", path @ ("/request/hub-json" | "/request/channel-history")) => {
            if daemon_request_agent_context(&broker, &request).is_none() {
                unauthorized()
            } else if let Some(hub_url) = broker.hub_url.as_deref() {
                if path == "/request/hub-json" {
                    serve_parsed_route::<DaemonHubJsonRequest, _, _>(
                        request_body,
                        "Hub request",
                        |payload| async {
                            validate_daemon_hub_json_request(hub_url, &payload)
                                .map_err(CliError::Launch)?;
                            let value =
                                runtime_daemon_message_send::execute(&broker, &request, payload)
                                    .await?;
                            Ok(serde_json::json!({ "value": value }).to_string())
                        },
                    )
                    .await
                } else {
                    serve_parsed_route::<
                        runtime_channel_history_cache::DaemonChannelHistoryPayload,
                        _,
                        _,
                    >(request_body, "history payload", |payload| {
                        runtime_channel_history_cache::serve_daemon_channel_history(
                            hub_url, payload,
                        )
                    })
                    .await
                }
            } else {
                Unavailable("hub url unavailable")
            }
        }
        (
            "POST",
            path @ ("/request/rebind-run" | "/request/repo-checkout" | "/request/handoff-run"),
        ) => {
            let Some(context) = daemon_request_agent_context(&broker, &request) else {
                let (status, response) = unauthorized().into_response();
                write_daemon_auth_broker_response(&mut stream, status, &response).await;
                return;
            };
            match path {
                "/request/rebind-run" => {
                    serve_parsed_route::<DaemonRunRebindPayload, _, _>(
                        request_body,
                        "rebind payload",
                        |payload| async move {
                            rebind_daemon_run_pid(&broker, &context, &payload).await
                        },
                    )
                    .await
                }
                "/request/repo-checkout" => serve_parsed_route::<DaemonRepoCheckoutPayload, _, _>(
                    request_body,
                    "checkout payload",
                    |payload| async move { serve_repo_checkout(&broker, &context, payload).await },
                )
                .await,
                _ => {
                    #[cfg(windows)]
                    {
                        serve_parsed_route::<DaemonRunHandoffPayload, _, _>(
                            request_body,
                            "handoff payload",
                            |payload| async move {
                                handoff_daemon_run(&broker, &context, payload).await
                            },
                        )
                        .await
                    }
                    #[cfg(not(windows))]
                    {
                        let _ = context;
                        serve_parsed_route::<DaemonRunHandoffPayload, _, _>(
                            request_body,
                            "handoff payload",
                            |_| async {
                                Err(CliError::Launch(
                                    "run handoff is started by the wrapper itself on this platform"
                                        .into(),
                                ))
                            },
                        )
                        .await
                    }
                }
            }
        }
        _ => Unknown,
    };
    let (status, response) = outcome.into_response();
    write_daemon_auth_broker_response(&mut stream, status, &response).await;
}

enum DaemonRequestOutcome {
    Served(String),
    Invalid(String),
    Failed(String),
    Unauthorized(&'static str, Option<&'static str>),
    Unavailable(&'static str),
    Unknown,
}

impl DaemonRequestOutcome {
    fn into_response(self) -> (&'static str, String) {
        match self {
            Self::Served(body) => ("200 OK", body),
            Self::Invalid(msg) => ("400 Bad Request", daemon_request_error_body(&msg, None)),
            Self::Failed(msg) => (
                "500 Internal Server Error",
                daemon_request_error_body(&msg, None),
            ),
            Self::Unauthorized(msg, reason) => {
                ("401 Unauthorized", daemon_request_error_body(msg, reason))
            }
            Self::Unavailable(msg) => (
                "503 Service Unavailable",
                daemon_request_error_body(msg, None),
            ),
            Self::Unknown => (
                "404 Not Found",
                daemon_request_error_body("not found", None),
            ),
        }
    }
}

fn daemon_request_error_body(message: &str, reason: Option<&str>) -> String {
    match reason {
        Some(reason) => serde_json::json!({ "error": message, "reason": reason }).to_string(),
        None => serde_json::json!({ "error": message }).to_string(),
    }
}

#[cfg(test)]
mod daemon_request_outcome_tests {
    use super::DaemonRequestOutcome::{Failed, Invalid, Served, Unknown};
    use super::{DaemonLocalHttpRequest, daemon_request_unauthorized_detail};
    use std::collections::HashMap;

    #[test]
    fn outcome_statuses_and_unauthorized_details() {
        assert_eq!(Served("{}".into()).into_response(), ("200 OK", "{}".into()));
        assert_eq!(
            Invalid("invalid run payload: x".into()).into_response(),
            (
                "400 Bad Request",
                r#"{"error":"invalid run payload: x"}"#.into()
            )
        );
        assert_eq!(
            Failed("run refused".into()).into_response(),
            (
                "500 Internal Server Error",
                r#"{"error":"run refused"}"#.into()
            )
        );
        assert_eq!(
            Unknown.into_response(),
            ("404 Not Found", r#"{"error":"not found"}"#.into())
        );

        let req = |cap: Option<&str>| DaemonLocalHttpRequest {
            method: "POST".into(),
            path: "/request/hub-json".into(),
            headers: cap
                .map(|v| HashMap::from([("x-xmatrix-request-capability".into(), v.into())]))
                .unwrap_or_default(),
            body: Vec::new(),
        };
        for (cap, expected) in [
            (None, ("unauthorized", None)),
            (
                Some("sha256:not-hex"),
                (
                    "unauthorized: malformed request capability",
                    Some("capability_malformed"),
                ),
            ),
            (
                Some("spawn-time-raw-capability-that-diverged"),
                (
                    "unauthorized: capability not granted by this daemon (stale after update?)",
                    Some("capability_not_granted"),
                ),
            ),
        ] {
            assert_eq!(daemon_request_unauthorized_detail(&req(cap)), expected);
        }
    }
}
