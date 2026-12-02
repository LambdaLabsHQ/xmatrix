//! Filesystem reads that distinguish an absent path from other failures.
use std::{
    fs::Metadata,
    io,
    path::{Path, PathBuf},
};

/// Do not follow symlinks: the caller owns file-type and size admission.
pub fn metadata_if_exists(path: &Path) -> io::Result<Option<Metadata>> {
    match std::fs::symlink_metadata(path) {
        Ok(metadata) => Ok(Some(metadata)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

/// For an attempted file operation, absence is optional; all other I/O failures survive.
pub(crate) fn missing_file_as_none<T>(result: io::Result<T>) -> io::Result<Option<T>> {
    match result {
        Ok(value) => Ok(Some(value)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

/// Platform-canonical string key for comparing paths (case-insensitive and
/// slash-normalized on Windows; slash-normalized on Unix).
pub fn path_key(path: &Path) -> String {
    let value = path.to_string_lossy().replace('\\', "/");
    #[cfg(windows)]
    {
        value.to_ascii_lowercase()
    }
    #[cfg(not(windows))]
    {
        value
    }
}

pub fn push_unique_path(paths: &mut Vec<PathBuf>, path: PathBuf) {
    let key = path_key(&path);
    if !paths.iter().any(|existing| path_key(existing) == key) {
        paths.push(path);
    }
}

pub fn paths_equal_platform(a: &Path, b: &Path) -> bool {
    #[cfg(windows)]
    {
        path_key(a) == path_key(b)
    }
    #[cfg(not(windows))]
    {
        a == b
    }
}

/// Strip Linux's ` (deleted)` suffix from a `current_exe()` path once an
/// atomic update has replaced the binary on disk while a long-lived process
/// (such as the daemon) is still running from the old inode.
///
/// Leaves the path untouched when `path` itself exists or when no regular file
/// exists at the stripped path.
pub fn resolve_installed_executable_path(path: PathBuf) -> PathBuf {
    #[cfg(not(windows))]
    {
        if path.exists() {
            return path;
        }
        if let Some(original) = path
            .to_str()
            .and_then(|text| text.strip_suffix(" (deleted)"))
        {
            let original = PathBuf::from(original);
            if original.is_file() {
                return original;
            }
        }
    }
    path
}

#[cfg(all(test, not(windows)))]
mod resolve_installed_executable_path_tests {
    use super::resolve_installed_executable_path;
    use std::path::PathBuf;

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "xmatrix-installed-exe-{label}-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn strips_deleted_suffix_when_installed_binary_exists() {
        let dir = temp_dir("replaced");
        let installed = dir.join("xmatrix");
        std::fs::write(&installed, b"new").unwrap();
        let deleted = PathBuf::from(format!("{} (deleted)", installed.display()));

        assert_eq!(resolve_installed_executable_path(deleted), installed);
        assert_eq!(
            resolve_installed_executable_path(installed.clone()),
            installed
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn preserves_literal_filename_and_missing_targets() {
        let dir = temp_dir("literal");
        let literal = dir.join("xmatrix (deleted)");
        std::fs::write(&literal, b"literal").unwrap();
        assert_eq!(resolve_installed_executable_path(literal.clone()), literal);

        let missing = dir.join("gone (deleted)");
        assert_eq!(resolve_installed_executable_path(missing.clone()), missing);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
