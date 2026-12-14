//! Discovers user-installed toolchain and Node/JS version-manager `bin`/`shims`
//! directories that service-started daemons (macOS `launchd`, Linux `systemd`,
//! Electron GUI apps) miss because they never evaluate interactive shell rc
//! files (`~/.zshrc`, `~/.bash_profile`).

use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[cfg(unix)]
const MAX_VERSIONED_BIN_DIRS: usize = 8;

#[cfg(unix)]
const MAX_NVM_ALIAS_HOPS: usize = 8;

/// Returns existing toolchain bin directories for `home`, ordered by
/// precedence (e.g., active/default version manager shims and aliases before
/// fallback installed versions).
pub(crate) fn discovered_toolchain_bin_paths(
    home: &Path,
    env_lookup: &dyn Fn(&str) -> Option<String>,
) -> Vec<PathBuf> {
    let mut seen = HashSet::new();
    let mut paths = Vec::new();
    let mut push_dir = |candidate: PathBuf| {
        if candidate.is_dir() {
            let key = candidate.to_string_lossy().to_string();
            if !key.is_empty() && seen.insert(key) {
                paths.push(candidate);
            }
        }
    };

    #[cfg(unix)]
    collect_unix_toolchain_paths(
        home,
        env_lookup,
        &[Path::new("/opt/homebrew/opt"), Path::new("/usr/local/opt")],
        &[Path::new("/opt/homebrew/sbin"), Path::new("/opt/local/bin")],
        &mut push_dir,
    );

    #[cfg(windows)]
    collect_windows_toolchain_paths(home, env_lookup, &mut push_dir);

    paths
}

