#![cfg(unix)]
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::Path;
use std::process::Command;

fn write_script(path: &Path, body: &str) {
    std::fs::write(path, body).unwrap();
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)).unwrap();
}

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
    let dir = std::env::temp_dir().join(format!(
        "xmatrix-codex-uninstall-remaining-{}",
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&dir);
    let bin = dir.join("bin");
    std::fs::create_dir_all(&bin).unwrap();
    write_script(&bin.join("codex"), "#!/bin/sh\necho 'codex 0.159.2'\n");
    write_script(&bin.join("npm"), "#!/bin/sh\nexit 0\n");
    let status = Command::new(std::env::current_exe().unwrap())
        .arg("--exact")
        .arg("reports_failure_when_an_unmanaged_codex_remains")
        .env_clear()
        .env("HOME", &dir)
        .env("PATH", &bin)
        .env("XMATRIX_TEST_CODEX_UNINSTALL_CHILD", "1")
        .status()
        .unwrap();
    let _ = std::fs::remove_dir_all(&dir);
    assert!(status.success());
}

#[test]
fn removes_standalone_user_local_codex_and_sibling_binary() {
    if std::env::var_os("XMATRIX_TEST_CODEX_UNINSTALL_CHILD").is_some() {
        let runtime = tokio::runtime::Runtime::new().unwrap();
        let result = runtime
            .block_on(xmatrix_cli_runtime::apply_local("codex", "uninstall"))
            .unwrap();
        assert_eq!(result["status"], "succeeded", "result={result}");
        assert_eq!(result["item"]["installed"], false);
        assert!(
            result["outputTail"]
                .as_str()
                .unwrap()
                .contains("Removed standalone Codex binary")
        );
        return;
    }
    let dir = std::env::temp_dir().join(format!(
        "xmatrix-codex-uninstall-local-{}",
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&dir);
    let local_bin = dir.join(".local").join("bin");
    std::fs::create_dir_all(&local_bin).unwrap();
    let codex = local_bin.join("codex");
    let sibling = local_bin.join("codex-code-mode-host");
    write_script(&codex, "#!/bin/sh\necho 'codex 0.159.2'\n");
    write_script(&sibling, "#!/bin/sh\nexit 0\n");
    write_script(&local_bin.join("npm"), "#!/bin/sh\nexit 0\n");
    let status = Command::new(std::env::current_exe().unwrap())
        .arg("--exact")
        .arg("removes_standalone_user_local_codex_and_sibling_binary")
        .env_clear()
        .env("HOME", &dir)
        .env("PATH", &local_bin)
        .env("XMATRIX_TEST_CODEX_UNINSTALL_CHILD", "1")
        .status()
        .unwrap();
    let codex_exists = codex.exists();
    let sibling_exists = sibling.exists();
    let _ = std::fs::remove_dir_all(&dir);
    assert!(status.success());
    assert!(!codex_exists, "standalone ~/.local/bin/codex should be removed");
    assert!(
        !sibling_exists,
        "sibling ~/.local/bin/codex-code-mode-host should be removed"
    );
}

#[test]
fn uninstalls_homebrew_cask_codex_via_brew() {
    if std::env::var_os("XMATRIX_TEST_CODEX_UNINSTALL_CHILD").is_some() {
        let runtime = tokio::runtime::Runtime::new().unwrap();
        let result = runtime
            .block_on(xmatrix_cli_runtime::apply_local("codex", "uninstall"))
            .unwrap();
        assert_eq!(result["status"], "succeeded", "result={result}");
        assert_eq!(result["item"]["installed"], false);
        return;
    }
    let dir = std::env::temp_dir().join(format!(
        "xmatrix-codex-uninstall-brew-{}",
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&dir);
    let brew_bin = dir.join("homebrew").join("bin");
    let cask_dir = dir
        .join("homebrew")
        .join("Caskroom")
        .join("codex")
        .join("0.159.2");
    std::fs::create_dir_all(&brew_bin).unwrap();
    std::fs::create_dir_all(&cask_dir).unwrap();
    let cask_bin = cask_dir.join("codex");
    write_script(&cask_bin, "#!/bin/sh\necho 'codex 0.159.2'\n");
    let codex_link = brew_bin.join("codex");
    symlink(&cask_bin, &codex_link).unwrap();
    let brew_log = dir.join("brew.log");
    write_script(
        &brew_bin.join("brew"),
        &format!(
            "#!/bin/sh\nprintf '%s\\n' \"$*\" > '{}'\n/bin/rm -f '{}'\n",
            brew_log.display(),
            codex_link.display(),
        ),
    );
    let status = Command::new(std::env::current_exe().unwrap())
        .arg("--exact")
        .arg("uninstalls_homebrew_cask_codex_via_brew")
        .env_clear()
        .env("HOME", &dir)
        .env("PATH", &brew_bin)
        .env("XMATRIX_TEST_CODEX_UNINSTALL_CHILD", "1")
        .status()
        .unwrap();
    let recorded = std::fs::read_to_string(&brew_log).unwrap_or_default();
    let _ = std::fs::remove_dir_all(&dir);
    assert!(status.success());
    assert_eq!(recorded.trim(), "uninstall --cask codex");
}
