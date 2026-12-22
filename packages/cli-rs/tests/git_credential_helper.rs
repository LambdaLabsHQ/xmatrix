//! Drives real `git credential fill` against the shipped helper binary and a loopback broker.

use std::io::{Read as _, Write as _};
use std::net::TcpListener;
use std::process::{Command, Stdio};
use std::time::Duration;

fn start_fake_broker(
    body: &'static str,
    status: &'static str,
) -> (String, std::sync::mpsc::Receiver<String>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let mut stream = stream;
            let mut buf = [0_u8; 4096];
            let n = stream.read(&mut buf).unwrap_or(0);
            let _ = tx.send(String::from_utf8_lossy(&buf[..n]).into_owned());
            let _ = write!(
                stream,
                "HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                body.len()
            );
        }
    });
    (url, rx)
}

fn fill_git_credential(
    broker_url: &str,
    cap: Option<&str>,
    use_http_path: bool,
    req: &str,
) -> String {
    let helper = xmatrix_cli_core::git_credential::git_credential_helper_command(
        std::path::Path::new(env!("CARGO_BIN_EXE_xmatrix")),
    );
    let mut cmd = Command::new("git");
    cmd.args([
        "-c",
        "credential.helper=",
        "-c",
        &format!("credential.helper=!{helper}"),
    ]);
    if use_http_path {
        cmd.args(["-c", "credential.useHttpPath=true"]);
    }
    if let Some(cap) = cap {
        cmd.env("XMATRIX_GIT_CREDENTIAL_CAPABILITY", cap);
    } else {
        cmd.env_remove("XMATRIX_GIT_CREDENTIAL_CAPABILITY");
    }
    let mut child = cmd
        .args(["credential", "fill"])
        .envs([
            ("XMATRIX_DAEMON_AUTH_URL", broker_url),
            ("GIT_TERMINAL_PROMPT", "0"),
            ("GIT_ASKPASS", "true"),
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .as_mut()
        .unwrap()
        .write_all(req.as_bytes())
        .unwrap();
    String::from_utf8_lossy(&child.wait_with_output().unwrap().stdout).into_owned()
}

#[test]
fn git_credential_helper_fills_authorized_tokens_and_declines_unauthorized_requests() {
    let mut git = Command::new("git");
    if !git
        .arg("--version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
    {
        return;
    }
    let repo_req = "protocol=https\nhost=github.com\npath=LambdaLabsHQ/xmatrix.git\n\n";

    let (url, rx) = start_fake_broker(r#"{"token":"ghs_end_to_end"}"#, "200 OK");
    let filled = fill_git_credential(&url, Some("cap-test"), true, repo_req);
    assert!(
        filled.contains("username=x-access-token") && filled.contains("password=ghs_end_to_end")
    );
    let asked = rx
        .recv_timeout(Duration::from_secs(10))
        .expect("broker request");
    assert!(asked.contains(r#"{"repository":"LambdaLabsHQ/xmatrix"}"#));
    assert!(
        asked
            .to_ascii_lowercase()
            .contains("x-xmatrix-git-credential-capability: cap-test")
    );

    let deny = |body, status, cap, use_http_path, req: Option<&str>, silent| {
        let (url, rx) = start_fake_broker(body, status);
        assert!(
            !fill_git_credential(&url, cap, use_http_path, req.unwrap_or(repo_req))
                .contains("password=ghs")
        );
        if silent {
            assert!(rx.recv_timeout(Duration::from_millis(500)).is_err());
        }
    };
    let other = Some("protocol=https\nhost=github.com\npath=OtherOrg/secrets.git\n\n");
    deny(
        r#"{"error":"forbidden"}"#,
        "403 Forbidden",
        Some("cap-test"),
        true,
        other,
        false,
    );
    deny(
        r#"{"token":"ghs_should_not_be_used"}"#,
        "200 OK",
        None,
        true,
        None,
        true,
    );
    deny(
        r#"{"token":"ghs_should_not_be_used"}"#,
        "200 OK",
        Some("cap-test"),
        false,
        None,
        true,
    );
}