fn env_dir(env_lookup: &dyn Fn(&str) -> Option<String>, key: &str) -> Option<PathBuf> {
    env_lookup(key)
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

#[cfg(unix)]
fn collect_unix_toolchain_paths(
    home: &Path,
    env_lookup: &dyn Fn(&str) -> Option<String>,
    homebrew_opt_roots: &[&Path],
    extra_system_bins: &[&Path],
    push_dir: &mut impl FnMut(PathBuf),
) {
    // Shim-based version managers expose stable bin/shims directories.
    let volta_home = env_dir(env_lookup, "VOLTA_HOME").unwrap_or_else(|| home.join(".volta"));
    push_dir(volta_home.join("bin"));

    let mise_data = env_dir(env_lookup, "MISE_DATA_DIR")
        .unwrap_or_else(|| home.join(".local").join("share").join("mise"));
    push_dir(mise_data.join("shims"));

    let asdf_data = env_dir(env_lookup, "ASDF_DATA_DIR").unwrap_or_else(|| home.join(".asdf"));
    push_dir(asdf_data.join("shims"));

    let nodenv_root = env_dir(env_lookup, "NODENV_ROOT").unwrap_or_else(|| home.join(".nodenv"));
    push_dir(nodenv_root.join("shims"));

    // fnm: macOS Application Support, XDG data dir, and legacy ~/.fnm.
    let mut fnm_roots = Vec::new();
    if let Some(dir) = env_dir(env_lookup, "FNM_DIR") {
        fnm_roots.push(dir);
    }
    fnm_roots.push(home.join("Library").join("Application Support").join("fnm"));
    fnm_roots.push(home.join(".local").join("share").join("fnm"));
    fnm_roots.push(home.join(".fnm"));
    for root in fnm_roots {
        for dir in fnm_bin_dirs(&root) {
            push_dir(dir);
        }
    }

    // nvm: current symlink, resolved default alias, then newest installed versions.
    let nvm_dir = env_dir(env_lookup, "NVM_DIR").unwrap_or_else(|| home.join(".nvm"));
    for dir in nvm_bin_dirs(&nvm_dir) {
        push_dir(dir);
    }

    // n (Node version manager).
    let n_prefix = env_dir(env_lookup, "N_PREFIX").unwrap_or_else(|| home.join("n"));
    push_dir(n_prefix.join("bin"));

    // User-configured npm global prefixes, pnpm, bun, yarn.
    if let Some(prefix) = env_dir(env_lookup, "NPM_CONFIG_PREFIX") {
        push_dir(prefix.join("bin"));
    }
    push_dir(home.join(".npm-global").join("bin"));
    push_dir(home.join(".npm-packages").join("bin"));

    if let Some(pnpm_home) = env_dir(env_lookup, "PNPM_HOME") {
        push_dir(pnpm_home);
    }
    push_dir(home.join("Library").join("pnpm"));
    push_dir(home.join(".local").join("share").join("pnpm"));

    let bun_install = env_dir(env_lookup, "BUN_INSTALL").unwrap_or_else(|| home.join(".bun"));
    push_dir(bun_install.join("bin"));
    if let Some(uv_bin) = env_dir(env_lookup, "UV_TOOL_BIN_DIR") {
        push_dir(uv_bin);
    }
    push_dir(home.join(".yarn").join("bin"));

    // Keg-only Homebrew Node formulas (e.g. `brew install node@22`), sbin, MacPorts, and Nix.
    for opt_root in homebrew_opt_roots {
        for dir in homebrew_node_opt_bins(opt_root) {
            push_dir(dir);
        }
    }
    for dir in extra_system_bins {
        push_dir((*dir).to_path_buf());
    }
    push_dir(home.join(".nix-profile").join("bin"));
}

#[cfg(windows)]
fn collect_windows_toolchain_paths(
    home: &Path,
    env_lookup: &dyn Fn(&str) -> Option<String>,
    push_dir: &mut impl FnMut(PathBuf),
) {
    if let Some(appdata) = env_dir(env_lookup, "APPDATA") {
        push_dir(appdata.join("npm"));
        push_dir(appdata.join("fnm").join("aliases").join("default"));
    }
    let volta_home = env_dir(env_lookup, "VOLTA_HOME").unwrap_or_else(|| home.join(".volta"));
    push_dir(volta_home.join("bin"));
    if let Some(local_appdata) = env_dir(env_lookup, "LOCALAPPDATA") {
        push_dir(local_appdata.join("Volta").join("bin"));
        push_dir(local_appdata.join("fnm").join("aliases").join("default"));
        push_dir(local_appdata.join("mise").join("shims"));
        push_dir(local_appdata.join("pnpm"));
    }
    if let Some(nvm_symlink) = env_dir(env_lookup, "NVM_SYMLINK") {
        push_dir(nvm_symlink);
    }
    if let Some(fnm_dir) = env_dir(env_lookup, "FNM_DIR") {
        push_dir(fnm_dir.join("aliases").join("default"));
    }
    if let Some(pnpm_home) = env_dir(env_lookup, "PNPM_HOME") {
        push_dir(pnpm_home);
    }
    let bun_install = env_dir(env_lookup, "BUN_INSTALL").unwrap_or_else(|| home.join(".bun"));
    push_dir(bun_install.join("bin"));
    if let Some(npm_prefix) = env_dir(env_lookup, "NPM_CONFIG_PREFIX") {
        push_dir(npm_prefix);
    }
    if let Some(uv_bin) = env_dir(env_lookup, "UV_TOOL_BIN_DIR") {
        push_dir(uv_bin);
    }
    if let Some(program_files) = env_dir(env_lookup, "ProgramFiles") {
        push_dir(program_files.join("nodejs"));
    }
}

#[cfg(unix)]
fn parse_semver_key(name: &str) -> Option<(u64, u64, u64, bool)> {
    let trimmed = name.strip_prefix('v').unwrap_or(name);
    let (core, is_release) = match trimmed.split_once('-') {
        Some((core, _)) => (core, false),
        None => (trimmed, true),
    };
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts
        .next()
        .and_then(|part| part.parse::<u64>().ok())
        .unwrap_or(0);
    let patch = parts
        .next()
        .and_then(|part| part.parse::<u64>().ok())
        .unwrap_or(0);
    Some((major, minor, patch, is_release))
}

#[cfg(unix)]
fn sorted_version_subdirs(root: &Path) -> Vec<(String, PathBuf)> {
    let Ok(entries) = std::fs::read_dir(root) else {
        return Vec::new();
    };
    let mut versions: Vec<(String, PathBuf, Option<(u64, u64, u64, bool)>)> = entries
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            if !path.is_dir() {
                return None;
            }
            let name = entry.file_name().to_str()?.to_string();
            let key = parse_semver_key(&name);
            Some((name, path, key))
        })
        .collect();
    versions.sort_by(|left, right| right.2.cmp(&left.2).then_with(|| right.0.cmp(&left.0)));
    versions
        .into_iter()
        .map(|(name, path, _)| (name, path))
        .collect()
}

