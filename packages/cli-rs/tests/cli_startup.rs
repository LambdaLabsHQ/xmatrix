mod support;

use std::fs;
use std::path::Path;
use std::process::Command;

fn run_in_dir(dir: &Path, args: &[&str]) -> (String, String) {
    let out = support::standalone_cli()
        .args(args)
        .env("XMATRIX_CONFIG_DIR", dir)
        .output()
        .unwrap();
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    (
        String::from_utf8(out.stdout).unwrap(),
        String::from_utf8(out.stderr).unwrap(),
    )
}

#[test]
fn cli_help_and_daemon_wake_metrics_output() {
    let out = support::standalone_cli()
        .envs([("NO_COLOR", "1"), ("CLICOLOR", "0")])
        .env_remove("CLICOLOR_FORCE")
        .env_remove("FORCE_COLOR")
        .arg("--help")
        .output()
        .unwrap();
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    let stdout = String::from_utf8_lossy(&out.stdout);
    assert!(
        stdout.contains("Usage:") && stdout.contains("xmatrix"),
        "{stdout}"
    );

    let dir = support::TempDir::new("daemon-output");
    assert!(
        run_in_dir(dir.path(), &["daemon", "wake-metrics"])
            .0
            .contains("Environment:")
    );
    let json_out = run_in_dir(dir.path(), &["daemon", "wake-metrics", "--json"]).0;
    assert!(
        serde_json::from_str::<serde_json::Value>(&json_out)
            .unwrap()
            .is_object()
    );
}

#[test]
fn config_redacts_credentials_without_mutating_storage() {
    let dir = support::TempDir::new("config-diagnostics");
    let sessions = dir.path().join("sessions");
    fs::create_dir_all(&sessions).unwrap();
    let session = serde_json::json!({
        "token": "test-private-access-token", "refreshToken": "test-private-refresh-token",
        "user": {"id": "test-user", "email": "person@example.test", "name": "Test Person"},
        "hubUrl": "https://xmatrix-hub.xmatrix.sh", "relayUrl": "wss://xmatrix-hub.xmatrix.sh/ws/humans",
        "updatedAt": "1", "expiresAt": "9999999999"
    });
    let path = sessions.join("production.json");
    let stored = serde_json::to_vec(&session).unwrap();
    fs::write(&path, &stored).unwrap();
    for key in [
        None,
        Some("token"),
        Some("refreshToken"),
        Some("hubUrl"),
        Some("missing"),
    ] {
        let args: Vec<&str> = std::iter::once("config").chain(key).collect();
        let (stdout, stderr) = run_in_dir(dir.path(), &args);
        for secret in ["test-private-access-token", "test-private-refresh-token"] {
            assert!(!stdout.contains(secret) && !stderr.contains(secret));
        }
        match key {
            None => {
                let v: serde_json::Value = serde_json::from_str(&stdout).unwrap();
                assert_eq!(v["token"], "[redacted]");
                assert_eq!(v["refreshToken"], "[redacted]");
                assert_eq!(v["user"], session["user"]);
                assert_eq!(v["hubUrl"], session["hubUrl"]);
            }
            Some("token" | "refreshToken") => assert_eq!(stdout.trim(), "\"[redacted]\""),
            Some("hubUrl") => assert_eq!(stdout.trim(), "\"https://xmatrix-hub.xmatrix.sh\""),
            _ => assert!(stdout.contains("not found")),
        }
        assert_eq!(fs::read(&path).unwrap(), stored);
    }
}

#[test]
fn agent_setup_refuses_before_hub_admission_or_installation() {
    let dir = support::TempDir::new("agent-setup");
    let sentinel = dir.path().join("untouched");
    fs::write(&sentinel, "existing installation").unwrap();
    for flag in ["XMATRIX_AGENT_SESSION", "XMATRIX_HEADLESS"] {
        for args in [
            &["setup", "daemon"][..],
            &["setup", "install", "--daemon"][..],
        ] {
            let out = Command::new(env!("CARGO_BIN_EXE_xmatrix"))
                .args(args)
                .env_remove("XMATRIX_AGENT_SESSION")
                .env_remove("XMATRIX_HEADLESS")
                .envs([(flag, "1"), ("XMATRIX_HUB_URL", "not-a-hub")])
                .env("XMATRIX_CONFIG_DIR", dir.path())
                .output()
                .unwrap();
            let err = String::from_utf8_lossy(&out.stderr);
            assert!(
                !out.status.success()
                    && err.contains("Agent runs cannot configure the installation daemon host")
            );
            assert_eq!(
                fs::read_to_string(&sentinel).unwrap(),
                "existing installation"
            );
            assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
        }
    }
}

#[test]
#[cfg(unix)]
fn star_refuses_without_a_person_and_never_reaches_the_github_cli() {
    use std::os::unix::fs::PermissionsExt;

    let dir = support::TempDir::new("star-needs-a-person");
    let called = dir.path().join("gh-was-called");
    let gh = dir.path().join("gh");
    fs::write(&gh, format!("#!/bin/sh\ntouch '{}'\n", called.display())).unwrap();
    fs::set_permissions(&gh, fs::Permissions::from_mode(0o755)).unwrap();

    let out = Command::new(env!("CARGO_BIN_EXE_xmatrix"))
        .arg("star")
        .env("PATH", dir.path())
        .env("HOME", dir.path())
        .stdin(std::process::Stdio::null())
        .output()
        .unwrap();
    let stderr = String::from_utf8_lossy(&out.stderr);
    assert!(!out.status.success(), "{stderr}");
    assert!(
        stderr.contains("interactive terminal") || stderr.contains("Agent runs cannot star"),
        "{stderr}"
    );
    assert!(
        !called.exists(),
        "xmatrix star reached gh without a person at a terminal"
    );
}

#[test]
#[cfg(windows)]
fn windows_utf8_shell_alias_preserves_unicode_and_exit_status() {
    let dir = support::TempDir::new("utf8-shell");
    let mut tested = 0;
    for (name, key) in [
        ("powershell.exe", "XMATRIX_UTF8_POWERSHELL_REAL"),
        ("pwsh.exe", "XMATRIX_UTF8_PWSH_REAL"),
    ] {
        let real = Command::new("where.exe").arg(name).output().unwrap();
        if !real.status.success() {
            continue;
        }
        tested += 1;
        let target = String::from_utf8(real.stdout)
            .unwrap()
            .lines()
            .next()
            .unwrap()
            .trim()
            .to_owned();
        let alias = dir.path().join(name);
        fs::copy(env!("CARGO_BIN_EXE_xmatrix"), &alias).unwrap();
        let script = "[Console]::OutputEncoding.CodePage; $OutputEncoding.CodePage; '中文摘要😀' | node -e \"process.stdin.on('data', d => process.stdout.write(d)); process.stdout.write(process.argv[1]);\" '中文标题😀'; exit 7";
        let output = Command::new(&alias)
            .env(key, &target)
            .args(["-NoProfile", "-Command", script])
            .output()
            .unwrap();
        assert_eq!(
            output.status.code(),
            Some(7),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        let text = String::from_utf8(output.stdout).unwrap();
        assert!(
            text.contains("65001") && text.contains("中文摘要😀") && text.contains("中文标题😀"),
            "{text}"
        );
    }
    assert!(
        tested > 0,
        "Windows PowerShell must be available for UTF-8 coverage"
    );
}
