//! Runs real login and desktop session import against an isolated Hub and local supervisor.
mod support;

use serde_json::json;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::Path;
use std::process::{Command, Output, Stdio};
use std::time::Duration;
use xmatrix_cli_core::daemon_control::{
    DAEMON_CONTROL_SCHEMA_VERSION, DaemonControlState, persist_control_state,
};

const GENERATION: &str = "00000000-0000-0000-0000-000000000101";

fn request(socket: &TcpStream) -> (String, String, Vec<u8>) {
    socket
        .set_read_timeout(Some(Duration::from_secs(5)))
        .unwrap();
    let mut reader = BufReader::new(socket);
    let mut line = String::new();
    reader.read_line(&mut line).unwrap();
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap().to_owned();
    let path = parts.next().unwrap().replace("%3A", ":");
    let mut size = 0;
    while {
        line.clear();
        assert_ne!(reader.read_line(&mut line).unwrap(), 0);
        !line.trim().is_empty()
    } {
        if let Some(v) = line.to_ascii_lowercase().strip_prefix("content-length:") {
            size = v.trim().parse().unwrap();
        }
    }
    let mut body = vec![0; size];
    reader.read_exact(&mut body).unwrap();
    (method, path, body)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Case {
    Login,
    Disabled,
    Starting,
    NeedsName,
    RealDaemon,
    OtherMachine,
    ChangedOwner,
}

fn serve(case: Case, listener: TcpListener, root: &Path, url: &str) -> Vec<&'static str> {
    let mut starting = true;
    let (mut calls, mut local) = (Vec::new(), String::new());
    let publish_broker = || {
        let data = json!({"url": url, "updatedAt": "2", "sessionReloadCapability": "fixture"});
        fs::write(root.join("daemon-auth-broker.json"), data.to_string()).unwrap();
    };
    for stream in listener.incoming() {
        let mut stream = stream.unwrap();
        if stream.peek(&mut [0; 1]).unwrap() == 0 {
            break;
        }
        let (method, path, payload) = request(&stream);
        let body = match path.as_str() {
            "/api/auth/cli/exchange-session" => {
                calls.push("exchange");
                json!({"user":{"id":"owner","email":"test@example.test"},"token":"daemon","refreshToken":"refresh","hubUrl":url,"relayUrl":url})
            }
            p if p.ends_with("/sign-out") => {
                calls.push("signout");
                json!({"ok":true})
            }
            "/api/auth/cli/device/start" => json!({"deviceCode": "fixture", "userCode": "test", "verificationUriComplete": url, "expiresIn": 5, "interval": 1}),
            "/api/auth/cli/device/token" => json!({"status": "approved", "user": {"id": "owner", "email": "test@example.test"}, "token": "fixture", "hubUrl": url}),
            p if p.ends_with("/name") => {
                let initial = local.is_empty();
                local = p.rsplit('/').nth(1).unwrap().to_owned();
                if case == Case::RealDaemon || (case == Case::NeedsName && !initial && !calls.contains(&"named")) {
                    if method == "POST" {
                        let name = serde_json::from_slice::<serde_json::Value>(&payload).unwrap()["name"].clone();
                        assert_eq!(name, xmatrix_cli_core::auth::local_hostname());
                        calls.push("named");
                        json!({"name": name, "machineId": local})
                    } else {
                        calls.push("missing");
                        json!({"name": null, "machineId": local})
                    }
                } else {
                    json!({"name": "Laptop", "machineId": local})
                }
            }
            "/api/machine-daemons" => {
                calls.push("directory");
                if case == Case::OtherMachine {
                    local = "other".into();
                }
                json!({"daemons": [{"id": "test", "userId": "owner", "machineId": local, "name": "Laptop", "email": "test@example.test", "status": "offline", "metadata": {}, "connectedAt": "1", "lastSeenAt": "1"}]})
            }
            "/auth/session/owner" => {
                calls.push("owner");
                let id = if case == Case::ChangedOwner { "someone-else" } else { "owner" };
                json!({"userId": id, "activeRuns": 0})
            }
            p if p.ends_with("/rejoin") => {
                calls.push("rejoin");
                json!({"machineId": p.rsplit('/').nth(1).unwrap(), "rejoined": true})
            }
            "/daemon/status" => {
                let lc = if case == Case::Starting {
                    publish_broker();
                    "starting"
                } else if case == Case::NeedsName && starting {
                    starting = false;
                    "starting"
                } else if case == Case::NeedsName && !calls.contains(&"restart") {
                    "machine-name-required"
                } else if calls.contains(&"restart") {
                    "ready"
                } else {
                    "disabled"
                };
                json!({"schemaVersion": 1, "generation": GENERATION, "hubUrl": url, "updatedAt": "1", "lifecycle": lc})
            }
            "/daemon/restart" if matches!(calls.as_slice(), ["rejoin"] | ["directory"] | ["missing", "named"]) => {
                if case == Case::NeedsName {
                    assert_eq!(serde_json::from_slice::<serde_json::Value>(&payload).unwrap(), json!({"onlyIfNameRequired":true}));
                }
                calls.push("restart");
                publish_broker();
                json!({"lifecycle": "starting"})
            }
            "/auth/session/reload" => {
                calls.push("reload");
                json!({"reloaded": true})
            }
            p if p.starts_with("/api/me/diagnostics") => {
                json!({"accountRegime": "consent-required", "requestRegime": "consent-required", "choice": "opted-out"})
            }
            p if p.ends_with("/machine") => json!({}),
            _ => {
                calls.push("unexpected");
                json!({})
            }
        }
        .to_string();
        write!(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        )
        .unwrap();
    }
    calls
}

