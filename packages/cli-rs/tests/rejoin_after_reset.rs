//! Run the real login command with an isolated Hub and local supervisor.
//! The retired supervisor keeps its control endpoint but has no broker.
//! Only a restart after Hub rejoin makes a session reload possible.
mod support;

use serde_json::json;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::Path;
use std::time::Duration;
use xmatrix_cli_core::daemon_control::{
    DAEMON_CONTROL_SCHEMA_VERSION, DaemonControlState, persist_control_state,
};

const GENERATION: &str = "00000000-0000-0000-0000-000000000101";

fn request_path(socket: &TcpStream) -> String {
    socket
        .set_read_timeout(Some(Duration::from_secs(5)))
        .unwrap();
    let mut reader = BufReader::new(socket);
    let mut header = String::new();
    reader.read_line(&mut header).unwrap();
    let path = header.split_whitespace().nth(1).unwrap().to_owned();
    let mut size = 0;
    loop {
        header.clear();
        assert_ne!(reader.read_line(&mut header).unwrap(), 0);
        if header.trim().is_empty() {
            break;
        }
        if let Some(value) = header.to_ascii_lowercase().strip_prefix("content-length:") {
            size = value.trim().parse().unwrap();
        }
    }
    reader.read_exact(&mut vec![0; size]).unwrap();
    path
}

fn serve(listener: TcpListener, root: &Path, url: &str) -> Vec<&'static str> {
    let mut calls = Vec::new();
    for stream in listener.incoming() {
        let mut stream = stream.unwrap();
        let mut byte = [0; 1];
        if stream.peek(&mut byte).unwrap() == 0 {
            break;
        }
        let path = request_path(&stream).replace("%3A", ":");
        let body = match path.as_str() {
            "/api/auth/cli/device/start" => json!({
                "deviceCode":"fixture","userCode":"test","verificationUriComplete":url,
                "expiresIn":5,"interval":1
            }),
            "/api/auth/cli/device/token" => json!({
                "status":"approved","user":{"id":"owner","email":"test@example.test"},
                "token":"fixture","hubUrl":url
            }),
            p if p.ends_with("/name") => json!({
                "name":"Laptop","machineId":p.rsplit('/').nth(1).unwrap()
            }),
            p if p.ends_with("/rejoin") => {
                calls.push("rejoin");
                json!({"machineId":p.rsplit('/').nth(1).unwrap(),"rejoined":true})
            }
            "/daemon/status" => json!({
                "schemaVersion":1,"generation":GENERATION,"hubUrl":url,"updatedAt":"1",
                "lifecycle":if calls.contains(&"restart") { "ready" } else { "disabled" }
            }),
            "/daemon/restart" if calls.as_slice() == ["rejoin"] => {
                calls.push("restart");
                std::fs::write(
                    root.join("daemon-auth-broker.json"),
                    json!({
                        "url":url,"updatedAt":"2","sessionReloadCapability":"fixture"
                    })
                    .to_string(),
                )
                .unwrap();
                json!({"lifecycle":"starting"})
            }
            "/auth/session/reload" => {
                calls.push("reload");
                json!({"reloaded":true})
            }
            p if p.ends_with("/diagnostics") || p.ends_with("/machine") => json!({}),
            _ => {
                // In particular, never return an empty fleet to a second start attempt.
                calls.push("unexpected");
                json!({})
            }
        }
        .to_string();
        write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).unwrap();
    }
    calls
}

#[test]
fn login_wakes_a_removed_computer_before_waiting_for_its_session() {
    let root = std::env::temp_dir().join(format!("xm-rejoin-{}", std::process::id()));
    std::fs::create_dir(&root).unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = listener.local_addr().unwrap();
    let url = format!("http://{addr}");
    persist_control_state(
        &root,
        &DaemonControlState {
            schema_version: DAEMON_CONTROL_SCHEMA_VERSION,
            generation: GENERATION.into(),
            pid: std::process::id(),
            url: url.clone(),
            capability: "x".repeat(32),
            updated_at: "1".into(),
        },
    )
    .unwrap();
    let (result, calls) = std::thread::scope(|scope| {
        let server = scope.spawn(|| serve(listener, &root, &url));
        let result = support::standalone_cli()
            .args(["login", "--connect", "fixture", "--hub-url", &url])
            .env("HOME", &root)
            .env("XMATRIX_CONFIG_DIR", &root)
            .env("XMATRIX_HUB_URL", &url)
            .env("NO_PROXY", "127.0.0.1")
            .output();
        drop(TcpStream::connect(addr).unwrap());
        (result.unwrap(), server.join().unwrap())
    });
    std::fs::remove_dir_all(root).unwrap();
    assert_eq!(calls, ["rejoin", "restart", "reload"]);
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
}
