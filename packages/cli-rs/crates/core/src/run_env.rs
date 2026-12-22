//! Run environment overlay and loopback endpoint for standby slot processes.

use std::collections::BTreeMap;
use std::ffi::OsString;
use std::sync::{OnceLock, RwLock};
use std::time::Duration;

pub const STANDBY_SLOT_ENV: &str = "XMATRIX_STANDBY_SLOT";
pub const RUN_ENV_URL_ENV: &str = "XMATRIX_RUN_ENV_URL";
pub const RUN_ENV_CAPABILITY_ENV: &str = "XMATRIX_RUN_ENV_CAPABILITY";
pub const RUN_ENV_PATH: &str = "/run/env";
pub const RUN_ENV_CAPABILITY_HEADER: &str = "x-xmatrix-run-env-capability";

const RUN_ID_ENV: &str = "XMATRIX_RUN_ID";
const RESPONSE_LIMIT: u64 = 256 * 1024;

static BOUND: OnceLock<RwLock<BTreeMap<String, String>>> = OnceLock::new();

pub fn install(env: BTreeMap<String, String>) -> bool {
    BOUND.set(RwLock::new(only_run_keys(env))).is_ok()
}

pub fn bound() -> Option<BTreeMap<String, String>> {
    BOUND
        .get()
        .map(|b| b.read().unwrap_or_else(|p| p.into_inner()).clone())
}

pub fn rebind(key: &str, value: &str) {
    if let Some(bound) = BOUND.get()
        && key.starts_with("XMATRIX_")
    {
        bound
            .write()
            .unwrap_or_else(|p| p.into_inner())
            .insert(key.to_string(), value.to_string());
    }
}

fn bound_value(key: &str) -> Option<String> {
    BOUND.get().and_then(|b| {
        b.read()
            .unwrap_or_else(|p| p.into_inner())
            .get(key)
            .cloned()
    })
}

pub fn var(key: &str) -> Result<String, std::env::VarError> {
    bound_value(key).map_or_else(|| std::env::var(key), Ok)
}

pub fn var_os(key: &str) -> Option<OsString> {
    bound_value(key)
        .map(OsString::from)
        .or_else(|| std::env::var_os(key))
}

fn only_run_keys(env: BTreeMap<String, String>) -> BTreeMap<String, String> {
    env.into_iter()
        .filter(|(k, _)| k.starts_with("XMATRIX_") && k != STANDBY_SLOT_ENV)
        .collect()
}

pub fn awaits_standby_run() -> bool {
    std::env::var_os(STANDBY_SLOT_ENV).is_some_and(|v| !v.is_empty())
        && std::env::var_os(RUN_ID_ENV).is_none_or(|v| v.is_empty())
}

pub async fn fetch(url: &str, capability: &str) -> Option<BTreeMap<String, String>> {
    if !crate::daemon_control::valid_capability_token(capability, 1) {
        return None;
    }
    let (200, body) = crate::daemon_control::send_loopback_json_request(
        url,
        RUN_ENV_CAPABILITY_HEADER,
        capability,
        "GET",
        RUN_ENV_PATH,
        b"",
        Duration::from_secs(5),
        Some(RESPONSE_LIMIT),
        "",
        "",
    )
    .await
    .ok()??
    else {
        return None;
    };
    let env = only_run_keys(serde_json::from_slice(&body).ok()?);
    env.contains_key(RUN_ID_ENV).then_some(env)
}

pub fn adopt_standby_run_env() {
    if !awaits_standby_run() {
        return;
    }
    let (Ok(url), Ok(capability)) = (
        std::env::var(RUN_ENV_URL_ENV),
        std::env::var(RUN_ENV_CAPABILITY_ENV),
    ) else {
        return;
    };
    let Ok(runtime) = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
    else {
        return;
    };
    let env = runtime.block_on(fetch(url.trim(), capability.trim()));
    drop(runtime);
    for (key, value) in env.into_iter().flatten() {
        // SAFETY: called at startup before spawning threads; the current-thread runtime has exited.
        unsafe { std::env::set_var(key, value) };
    }
}

