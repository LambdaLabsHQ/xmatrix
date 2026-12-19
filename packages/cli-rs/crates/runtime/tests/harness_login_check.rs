#![cfg(unix)]

use std::os::unix::fs::PermissionsExt;
use std::process::Command;

/// Observe the real local action boundary, including the argv of every spawn.
/// A fake launcher cannot open a session or use a real account.
#[test]
fn check_only_runs_version_and_read_only_status_commands() {
    if std::env::var_os("XMATRIX_CHECK_FIXTURE").is_some() {
        let runtime = tokio::runtime::Runtime::new().unwrap();
        for (id, login) in [
            ("qwen", "unknown"),
            ("dimcode", "signed_out"),
            ("trae", "signed_in"),
            ("omp", "unknown"),
            ("commandcode", "signed_in"),
            ("openclaw", "unknown"),
        ] {
            let result = runtime
                .block_on(xmatrix_cli_runtime::apply_local(id, "check"))
                .unwrap();
            assert_eq!(result["item"]["login"], login, "{id}");
            assert!(!result.to_string().contains("private-marker"));
        }
        return;
    }

    let dir = xmatrix_test_support::TempDir::new("check-only");
    for name in [
        "qwen",
        "dimcode",
        "traecli",
        "omp",
        "command-code",
        "openclaw",
    ] {
        let path = dir.join(name);
        std::fs::write(
            &path,
            r#"#!/bin/sh
echo "${0##*/} $*" >> "$HOME/calls"
case "$*" in
  --version) echo "1.0.0" ;;
  "auth status") echo "Not authenticated"; exit 1 ;;
  "login status") echo "Logged in using Trae" >&2 ;;
  "usage accounts --json") echo '{"accounts":[]}' ;;
  "status --json") echo '{"authenticated":true,"account":"private-marker"}' ;;
  *) exit 1 ;;
esac
"#,
        )
        .unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
    }
    let status = Command::new(std::env::current_exe().unwrap())
        .env_clear()
        .env("HOME", dir.path())
        .env("PATH", dir.path())
        .env("XMATRIX_CHECK_FIXTURE", "1")
        .status()
        .unwrap();
    assert!(status.success());
    let calls = std::fs::read_to_string(dir.join("calls")).unwrap();
    assert_eq!(
        calls.lines().collect::<Vec<_>>(),
        [
            "qwen --version",
            "dimcode --version",
            "dimcode auth status",
            "traecli --version",
            "traecli login status",
            "omp --version",
            "omp usage accounts --json",
            "command-code --version",
            "command-code status --json",
            "openclaw --version",
            "openclaw models status --json --check",
        ]
    );
}
