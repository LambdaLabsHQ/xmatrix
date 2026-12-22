//! Installing the CLI from a seed copy — the Desktop App's bundled binary.
//!
//! The steps are the ones `install.sh` performs for a downloaded binary:
//! copy into the user's bin directory, prove the copy runs, replace
//! atomically. Living in the binary lets the App and the script share them.

use std::path::{Path, PathBuf};
use std::process::Command;

use xmatrix_cli_core::error::{self, CliError};

pub const CLI_BINARY_NAME: &str = if cfg!(windows) {
    "xmatrix.exe"
} else {
    "xmatrix"
};

/// User-owned default, matching the installers: never a system directory.
pub fn default_install_dir() -> error::Result<PathBuf> {
    dirs::home_dir()
        .map(|home| home.join(".local").join("bin"))
        .ok_or_else(|| CliError::Launch("HOME is unavailable for the CLI install directory".into()))
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InstalledCliSeed {
    pub path: PathBuf,
    pub install_dir: PathBuf,
    /// First line of the installed copy's `--version`, proving it runs.
    pub version: String,
}

/// Copies `from` (default: this executable) into `into` (default:
/// `~/.local/bin`) as `xmatrix`, validates the copy, and publishes it in
/// place of any previous install. A failed validation leaves the previous
/// install untouched.
pub fn install_cli_from_seed(
    from: Option<&Path>,
    into: Option<&Path>,
) -> error::Result<InstalledCliSeed> {
    let seed = match from {
        Some(path) => absolute(path)?,
        None => std::env::current_exe()?,
    };
    if !seed.is_file() {
        return Err(CliError::Launch(format!(
            "seed binary {} is not a file",
            seed.display()
        )));
    }
    let install_dir = match into {
        Some(path) => absolute(path)?,
        None => default_install_dir()?,
    };
    std::fs::create_dir_all(&install_dir)?;
    let destination = install_dir.join(CLI_BINARY_NAME);
    let temporary = xmatrix_cli_core::config::unique_temporary_path(&destination);
    std::fs::copy(&seed, &temporary)?;
    let placed = super::make_executable(&temporary)
        .and_then(|()| reported_version(&temporary))
        .and_then(|version| publish(&temporary, &destination).map(|()| version));
    match placed {
        Ok(version) => Ok(InstalledCliSeed {
            path: destination,
            install_dir,
            version,
        }),
        Err(error) => {
            let _ = std::fs::remove_file(&temporary);
            Err(error)
        }
    }
}

fn absolute(path: &Path) -> error::Result<PathBuf> {
    if path.is_absolute() {
        Ok(path.to_path_buf())
    } else {
        Ok(std::env::current_dir()?.join(path))
    }
}

fn reported_version(binary: &Path) -> error::Result<String> {
    let mut command = Command::new(binary);
    super::configure_background_command(&mut command);
    command.arg("--version");
    let output = retry_busy_seed_start(|| command.output())
        .map_err(|error| CliError::Launch(format!("seed binary failed to start: {error}")))?;
    let version = String::from_utf8_lossy(&output.stdout)
        .lines()
        .next()
        .unwrap_or_default()
        .trim()
        .to_string();
    if !output.status.success() || version.is_empty() {
        return Err(CliError::Launch(
            "seed binary did not report a version; refusing to install it".into(),
        ));
    }
    Ok(version)
}

// A freshly copied executable can briefly return ETXTBSY on Unix. Retry only
// that pre-start error; never retry a started process or relax version checks.
// Persistent failures still leave the previous install untouched.
fn retry_busy_seed_start<T>(mut start: impl FnMut() -> std::io::Result<T>) -> std::io::Result<T> {
    for attempt in 0..4 {
        match start() {
            Err(error) if cfg!(unix) && error.raw_os_error() == Some(26) && attempt < 3 => {
                std::thread::sleep(std::time::Duration::from_millis(25));
            }
            result => return result,
        }
    }
    unreachable!("last attempt always returns")
}

/// Windows cannot overwrite or delete an executable that is running (the
/// login daemon runs the installed `xmatrix.exe` itself), but it can rename
/// one. When the destination cannot be replaced in place, it is moved aside
/// to a unique name in the same directory, the new copy takes its place, and
/// the aside copy is deleted once nothing runs it — on this install if
/// possible, otherwise on a later one.
#[cfg(windows)]
fn publish(temporary: &Path, destination: &Path) -> error::Result<()> {
    remove_stale_aside_copies(destination);
    let in_place = match std::fs::rename(temporary, destination) {
        Ok(()) => return Ok(()),
        Err(error) if !destination.exists() => return Err(error.into()),
        Err(error) => error,
    };
    let aside = aside_path(destination);
    std::fs::rename(destination, &aside).map_err(|error| {
        CliError::Launch(format!(
            "could not replace {} ({in_place}) or move it aside: {error}",
            destination.display()
        ))
    })?;
    if let Err(error) = std::fs::rename(temporary, destination) {
        let _ = std::fs::rename(&aside, destination);
        return Err(error.into());
    }
    let _ = std::fs::remove_file(&aside);
    Ok(())
}

#[cfg_attr(not(windows), allow(dead_code))]
const ASIDE_MARKER: &str = ".old-";

/// A unique same-directory name for a replaced binary that may still run.
#[cfg_attr(not(windows), allow(dead_code))]
fn aside_path(destination: &Path) -> PathBuf {
    let mut name = destination.file_name().unwrap_or_default().to_os_string();
    name.push(format!(
        "{ASIDE_MARKER}{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0)
    ));
    destination.with_file_name(name)
}

/// Best effort: deletes copies an earlier install moved aside. One still
/// running stays until a later install; only exact aside names of this
/// destination are touched.
#[cfg_attr(not(windows), allow(dead_code))]
fn remove_stale_aside_copies(destination: &Path) {
    let (Some(directory), Some(binary)) = (
        destination.parent(),
        destination.file_name().and_then(|name| name.to_str()),
    ) else {
        return;
    };
    let prefix = format!("{binary}{ASIDE_MARKER}");
    let Ok(entries) = std::fs::read_dir(directory) else {
        return;
    };
    for entry in entries.flatten() {
        let is_aside = entry
            .file_name()
            .to_str()
            .is_some_and(|name| name.starts_with(&prefix));
        if is_aside && entry.file_type().is_ok_and(|kind| kind.is_file()) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

#[cfg(not(windows))]
fn publish(temporary: &Path, destination: &Path) -> error::Result<()> {
    super::replace_downloaded_binary(temporary, destination)
}

#[cfg(test)]
mod tests {
    use super::*;
    use xmatrix_test_support::TempDir;

    fn directory_names(directory: &Path) -> Vec<String> {
        let mut names: Vec<_> = std::fs::read_dir(directory)
            .unwrap()
            .flatten()
            .map(|entry| entry.file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn seed_start_retries_only_transient_busy_errors() {
        let mut calls = 0;
        let err = retry_busy_seed_start::<()>(|| {
            calls += 1;
            Err(std::io::Error::from(std::io::ErrorKind::PermissionDenied))
        })
        .unwrap_err();
        assert_eq!(
            (err.kind(), calls),
            (std::io::ErrorKind::PermissionDenied, 1)
        );

        #[cfg(unix)]
        {
            let mut n = 0;
            let ok = retry_busy_seed_start(|| {
                n += 1;
                if n < 3 {
                    Err(std::io::Error::from_raw_os_error(26))
                } else {
                    Ok("started")
                }
            })
            .unwrap();
            assert_eq!((ok, n), ("started", 3));
            let mut n = 0;
            let err = retry_busy_seed_start::<()>(|| {
                n += 1;
                Err(std::io::Error::from_raw_os_error(26))
            })
            .unwrap_err();
            assert_eq!((err.raw_os_error(), n), (Some(26), 4));
        }
    }

    #[test]
    fn default_install_dir_missing_seed_and_stale_aside_cleanup() {
        let dir = default_install_dir().unwrap();
        assert!(dir.ends_with(Path::new(".local").join("bin")));
        let err = install_cli_from_seed(Some(Path::new("/definitely/missing/seed")), None)
            .unwrap_err()
            .to_string();
        assert!(err.contains("is not a file"), "{err}");

        let root = TempDir::new("xmatrix-cli-install-aside");
        let dst = root.join("xmatrix.exe");
        std::fs::write(&dst, b"current").unwrap();
        std::fs::write(aside_path(&dst), b"replaced").unwrap();
        std::fs::write(root.join("xmatrix.exe.tmp-1-2"), b"in flight").unwrap();
        std::fs::write(root.join("other.exe.old-1-2"), b"not ours").unwrap();
        std::fs::create_dir(root.join("xmatrix.exe.old-dir")).unwrap();
        remove_stale_aside_copies(&dst);
        assert_eq!(
            directory_names(&root),
            [
                "other.exe.old-1-2",
                "xmatrix.exe",
                "xmatrix.exe.old-dir",
                "xmatrix.exe.tmp-1-2"
            ]
        );
    }

    #[cfg(unix)]
    #[test]
    fn seed_install_publishes_executable_and_preserves_existing_on_broken_seed() {
        use std::os::unix::fs::PermissionsExt;
        let write_seed = |root: &Path, body: &str| {
            let p = root.join("seed");
            std::fs::write(&p, format!("#!/bin/sh\n{body}\n")).unwrap();
            std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o755)).unwrap();
            p
        };
        let root = TempDir::new("xmatrix-cli-install-ok");
        let into = root.join("bin");
        let seed = write_seed(&root, "echo 'xmatrix 9.9.9-seed'");
        let expected = std::fs::read(&seed).unwrap();
        let inst = install_cli_from_seed(Some(&seed), Some(&into)).unwrap();
        assert_eq!(
            (&inst.path, &inst.install_dir, inst.version.as_str()),
            (&into.join("xmatrix"), &into, "xmatrix 9.9.9-seed")
        );
        assert!(std::fs::metadata(&inst.path).unwrap().permissions().mode() & 0o111 != 0);
        assert_eq!(directory_names(&into), ["xmatrix"]);

        let broken = write_seed(&root, "exit 1");
        let err = install_cli_from_seed(Some(&broken), Some(&into))
            .unwrap_err()
            .to_string();
        assert!(err.contains("did not report a version"), "{err}");
        assert_eq!(directory_names(&into), ["xmatrix"]);
        assert_eq!(std::fs::read(&inst.path).unwrap(), expected);
    }

    #[cfg(windows)]
    #[test]
    #[ignore = "subprocess helper for the running-install replacement regression"]
    fn running_install_helper() {
        if xmatrix_cli_core::run_env::var("XMATRIX_TEST_RUNNING_INSTALL_HELPER").as_deref()
            == Ok("1")
        {
            std::thread::sleep(std::time::Duration::from_secs(60));
        }
    }

    #[cfg(windows)]
    #[test]
    fn installing_over_a_running_executable_replaces_it() {
        let root = TempDir::new("xmatrix-cli-install-running");
        let dst = root.join(CLI_BINARY_NAME);
        std::fs::copy(std::env::current_exe().unwrap(), &dst).unwrap();
        let mut running = Command::new(&dst)
            .args([
                "--exact",
                "cli_install::tests::running_install_helper",
                "--ignored",
            ])
            .env("XMATRIX_TEST_RUNNING_INSTALL_HELPER", "1")
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .unwrap();
        let tmp = xmatrix_cli_core::config::unique_temporary_path(&dst);
        std::fs::write(&tmp, b"new install").unwrap();
        let published = publish(&tmp, &dst);
        let names = directory_names(&root);
        let _ = running.kill();
        let _ = running.wait();
        published.unwrap();
        assert_eq!(std::fs::read(&dst).unwrap(), b"new install");
        assert_eq!(names.len(), 2, "running copy waits aside: {names:?}");
        remove_stale_aside_copies(&dst);
        assert_eq!(directory_names(&root), [CLI_BINARY_NAME]);
    }
}
