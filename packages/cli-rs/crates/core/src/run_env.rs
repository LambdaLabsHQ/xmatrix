//! The Run a standby process serves.
//!
//! A standby wrapper and its harness are started before any Run exists, so
//! the environment they inherit carries no Run identity: only
//! [`STANDBY_SLOT_ENV`], and for the harness the address of the wrapper's own
//! [`serve`] endpoint with a capability for it. When a launch claims the slot
//! the wrapper receives the Run's environment and [`install`]s it; from then on
//! its endpoint answers [`RUN_ENV_PATH`] with it. The endpoint lives as long
//! as the wrapper, so it outlasts a daemon restart, and an unclaimed slot
//! holds no broker capability at all.
//!
//! Two kinds of process read the Run:
//! - every `xmatrix` command a slot's harness runs fetches it once at startup,
//!   while the process is still single-threaded, and sets it into its own
//!   environment ([`adopt_standby_run_env`]);
//! - the wrapper keeps it in [`install`]'s overlay, which [`var`] and
//!   [`var_os`] read before the process environment.

use std::collections::BTreeMap;
use std::ffi::OsString;
use std::sync::{OnceLock, RwLock};
use std::time::Duration;

/// Set on a standby slot's processes: their Run comes from the wrapper.
pub const STANDBY_SLOT_ENV: &str = "XMATRIX_STANDBY_SLOT";
/// The wrapper endpoint a slot's harness asks for its Run.
pub const RUN_ENV_URL_ENV: &str = "XMATRIX_RUN_ENV_URL";
/// The capability that endpoint requires.
pub const RUN_ENV_CAPABILITY_ENV: &str = "XMATRIX_RUN_ENV_CAPABILITY";
/// The path that answers with the Run's identity environment.
pub const RUN_ENV_PATH: &str = "/run/env";
/// The header carrying [`RUN_ENV_CAPABILITY_ENV`].
pub const RUN_ENV_CAPABILITY_HEADER: &str = "x-xmatrix-run-env-capability";

const RUN_ID_ENV: &str = "XMATRIX_RUN_ID";
const RESPONSE_LIMIT: u64 = 256 * 1024;

static BOUND: OnceLock<RwLock<BTreeMap<String, String>>> = OnceLock::new();

/// Keep the Run this process now serves. Only `XMATRIX_*` keys are kept, and
/// only the first binding counts: a process serves one Run.
pub fn install(env: BTreeMap<String, String>) -> bool {
    BOUND.set(RwLock::new(only_run_keys(env))).is_ok()
}

/// The Run this process was bound to after it started, if any, as it stands.
pub fn bound() -> Option<BTreeMap<String, String>> {
    BOUND
        .get()
        .map(|bound| bound.read().unwrap_or_else(|poison| poison.into_inner()).clone())
}

/// Change one key of the Run this process was bound to, as it changes the
/// same key in its own environment for its children (a broker proxy taking
/// over the broker address). Does nothing in a process that was not bound.
pub fn rebind(key: &str, value: &str) {
    if let Some(bound) = BOUND.get()
        && key.starts_with("XMATRIX_")
    {
        bound
            .write()
            .unwrap_or_else(|poison| poison.into_inner())
            .insert(key.to_string(), value.to_string());
    }
}

fn bound_value(key: &str) -> Option<String> {
    BOUND.get().and_then(|bound| {
        bound
            .read()
            .unwrap_or_else(|poison| poison.into_inner())
            .get(key)
            .cloned()
    })
}

/// `std::env::var`, preferring the Run this process was bound to.
pub fn var(key: &str) -> Result<String, std::env::VarError> {
    match bound_value(key) {
        Some(value) => Ok(value),
        None => std::env::var(key),
    }
}

/// `std::env::var_os`, preferring the Run this process was bound to.
pub fn var_os(key: &str) -> Option<OsString> {
    match bound_value(key) {
        Some(value) => Some(OsString::from(value)),
        None => std::env::var_os(key),
    }
}

fn only_run_keys(env: BTreeMap<String, String>) -> BTreeMap<String, String> {
    env.into_iter()
        .filter(|(key, _)| key.starts_with("XMATRIX_") && key != STANDBY_SLOT_ENV)
        .collect()
}

/// Whether this process belongs to an unbound standby slot: it was started
/// in a slot and no Run is in its environment.
pub fn awaits_standby_run() -> bool {
    std::env::var_os(STANDBY_SLOT_ENV).is_some_and(|value| !value.is_empty())
        && std::env::var_os(RUN_ID_ENV).is_none_or(|value| value.is_empty())
}

