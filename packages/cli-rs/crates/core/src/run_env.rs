//! The Run a standby process serves.
//!
//! A standby harness is started before any Run exists, so the environment it
//! and its tools inherit carries no Run identity: only a daemon broker URL, a
//! slot capability and [`STANDBY_SLOT_ENV`]. When a launch claims the slot,
//! the daemon registers the Run under that capability, and from then on the
//! broker answers [`RUN_ENV_PATH`] with the Run's identity environment. Before
//! that the capability is unknown to the broker and speaks for nothing.
//!
//! Two kinds of process read it:
//! - every `xmatrix` command a standby harness runs fetches it once at startup,
//!   while the process is still single-threaded, and sets it into its own
//!   environment ([`adopt_standby_run_env`]);
//! - the long-lived standby wrapper receives it when it is claimed and keeps it
//!   in [`install`]'s overlay, which [`var`] and [`var_os`] read before the
//!   process environment.

use std::collections::BTreeMap;
use std::ffi::OsString;
use std::sync::OnceLock;
use std::time::Duration;

/// Set on a standby slot's processes: their Run identity comes from the broker.
pub const STANDBY_SLOT_ENV: &str = "XMATRIX_STANDBY_SLOT";
/// The broker path that answers a bound slot capability with its Run's
/// identity environment.
pub const RUN_ENV_PATH: &str = "/run/env";
/// The header carrying the slot capability, as the token path accepts it.
pub const RUN_ENV_CAPABILITY_HEADER: &str = "x-xmatrix-auth-capability";

const DAEMON_AUTH_URL_ENV: &str = "XMATRIX_DAEMON_AUTH_URL";
const DAEMON_AUTH_CAPABILITY_ENV: &str = "XMATRIX_DAEMON_AUTH_CAPABILITY";
const RUN_ID_ENV: &str = "XMATRIX_RUN_ID";
const RESPONSE_LIMIT: u64 = 256 * 1024;

static BOUND: OnceLock<BTreeMap<String, String>> = OnceLock::new();

/// Keep the Run this process now serves. Only `XMATRIX_*` keys are kept, and
/// only the first binding counts: a process serves one Run.
pub fn install(env: BTreeMap<String, String>) -> bool {
    BOUND.set(only_run_keys(env)).is_ok()
}

/// The Run this process was bound to after it started, if any.
pub fn bound() -> Option<&'static BTreeMap<String, String>> {
    BOUND.get()
}

/// `std::env::var`, preferring the Run this process was bound to.
pub fn var(key: &str) -> Result<String, std::env::VarError> {
    match BOUND.get().and_then(|bound| bound.get(key)) {
        Some(value) => Ok(value.clone()),
        None => std::env::var(key),
    }
}

/// `std::env::var_os`, preferring the Run this process was bound to.
pub fn var_os(key: &str) -> Option<OsString> {
    match BOUND.get().and_then(|bound| bound.get(key)) {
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
/// with a slot capability and no Run.
pub fn awaits_standby_run() -> bool {
    std::env::var_os(STANDBY_SLOT_ENV).is_some_and(|value| !value.is_empty())
        && std::env::var_os(RUN_ID_ENV).is_none_or(|value| value.is_empty())
}

/// Ask the broker at `broker_url` which Run `capability` speaks for. `None`
/// while the slot is unclaimed, or when the broker cannot be reached.
pub async fn fetch(broker_url: &str, capability: &str) -> Option<BTreeMap<String, String>> {
    if capability.is_empty()
        || capability.len() > 256
        || !capability
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
    {
        return None;
    }
    let url = crate::daemon_host::normalize_loopback_control_url(broker_url)?;
    let address = url.strip_prefix("http://")?;
    let request = format!(
        "GET {RUN_ENV_PATH} HTTP/1.1\r\nhost: {address}\r\n{RUN_ENV_CAPABILITY_HEADER}: {capability}\r\nconnection: close\r\n\r\n"
    );
    let response = crate::daemon_host::send_loopback_http(
        address,
        request.as_bytes(),
        b"",
        Duration::from_secs(5),
        Some(RESPONSE_LIMIT),
    )
    .await?;
    let response = String::from_utf8_lossy(&response);
    let status = crate::daemon_host::http_response_status(&response)?;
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
        std::env::var(DAEMON_AUTH_URL_ENV),
        std::env::var(DAEMON_AUTH_CAPABILITY_ENV),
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

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    async fn broker_answering(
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
        let (url, served) = broker_answering(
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
        assert!(request.contains("x-xmatrix-auth-capability: slot-capability\r\n"));
        assert_eq!(env.get("XMATRIX_RUN_ID").map(String::as_str), Some("c:1#1"));
        assert!(!env.contains_key("PATH"));
        assert!(!env.contains_key(STANDBY_SLOT_ENV));
    }

    #[tokio::test]
    async fn an_unclaimed_slot_speaks_for_nothing() {
        let (url, _served) =
            broker_answering("401 Unauthorized", r#"{"error":"unauthorized"}"#).await;
        assert!(fetch(&url, "slot-capability").await.is_none());
    }

    #[tokio::test]
    async fn an_answer_without_a_run_is_not_a_binding() {
        let (url, _served) = broker_answering("200 OK", r#"{"XMATRIX_AGENT_NAME":"x"}"#).await;
        assert!(fetch(&url, "slot-capability").await.is_none());
    }

    #[tokio::test]
    async fn a_malformed_capability_or_remote_broker_is_never_asked() {
        assert!(
            fetch("http://127.0.0.1:1", "bad capability\r\n")
                .await
                .is_none()
        );
        assert!(fetch("http://example.com:80", "slot").await.is_none());
    }
}