#[cfg(unix)]
fn matches_nvm_version(installed_name: &str, target: &str) -> bool {
    let installed = installed_name.strip_prefix('v').unwrap_or(installed_name);
    let target = target.trim();
    let target = target.strip_prefix('v').unwrap_or(target);
    if target.is_empty() {
        return false;
    }
    installed == target
        || installed
            .strip_prefix(target)
            .is_some_and(|rest| rest.starts_with('.'))
}

#[cfg(unix)]
fn safe_relative_alias(alias: &str) -> Option<&str> {
    let trimmed = alias.trim();
    if trimmed.is_empty()
        || trimmed.starts_with('/')
        || trimmed.contains('\\')
        || trimmed.split('/').any(|part| part.is_empty() || part == "." || part == "..")
    {
        return None;
    }
    Some(trimmed)
}

#[cfg(unix)]
fn resolve_nvm_default_bin(
    nvm_dir: &Path,
    installed: &[(String, PathBuf)],
) -> Option<PathBuf> {
    let mut target = std::fs::read_to_string(nvm_dir.join("alias").join("default"))
        .ok()?
        .trim()
        .to_string();
    for _ in 0..MAX_NVM_ALIAS_HOPS {
        if target.is_empty() {
            return None;
        }
        if matches!(target.as_str(), "node" | "stable" | "*") {
            return installed
                .iter()
                .map(|(_, path)| path.join("bin"))
                .find(|bin| bin.is_dir());
        }
        if let Some((_, path)) = installed
            .iter()
            .find(|(name, path)| matches_nvm_version(name, &target) && path.join("bin").is_dir())
        {
            return Some(path.join("bin"));
        }
        let rel = safe_relative_alias(&target)?;
        let alias_file = nvm_dir.join("alias").join(rel);
        let next = std::fs::read_to_string(alias_file).ok()?;
        let next = next.trim().to_string();
        if next == target {
            return None;
        }
        target = next;
    }
    None
}

#[cfg(unix)]
fn nvm_bin_dirs(nvm_dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let current = nvm_dir.join("current").join("bin");
    if current.is_dir() {
        out.push(current);
    }
    let installed = sorted_version_subdirs(&nvm_dir.join("versions").join("node"));
    if let Some(default_bin) = resolve_nvm_default_bin(nvm_dir, &installed) {
        out.push(default_bin);
    }
    for (_, path) in installed.into_iter().take(MAX_VERSIONED_BIN_DIRS) {
        let bin = path.join("bin");
        if bin.is_dir() {
            out.push(bin);
        }
    }
    out
}

#[cfg(unix)]
fn fnm_bin_dirs(root: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let default_bin = root.join("aliases").join("default").join("bin");
    if default_bin.is_dir() {
        out.push(default_bin);
    }
    for (_, path) in sorted_version_subdirs(&root.join("node-versions"))
        .into_iter()
        .take(MAX_VERSIONED_BIN_DIRS)
    {
        let bin = path.join("installation").join("bin");
        if bin.is_dir() {
            out.push(bin);
        }
    }
    out
}

