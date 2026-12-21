//! Run the real login and desktop session import commands with an isolated Hub and local supervisor.
//! The retired supervisor keeps its control endpoint but has no broker.
//! Only a restart after Hub rejoin makes a session reload possible.
mod support;

use serde_json::json;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::Path;
use std::process::{Command, Output, Stdio};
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

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Case {
    Login,
    Disabled,
    Starting,
    OtherMachine,
    ChangedOwner,
}

fn serve(case: Case, listener: TcpListener, root: &Path, url: &str) -> Vec<&'static str> {
    let mut calls = Vec::new();
    let mut local = String::new();
    let publish_broker = || {
        std::fs::write(
            root.join("daemon-auth-broker.json"),
            json!({"url":url,"updatedAt":"2","sessionReloadCapability":"fixture"}).to_string(),
        )
        .unwrap();
    };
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
            p if p.ends_with("/name") => {
                local = p.rsplit('/').nth(1).unwrap().to_owned();
                json!({"name":"Laptop","machineId":local})
            }
            "/api/machine-daemons" => {
                calls.push("directory");
                if case == Case::OtherMachine { local = "other".into(); }
                json!({"daemons":[{
                    "id":"test","userId":"owner","machineId":local,"name":"Laptop",
                    "email":"test@example.test","status":"offline","metadata":{},
                    "connectedAt":"1","lastSeenAt":"1"
                }]})
            }
            "/auth/session/owner" => {
                calls.push("owner");
                let id = if case == Case::ChangedOwner { "someone-else" } else { "owner" };
                json!({"userId":id,"activeRuns":0})
            }
            p if p.ends_with("/rejoin") => {
                calls.push("rejoin");
                json!({"machineId":p.rsplit('/').nth(1).unwrap(),"rejoined":true})
            }
            "/daemon/status" if case == Case::Starting => {
                publish_broker();
                json!({"schemaVersion":1,"generation":GENERATION,"hubUrl":url,"updatedAt":"1","lifecycle":"starting"})
            }
            "/daemon/status" => json!({
                "schemaVersion":1,"generation":GENERATION,"hubUrl":url,"updatedAt":"1",
                "lifecycle":if calls.contains(&"restart") { "ready" } else { "disabled" }
            }),
            "/daemon/restart" if matches!(calls.as_slice(), ["rejoin"] | ["directory"]) => {
                calls.push("restart");
                publish_broker();
                json!({"lifecycle":"starting"})
            }
            "/auth/session/reload" => {
                calls.push("reload");
                json!({"reloaded":true})
            }
            // A stamped beta checks consent at sign-in before rejoining.
            // This read is independent of the supervisor call sequence.
            "/api/me/diagnostics"
            | "/api/me/diagnostics?build=beta"
            | "/api/me/diagnostics?build=stable" => json!({
                "accountRegime":"consent-required",
                "requestRegime":"consent-required",
                "choice":"opted-out"
            }),
            p if p.ends_with("/machine") => json!({}),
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

fn exercise(case: Case, run: impl FnOnce(Command, &Path, &str) -> Output) -> Vec<&'static str> {
    let root = std::env::temp_dir().join(format!("xm-rejoin-{case:?}-{}", std::process::id()));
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
        let server = scope.spawn(|| serve(case, listener, &root, &url));
        let mut cli = support::standalone_cli();
        cli.env("HOME", &root)
            .env("XMATRIX_CONFIG_DIR", &root)
            .env("XMATRIX_HUB_URL", &url)
            .env("NO_PROXY", "127.0.0.1");
        // A failed assertion in the child driver must still stop the listener.
        let result =
            std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| run(cli, &root, &url)));
        drop(TcpStream::connect(addr).unwrap());
        (
            result.unwrap_or_else(|panic| std::panic::resume_unwind(panic)),
            server.join().unwrap(),
        )
    });
    std::fs::remove_dir_all(root).unwrap();
    assert_eq!(
        result.status.success(),
        !matches!(case, Case::OtherMachine | Case::ChangedOwner),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    calls
}

#[test]
fn login_wakes_a_removed_computer_before_waiting_for_its_session() {
    let calls = exercise(Case::Login, |mut cli, _, url| {
        cli.args(["login", "--connect", "fixture", "--hub-url", url])
            .output()
            .unwrap()
    });
    assert_eq!(calls, ["rejoin", "restart", "reload"]);
}

#[test]
fn desktop_import_recovers_when_the_hub_already_rejoined_but_the_supervisor_is_disabled() {
    for (case, expected) in [
        (
            Case::Disabled,
            &["directory", "restart", "owner", "reload"][..],
        ),
        (Case::Starting, &["owner", "reload"]),
        (Case::OtherMachine, &["directory"]),
        (Case::ChangedOwner, &["directory", "restart", "owner"]),
    ] {
        let calls = exercise(case, |mut cli, root, url| {
            cli.args(["session", "import", "--stdin", "--json", "--hub-url", url])
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());
            let mut import = |token: &str, setup: bool| {
                let mut child = cli.spawn().unwrap();
                let payload = json!({
                    "hubUrl":url,"token":token,"setupMachine":setup,
                    "user":{"id":"owner","email":"test@example.test"}
                });
                writeln!(child.stdin.take().unwrap(), "{payload}").unwrap();
                child.wait_with_output().unwrap()
            };
            let original = import("original", true);
            assert!(original.status.success());
            let session = xmatrix_cli_core::config::session_path_for_hub(url);
            let session = root.join("sessions").join(session.file_name().unwrap());
            let before = std::fs::read(&session).unwrap();
            let lock = std::fs::File::create(root.join("daemon.lock")).unwrap();
            lock.try_lock().unwrap();
            assert!(!import("background", false).status.success());
            let result = import("foreground", true);
            if matches!(case, Case::OtherMachine | Case::ChangedOwner) {
                assert!(!result.status.success());
                assert_eq!(std::fs::read(session).unwrap(), before);
            } else if result.status.success() {
                let report: serde_json::Value = serde_json::from_slice(&result.stdout).unwrap();
                assert_eq!(report["daemon"], "reloaded");
            }
            result
        });
        assert_eq!(calls, expected, "{case:?}");
    }
}
