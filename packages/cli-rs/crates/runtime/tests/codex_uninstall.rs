#![cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::process::Command;

#[test]
fn reports_failure_when_an_unmanaged_codex_remains() {
    if std::env::var_os("XMATRIX_TEST_CODEX_UNINSTALL_CHILD").is_some() {
        let runtime = tokio::runtime::Runtime::new().unwrap();
        let result = runtime
            .block_on(xmatrix_cli_runtime::apply_local("codex", "uninstall"))
            .unwrap();
        assert_eq!(result["status"], "failed");
        assert_eq!(result["item"]["installed"], true);
        assert!(
            result["outputTail"]
                .as_str()
                .unwrap()
                .contains("still available")
        );
        return;
    }
    let dir = std::env::temp_dir().join(format!("xmatrix-codex-uninstall-{}", std::process::id()));
    let bin = dir.join("bin");
    std::fs::create_dir_all(&bin).unwrap();
    for (name, body) in [
        ("codex", "#!/bin/sh\necho 'codex 0.159.2'\n"),
        ("npm", "#!/bin/sh\nexit 0\n"),
    ] {
        let path = bin.join(name);
        std::fs::write(&path, body).unwrap();
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)).unwrap();
    }
    let status = Command::new(std::env::current_exe().unwrap())
        .arg("--exact")
        .arg("reports_failure_when_an_unmanaged_codex_remains")
        .env_clear()
        .env("HOME", &dir)
        .env("PATH", &bin)
        .env("XMATRIX_TEST_CODEX_UNINSTALL_CHILD", "1")
        .status()
        .unwrap();
    std::fs::remove_dir_all(&dir).unwrap();
    assert!(status.success());
}