fn exercise(case: Case, run: impl FnOnce(Command, &Path, &str) -> Output) -> Vec<&'static str> {
    let dir = support::TempDir::new(&format!("rejoin-{case:?}"));
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = listener.local_addr().unwrap();
    let url = format!("http://{addr}");
    if case != Case::RealDaemon {
        persist_control_state(
            dir.path(),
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
    }
    let (result, calls) = std::thread::scope(|scope| {
        let server = scope.spawn(|| serve(case, listener, dir.path(), &url));
        let mut cli = support::standalone_cli();
        cli.env("HOME", dir.path())
            .env("XMATRIX_CONFIG_DIR", dir.path())
            .envs([("XMATRIX_HUB_URL", url.as_str()), ("NO_PROXY", "127.0.0.1")]);
        let res =
            std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| run(cli, dir.path(), &url)));
        drop(TcpStream::connect(addr).unwrap());
        (
            res.unwrap_or_else(|p| std::panic::resume_unwind(p)),
            server.join().unwrap(),
        )
    });
    assert_eq!(
        result.status.success(),
        !matches!(case, Case::OtherMachine | Case::ChangedOwner),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    calls
}

#[test]
fn login_and_desktop_import_rejoin_and_restart_contracts() {
    let calls = exercise(Case::Login, |mut cli, _, url| {
        cli.args(["login", "--connect", "fixture", "--hub-url", url])
            .output()
            .unwrap()
    });
    assert_eq!(calls, ["rejoin", "restart", "reload"]);

    for (case, expected) in [
        (
            Case::Disabled,
            &["directory", "restart", "owner", "reload"][..],
        ),
        (Case::Starting, &["owner", "reload"]),
        (
            Case::NeedsName,
            &["missing", "named", "restart", "owner", "reload"],
        ),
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
                let payload = json!({"hubUrl": url, "token": token, "setupMachine": setup, "user": {"id": "owner", "email": "test@example.test"}});
                writeln!(child.stdin.take().unwrap(), "{payload}").unwrap();
                child.wait_with_output().unwrap()
            };
            assert!(import("original", true).status.success());
            let name = xmatrix_cli_core::config::session_path_for_hub(url)
                .file_name()
                .unwrap()
                .to_owned();
            let session = root.join("sessions").join(name);
            let before = fs::read(&session).unwrap();
            let lock = fs::File::create(root.join("daemon.lock")).unwrap();
            lock.try_lock().unwrap();
            assert!(!import("background", false).status.success());
            let result = import("foreground", true);
            if matches!(case, Case::OtherMachine | Case::ChangedOwner) {
                assert!(!result.status.success() && fs::read(session).unwrap() == before);
            } else if result.status.success() {
                let report: serde_json::Value = serde_json::from_slice(&result.stdout).unwrap();
                assert_eq!(report["daemon"], "reloaded");
            }
            result
        });
        assert_eq!(calls, expected, "{case:?}");
    }
}

#[test]
fn missing_name_parks_supervisor_and_closes_the_one_session() {
    struct Daemon(std::process::Child);
    impl Drop for Daemon {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }

    let calls = exercise(Case::RealDaemon, |mut cli, root, url| {
        let mut import = support::standalone_cli()
            .env("HOME", root)
            .env("XMATRIX_CONFIG_DIR", root)
            .args(["session", "import", "--stdin", "--json", "--hub-url", url])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .spawn()
            .unwrap();
        let login = json!({"hubUrl":url,"token":"fixture","user":{"id":"owner","email":"test@example.test"}});
        writeln!(import.stdin.take().unwrap(), "{login}").unwrap();
        assert!(import.wait().unwrap().success());
        let mut daemon = Daemon(
            cli.env("XMATRIX_SKIP_DAEMON_SELF_UPDATE", "1")
                .arg("daemon")
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .unwrap(),
        );
        let deadline = std::time::Instant::now() + Duration::from_secs(10);
        loop {
            assert!(daemon.0.try_wait().unwrap().is_none());
            let state = fs::read(root.join("daemon-ready.json"))
                .ok()
                .and_then(|data| serde_json::from_slice::<serde_json::Value>(&data).ok());
            if state
                .as_ref()
                .is_some_and(|s| s["state"] == "machine-name-required")
            {
                break;
            }
            assert!(
                std::time::Instant::now() < deadline,
                "daemon did not wait for naming"
            );
            std::thread::sleep(Duration::from_millis(50));
        }
        let doctor = cli.arg("doctor").stdout(Stdio::piped()).output().unwrap();
        assert!(String::from_utf8_lossy(&doctor.stdout).contains("login --machine-name"));
        doctor
    });
    // The background import checks once without assigning a name. Only
    // the daemon exchanges a session and closes it before waiting.
    assert_eq!(calls, ["missing", "exchange", "missing", "signout"]);
}