pub fn serve(
    capability: String,
    run: fn() -> Option<BTreeMap<String, String>>,
) -> std::io::Result<String> {
    let listener = std::net::TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0))?;
    let url = format!("http://{}", listener.local_addr()?);
    std::thread::Builder::new()
        .name("xmatrix-run-env".into())
        .spawn(move || {
            for stream in listener.incoming().flatten() {
                answer_run_env_request(stream, &capability, run);
            }
        })?;
    Ok(url)
}

fn answer_run_env_request(
    mut stream: std::net::TcpStream,
    capability: &str,
    run: fn() -> Option<BTreeMap<String, String>>,
) {
    use std::io::{Read, Write};
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let (mut request, mut chunk) = (Vec::new(), [0u8; 1024]);
    while !request.windows(4).any(|w| w == b"\r\n\r\n") && request.len() < 16 * 1024 {
        match stream.read(&mut chunk) {
            Ok(0) | Err(_) => break,
            Ok(read) => request.extend_from_slice(&chunk[..read]),
        }
    }
    let request = String::from_utf8_lossy(&request);
    let mut lines = request.split("\r\n");
    let request_line = lines.next().unwrap_or_default();
    let presented = lines.find_map(|line| {
        let (name, value) = line.split_once(':')?;
        name.trim()
            .eq_ignore_ascii_case(RUN_ENV_CAPABILITY_HEADER)
            .then(|| value.trim())
    });
    let body = (request_line.starts_with(&format!("GET {RUN_ENV_PATH} "))
        && presented == Some(capability))
    .then(run)
    .flatten()
    .and_then(|env| serde_json::to_string(&env).ok());
    let (status, body) = match body {
        Some(body) => ("200 OK", body),
        None => (
            "401 Unauthorized",
            r#"{"error":"unauthorized"}"#.to_string(),
        ),
    };
    let _ = stream.write_all(
        format!(
            "HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
            body.len()
        )
        .as_bytes(),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{http_json, spawn_http_replies};

    #[tokio::test]
    async fn run_env_fetch_and_serve_enforce_capability_loopback_and_binding() {
        let (addr, _, server) = spawn_http_replies(vec![
            http_json("200 OK", r#"{"XMATRIX_RUN_ID":"c:1#1","XMATRIX_AGENT_INSTANCE_ID":"c:1","PATH":"/evil","XMATRIX_STANDBY_SLOT":"1"}"#),
            http_json("401 Unauthorized", r#"{"error":"unauthorized"}"#),
            http_json("200 OK", r#"{"XMATRIX_AGENT_NAME":"x"}"#),
        ])
        .await;
        let base = format!("http://{addr}");
        let env = fetch(&base, "slot-capability").await.expect("bound");
        assert_eq!(env.get("XMATRIX_RUN_ID").map(String::as_str), Some("c:1#1"));
        assert!(!env.contains_key("PATH") && !env.contains_key(STANDBY_SLOT_ENV));
        assert!(fetch(&base, "slot-capability").await.is_none());
        assert!(fetch(&base, "slot-capability").await.is_none());

        let reqs = server.await.unwrap();
        assert!(reqs[0].starts_with("GET /run/env HTTP/1.1\r\n"));
        assert!(reqs[0].contains("x-xmatrix-run-env-capability: slot-capability\r\n"));

        assert!(
            fetch("http://127.0.0.1:1", "bad capability\r\n")
                .await
                .is_none()
        );
        assert!(fetch("http://example.com:80", "slot").await.is_none());

        let url = serve("slot-capability".into(), || None).unwrap();
        assert!(fetch(&url, "slot-capability").await.is_none());
        let url = serve("slot-capability".into(), || {
            Some([("XMATRIX_RUN_ID".to_string(), "c:1#1".to_string())].into())
        })
        .unwrap();
        assert!(fetch(&url, "another-capability").await.is_none());
        assert_eq!(
            fetch(&url, "slot-capability")
                .await
                .unwrap()
                .get("XMATRIX_RUN_ID")
                .map(String::as_str),
            Some("c:1#1")
        );
    }
}