/// Ask the endpoint at `url` for the Run its slot was claimed for. `None`
/// while the slot is unclaimed, or when the endpoint cannot be reached.
pub async fn fetch(url: &str, capability: &str) -> Option<BTreeMap<String, String>> {
    if capability.is_empty()
        || capability.len() > 256
        || !capability
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
    {
        return None;
    }
    let url = crate::daemon_control::normalize_loopback_control_url(url)?;
    let address = url.strip_prefix("http://")?;
    let request = format!(
        "GET {RUN_ENV_PATH} HTTP/1.1\r\nhost: {address}\r\n{RUN_ENV_CAPABILITY_HEADER}: {capability}\r\nconnection: close\r\n\r\n"
    );
    let response = crate::daemon_control::send_loopback_http(
        address,
        request.as_bytes(),
        b"",
        Duration::from_secs(5),
        Some(RESPONSE_LIMIT),
    )
    .await?;
    let response = String::from_utf8_lossy(&response);
    let status = crate::daemon_control::http_response_status(&response)?;
    if status != 200 {
        return None;
    }
    let (_, body) = response.split_once("\r\n\r\n")?;
    let env: BTreeMap<String, String> = serde_json::from_str(body).ok()?;
    let env = only_run_keys(env);
    env.contains_key(RUN_ID_ENV).then_some(env)
}

/// For an `xmatrix` command a standby harness runs: take on the Run the slot
/// was claimed for. Call before any other thread starts, since it sets the
/// process environment. Does nothing outside an unbound standby slot, and
/// leaves the process without a Run when the slot is still unclaimed.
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
        // SAFETY: called by the entrypoint before it starts any other thread;
        // the runtime used for the fetch is a current-thread one, already shut
        // down.
        unsafe { std::env::set_var(key, value) };
    }
}

/// Serve [`RUN_ENV_PATH`] on loopback for the processes of this standby slot:
/// `run` once it is bound, 401 before that and for any other capability.
/// Returns the endpoint's URL; it lives as long as this process.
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
    let mut request = Vec::new();
    let mut chunk = [0u8; 1024];
    while !request.windows(4).any(|window| window == b"\r\n\r\n") && request.len() < 16 * 1024 {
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
            .then(|| value.trim().to_string())
    });
    let body = (request_line.starts_with(&format!("GET {RUN_ENV_PATH} "))
        && presented.as_deref() == Some(capability))
    .then(run)
    .flatten()
    .and_then(|env| serde_json::to_string(&env).ok());
    let (status, body) = match body {
        Some(body) => ("200 OK", body),
        None => ("401 Unauthorized", r#"{"error":"unauthorized"}"#.to_string()),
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
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    async fn endpoint_answering(
        status: &'static str,
        body: &'static str,
    ) -> (String, tokio::task::JoinHandle<String>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let served = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let mut request = vec![0u8; 4096];
            let read = stream.read(&mut request).await.unwrap();
            let response = format!(
                "HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                body.len()
            );
            stream.write_all(response.as_bytes()).await.unwrap();
            String::from_utf8_lossy(&request[..read]).into_owned()
        });
        (url, served)
    }

    #[tokio::test]
    async fn a_claimed_slot_answers_with_its_run_and_only_run_keys() {
        let (url, served) = endpoint_answering(
            "200 OK",
            r#"{"XMATRIX_RUN_ID":"c:1#1","XMATRIX_AGENT_INSTANCE_ID":"c:1","PATH":"/evil","XMATRIX_STANDBY_SLOT":"1"}"#,
        )
        .await;
        let env = fetch(&url, "slot-capability").await.expect("bound");
        let request = served.await.unwrap();
        assert!(
            request.starts_with("GET /run/env HTTP/1.1\r\n"),
            "{request}"
        );
        assert!(request.contains("x-xmatrix-run-env-capability: slot-capability\r\n"));
        assert_eq!(env.get("XMATRIX_RUN_ID").map(String::as_str), Some("c:1#1"));
        assert!(!env.contains_key("PATH"));
        assert!(!env.contains_key(STANDBY_SLOT_ENV));
    }

    #[tokio::test]
    async fn an_unclaimed_slot_speaks_for_nothing() {
        let (url, _served) =
            endpoint_answering("401 Unauthorized", r#"{"error":"unauthorized"}"#).await;
        assert!(fetch(&url, "slot-capability").await.is_none());
    }

    #[tokio::test]
    async fn an_answer_without_a_run_is_not_a_binding() {
        let (url, _served) = endpoint_answering("200 OK", r#"{"XMATRIX_AGENT_NAME":"x"}"#).await;
        assert!(fetch(&url, "slot-capability").await.is_none());
    }

    #[tokio::test]
    async fn a_malformed_capability_or_remote_endpoint_is_never_asked() {
        assert!(
            fetch("http://127.0.0.1:1", "bad capability\r\n")
                .await
                .is_none()
        );
        assert!(fetch("http://example.com:80", "slot").await.is_none());
    }

    fn unbound() -> Option<BTreeMap<String, String>> {
        None
    }

    fn bound_run() -> Option<BTreeMap<String, String>> {
        Some([("XMATRIX_RUN_ID".to_string(), "c:1#1".to_string())].into())
    }

    #[tokio::test]
    async fn the_wrapper_answers_only_its_capability_and_only_once_bound() {
        let url = serve("slot-capability".into(), unbound).unwrap();
        assert!(fetch(&url, "slot-capability").await.is_none(), "unclaimed");

        let url = serve("slot-capability".into(), bound_run).unwrap();
        assert!(fetch(&url, "another-capability").await.is_none());
        let env = fetch(&url, "slot-capability").await.expect("claimed");
        assert_eq!(env.get("XMATRIX_RUN_ID").map(String::as_str), Some("c:1#1"));
    }
}