#[cfg(unix)]
fn homebrew_node_opt_bins(opt_root: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let unversioned = opt_root.join("node").join("bin");
    if unversioned.is_dir() {
        out.push(unversioned);
    }
    let Ok(entries) = std::fs::read_dir(opt_root) else {
        return out;
    };
    let mut versioned: Vec<(u64, PathBuf)> = entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name();
            let name = name.to_str()?;
            let major = name.strip_prefix("node@")?.parse::<u64>().ok()?;
            let bin = entry.path().join("bin");
            bin.is_dir().then_some((major, bin))
        })
        .collect();
    versioned.sort_by_key(|left| std::cmp::Reverse(left.0));
    for (_, bin) in versioned.into_iter().take(MAX_VERSIONED_BIN_DIRS) {
        out.push(bin);
    }
    out
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    fn mk_dir(path: &Path) {
        std::fs::create_dir_all(path).unwrap();
    }

    fn discover_in_sandbox(home: &Path) -> Vec<PathBuf> {
        let mut seen = HashSet::new();
        let mut paths = Vec::new();
        collect_unix_toolchain_paths(home, &|_| None, &[], &[], &mut |candidate| {
            if candidate.is_dir() {
                let key = candidate.to_string_lossy().to_string();
                if !key.is_empty() && seen.insert(key) {
                    paths.push(candidate);
                }
            }
        });
        paths
    }

    #[test]
    fn discovers_nvm_default_alias_chain_before_newer_versions() {
        let root = std::env::temp_dir().join(format!(
            "xmatrix-nvm-test-{}",
            uuid::Uuid::new_v4()
        ));
        let nvm = root.join(".nvm");
        mk_dir(&nvm.join("versions/node/v20.18.1/bin"));
        mk_dir(&nvm.join("versions/node/v22.14.0/bin"));
        mk_dir(&nvm.join("alias/lts"));
        std::fs::write(nvm.join("alias/default"), "lts/*\n").unwrap();
        std::fs::write(nvm.join("alias/lts/*"), "lts/iron\n").unwrap();
        std::fs::write(nvm.join("alias/lts/iron"), "v20\n").unwrap();

        let found = discover_in_sandbox(&root);
        assert_eq!(
            found,
            vec![
                nvm.join("versions/node/v20.18.1/bin"),
                nvm.join("versions/node/v22.14.0/bin"),
            ]
        );
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn discovers_nvm_sorted_by_semver_without_default_alias() {
        let root = std::env::temp_dir().join(format!(
            "xmatrix-nvm-semver-{}",
            uuid::Uuid::new_v4()
        ));
        let nvm = root.join(".nvm");
        mk_dir(&nvm.join("versions/node/v9.11.2/bin"));
        mk_dir(&nvm.join("versions/node/v22.2.0/bin"));
        mk_dir(&nvm.join("versions/node/v22.14.0/bin"));

        let found = discover_in_sandbox(&root);
        assert_eq!(
            found,
            vec![
                nvm.join("versions/node/v22.14.0/bin"),
                nvm.join("versions/node/v22.2.0/bin"),
                nvm.join("versions/node/v9.11.2/bin"),
            ]
        );
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn discovers_volta_mise_fnm_pnpm_bun_and_npm_global_only_when_present() {
        let root = std::env::temp_dir().join(format!(
            "xmatrix-tools-test-{}",
            uuid::Uuid::new_v4()
        ));
        mk_dir(&root.join(".volta/bin"));
        mk_dir(&root.join(".local/share/mise/shims"));
        mk_dir(&root.join("Library/Application Support/fnm/aliases/default/bin"));
        mk_dir(&root.join(".npm-global/bin"));
        mk_dir(&root.join("Library/pnpm"));
        mk_dir(&root.join(".bun/bin"));

        let found = discover_in_sandbox(&root);
        assert!(found.contains(&root.join(".volta/bin")));
        assert!(found.contains(&root.join(".local/share/mise/shims")));
        assert!(found.contains(&root.join("Library/Application Support/fnm/aliases/default/bin")));
        assert!(found.contains(&root.join(".npm-global/bin")));
        assert!(found.contains(&root.join("Library/pnpm")));
        assert!(found.contains(&root.join(".bun/bin")));
        assert!(!found.contains(&root.join(".asdf/shims")));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn matches_nvm_version_enforces_dot_boundary() {
        assert!(matches_nvm_version("v22.14.0", "22"));
        assert!(matches_nvm_version("v22.14.0", "v22.14"));
        assert!(matches_nvm_version("v22.14.0", "22.14.0"));
        assert!(!matches_nvm_version("v22.14.0", "2"));
        assert!(!matches_nvm_version("v22.14.0", "22.1"));
    }
}
