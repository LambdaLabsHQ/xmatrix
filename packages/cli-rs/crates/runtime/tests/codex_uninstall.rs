#![cfg(unix)]
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::{Path, PathBuf};
use std::process::Command;

fn write_script(path: &Path, body: &str) {
    std::fs::write(path, body).unwrap();
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)).unwrap();
}

struct TempDir(PathBuf);

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn fresh_temp_dir(label: &str) -> TempDir {
    let dir = std::env::temp_dir().join(format!(
        "xmatrix-codex-uninstall-{label}-{}",
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&dir);
    TempDir(dir)
}

fn run_in_child(
    test_name: &str,
    setup: impl FnOnce(&Path) -> (PathBuf, Box<dyn FnOnce()>),
    verify_result: impl FnOnce(&serde_json::Value),
) {
    if std::env::var_os("XMATRIX_TEST_CODEX_UNINSTALL_CHILD").is_some() {
        let runtime = tokio::runtime::Runtime::new().unwrap();
        let result = runtime
            .block_on(xmatrix_cli_runtime::apply_local("codex", "uninstall"))
            .unwrap();
        verify_result(&result);
        return;
    }
    let dir = fresh_temp_dir(test_name);
    let (path_dir, verify_fs) = setup(&dir.0);
    let status = Command::new(std::env::current_exe().unwrap())
        .arg("--exact")
        .arg(test_name)
        .env_clear()
        .env("HOME", &dir.0)
        .env("PATH", &path_dir)
        .env("XMATRIX_TEST_CODEX_UNINSTALL_CHILD", "1")
        .status()
        .unwrap();
    assert!(status.success());
    verify_fs();
}

#[test]
fn reports_failure_when_an_unmanaged_codex_remains() {
    run_in_child(
        "reports_failure_when_an_unmanaged_codex_remains",
        |dir| {
            let bin = dir.join("bin");
            std::fs::create_dir_all(&bin).unwrap();
            write_script(&bin.join("codex"), "#!/bin/sh\necho 'codex 0.159.2'\n");
            write_script(&bin.join("npm"), "#!/bin/sh\nexit 0\n");
            (bin, Box::new(|| {}))
        },
        |result| {
            assert_eq!(result["status"], "failed");
            assert_eq!(result["item"]["installed"], true);
            assert!(
                result["outputTail"]
                    .as_str()
                    .unwrap()
                    .contains("still available")
            );
        },
    );
}

#[test]
fn removes_standalone_user_local_codex_and_sibling_binary() {
    run_in_child(
        "removes_standalone_user_local_codex_and_sibling_binary",
        |dir| {
            let local_bin = dir.join(".local").join("bin");
            std::fs::create_dir_all(&local_bin).unwrap();
            let codex = local_bin.join("codex");
            let sibling = local_bin.join("codex-code-mode-host");
            write_script(&codex, "#!/bin/sh\necho 'codex 0.159.2'\n");
            write_script(&sibling, "#!/bin/sh\nexit 0\n");
            write_script(&local_bin.join("npm"), "#!/bin/sh\nexit 0\n");
            (
                local_bin,
                Box::new(move || {
                    assert!(
                        !codex.exists(),
                        "standalone ~/.local/bin/codex should be removed"
                    );
                    assert!(
                        !sibling.exists(),
                        "sibling ~/.local/bin/codex-code-mode-host should be removed"
                    );
                }),
            )
        },
        |result| {
            assert_eq!(result["status"], "succeeded", "result={result}");
            assert_eq!(result["item"]["installed"], false);
            assert!(
                result["outputTail"]
                    .as_str()
                    .unwrap()
                    .contains("Removed standalone Codex binary")
            );
        },
    );
}

#[test]
fn uninstalls_homebrew_cask_codex_via_brew() {
    run_in_child(
        "uninstalls_homebrew_cask_codex_via_brew",
        |dir| {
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
            (
                brew_bin,
                Box::new(move || {
                    let recorded = std::fs::read_to_string(&brew_log).unwrap_or_default();
                    assert_eq!(recorded.trim(), "uninstall --cask codex");
                }),
            )
        },
        |result| {
            assert_eq!(result["status"], "succeeded", "result={result}");
            assert_eq!(result["item"]["installed"], false);
        },
    );
}
