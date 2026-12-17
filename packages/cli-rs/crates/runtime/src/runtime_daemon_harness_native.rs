//! Zero-prerequisite native installation support for daemon-managed agents:
//! 1. Codex CLI: installs, updates, and uninstalls OpenAI's official precompiled
//!    native bundle directly from `registry.npmjs.org/@openai/codex` (with
//!    SHA-512 integrity verification and full sibling assets: `codex-path/rg`,
//!    `codex-code-mode-host`, `codex-resources/voice`), requiring zero Node.js
//!    or `npm`.
//! 2. Managed portable Node.js LTS: when an npm-only harness (such as Gemini
//!    CLI, DeepSeek Harness, Qwen Code, Cline, or Pi) runs on a machine without
//!    Node.js, bootstraps an official SHA-256-verified Node.js v22 LTS runtime
//!    into xMatrix's local data directory so one-click installs succeed without
//!    asking the user to install Node.js manually.

use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use base64::Engine as _;
use sha2::{Digest, Sha256, Sha512};
use tokio::io::AsyncWriteExt;
use tokio::process::Command;
use tokio::sync::Mutex;
use xmatrix_cli_core::machine_daemon_connection::{
    HarnessAction, HarnessActionResult, HarnessActionStatus,
};

use crate::runtime_daemon_harness_action::{result, with_tail};

const METADATA_TIMEOUT: Duration = Duration::from_secs(30);
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(10 * 60);
const EXTRACT_TIMEOUT: Duration = Duration::from_secs(5 * 60);
const MAX_METADATA_BYTES: usize = 2 * 1024 * 1024;
const MAX_ARCHIVE_BYTES: u64 = 512 * 1024 * 1024;

const CODEX_LATEST_URL: &str = "https://registry.npmjs.org/@openai%2fcodex/latest";
const NPM_REGISTRY_PREFIX: &str = "https://registry.npmjs.org/";
const NODEJS_LTS_BASE_URL: &str = "https://nodejs.org/dist/latest-v22.x/";

static MANAGED_NODE_LOCK: Mutex<()> = Mutex::const_new(());
static MANAGED_BUN_LOCK: Mutex<()> = Mutex::const_new(());
static MANAGED_UV_LOCK: Mutex<()> = Mutex::const_new(());

#[derive(Clone, Copy)]
enum HashKind {
    Sha256,
    Sha512,
}

fn codex_platform_spec(os: &str, arch: &str) -> Option<(&'static str, &'static str)> {
    match (os, arch) {
        ("macos", "aarch64") => Some(("@openai/codex-darwin-arm64", "aarch64-apple-darwin")),
        ("macos", "x86_64") => Some(("@openai/codex-darwin-x64", "x86_64-apple-darwin")),
        ("linux", "x86_64") => Some(("@openai/codex-linux-x64", "x86_64-unknown-linux-musl")),
        ("linux", "aarch64") => Some(("@openai/codex-linux-arm64", "aarch64-unknown-linux-musl")),
        ("windows", "x86_64") => Some(("@openai/codex-win32-x64", "x86_64-pc-windows-msvc")),
        ("windows", "aarch64") => Some(("@openai/codex-win32-arm64", "aarch64-pc-windows-msvc")),
        _ => None,
    }
}

fn node_archive_suffix(os: &str, arch: &str) -> Option<&'static str> {
    match (os, arch) {
        ("macos", "aarch64") => Some("darwin-arm64.tar.gz"),
        ("macos", "x86_64") => Some("darwin-x64.tar.gz"),
        ("linux", "x86_64") => Some("linux-x64.tar.gz"),
        ("linux", "aarch64") => Some("linux-arm64.tar.gz"),
        ("windows", "x86_64") => Some("win-x64.zip"),
        ("windows", "aarch64") => Some("win-arm64.zip"),
        _ => None,
    }
}

fn parse_codex_platform_dep(
    latest_body: &[u8],
    os: &str,
    arch: &str,
) -> std::result::Result<(String, String, &'static str), String> {
    let Some((dep_key, target_triple)) = codex_platform_spec(os, arch) else {
        return Err(format!("Unsupported platform for native Codex install: {os}/{arch}"));
    };
    let doc: serde_json::Value = serde_json::from_slice(latest_body)
        .map_err(|_| "Could not parse @openai/codex metadata from npm registry".to_string())?;
    let version = doc
        .get("version")
        .and_then(serde_json::Value::as_str)
        .filter(|value| crate::runtime_daemon_harness_inventory::valid_latest_version(value))
        .ok_or_else(|| "Missing valid version in @openai/codex metadata".to_string())?
        .to_string();
    let spec = doc
        .get("optionalDependencies")
        .and_then(|deps| deps.get(dep_key))
        .and_then(serde_json::Value::as_str)
        .ok_or_else(|| format!("@openai/codex {version} does not publish a binary for {os}/{arch}"))?;
    let (pkg, pkg_version) = if let Some(rest) = spec.strip_prefix("npm:") {
        let (pkg, ver) = rest
            .rsplit_once('@')
            .ok_or_else(|| format!("Unexpected optionalDependency spec for {dep_key}"))?;
        (pkg, ver)
    } else {
        (dep_key, spec)
    };
    if pkg != "@openai/codex" && pkg != dep_key {
        return Err(format!("Unexpected package name in Codex platform spec: {pkg}"));
    }
    if !crate::runtime_daemon_harness_inventory::valid_latest_version(pkg_version) {
        return Err(format!("Invalid version in Codex platform spec: {pkg_version}"));
    }
    let meta_url = format!(
        "{NPM_REGISTRY_PREFIX}{}/{pkg_version}",
        pkg.replace('/', "%2f")
    );
    Ok((version, meta_url, target_triple))
}

fn parse_npm_tarball_dist(meta_body: &[u8]) -> std::result::Result<(String, Vec<u8>), String> {
    let doc: serde_json::Value = serde_json::from_slice(meta_body)
        .map_err(|_| "Could not parse platform package metadata from npm registry".to_string())?;
    let dist = doc
        .get("dist")
        .ok_or_else(|| "Platform package metadata is missing dist".to_string())?;
    let tarball = dist
        .get("tarball")
        .and_then(serde_json::Value::as_str)
        .ok_or_else(|| "Platform package metadata is missing dist.tarball".to_string())?;
    if !tarball.starts_with(NPM_REGISTRY_PREFIX) {
        return Err(format!("Refusing tarball outside npm registry: {tarball}"));
    }
    let integrity = dist
        .get("integrity")
        .and_then(serde_json::Value::as_str)
        .ok_or_else(|| "Platform package metadata is missing dist.integrity".to_string())?;
    let encoded = integrity
        .strip_prefix("sha512-")
        .ok_or_else(|| "Unsupported integrity algorithm in npm package metadata".to_string())?;
    let digest = base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .map_err(|_| "Invalid base64 SHA-512 integrity digest".to_string())?;
    if digest.len() != 64 {
        return Err("Invalid SHA-512 integrity length".to_string());
    }
    Ok((tarball.to_string(), digest))
}

fn parse_hex_sha256(hex: &str) -> Option<Vec<u8>> {
    if hex.len() != 64 || !hex.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return None;
    }
    let mut bytes = Vec::with_capacity(32);
    for chunk in hex.as_bytes().as_chunks::<2>().0 {
        let pair = std::str::from_utf8(chunk).ok()?;
        bytes.push(u8::from_str_radix(pair, 16).ok()?);
    }
    Some(bytes)
}

fn parse_nodejs_shasums(
    body: &str,
    os: &str,
    arch: &str,
) -> std::result::Result<(String, String, Vec<u8>), String> {
    let Some(suffix) = node_archive_suffix(os, arch) else {
        return Err(format!("Unsupported platform for portable Node.js: {os}/{arch}"));
    };
    let want_tail = format!("-{suffix}");
    for line in body.lines() {
        let mut parts = line.split_whitespace();
        let (Some(hash_hex), Some(filename)) = (parts.next(), parts.next()) else {
            continue;
        };
        if !filename.starts_with("node-v")
            || !filename.ends_with(&want_tail)
            || filename.contains('/')
            || filename.contains('\\')
            || filename.contains("..")
        {
            continue;
        }
        let digest = parse_hex_sha256(hash_hex)
            .ok_or_else(|| format!("Invalid SHA-256 checksum for {filename}"))?;
        let url = format!("{NODEJS_LTS_BASE_URL}{filename}");
        return Ok((filename.to_string(), url, digest));
    }
    Err(format!("Could not find Node.js LTS archive matching {suffix}"))
}

fn validate_archive_entry(entry: &str) -> std::result::Result<(), String> {
    let trimmed = entry.trim();
    if trimmed.is_empty() {
        return Ok(());
    }
    if trimmed.starts_with('/') || trimmed.starts_with('\\') {
        return Err(format!("Refusing archive with absolute path entry: {trimmed}"));
    }
    let bytes = trimmed.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return Err(format!("Refusing archive with drive-qualified entry: {trimmed}"));
    }
    if trimmed
        .split(['/', '\\'])
        .any(|segment| segment == "..")
    {
        return Err(format!("Refusing archive with parent-traversal entry: {trimmed}"));
    }
    Ok(())
}

async fn fetch_bounded_bytes(url: &str) -> std::result::Result<Vec<u8>, String> {
    let client = xmatrix_cli_core::http::client()
        .map_err(|error| format!("HTTP client unavailable: {error}"))?;
    let fetch = async {
        let mut response = client
            .get(url)
            .send()
            .await
            .map_err(|error| format!("Could not fetch {url}: {error}"))?;
        if !response.status().is_success() {
            return Err(format!("Download from {url} returned HTTP {}", response.status()));
        }
        let mut body = Vec::new();
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|error| format!("Could not read response from {url}: {error}"))?
        {
            if body.len().saturating_add(chunk.len()) > MAX_METADATA_BYTES {
                return Err(format!("Response from {url} exceeded metadata size limit"));
            }
            body.extend_from_slice(&chunk);
        }
        Ok(body)
    };
    tokio::time::timeout(METADATA_TIMEOUT, fetch)
        .await
        .map_err(|_| format!("Timed out fetching {url}"))?
}

async fn stream_download_verified(
    url: &str,
    dest: &Path,
    expected_digest: &[u8],
    hash_kind: HashKind,
) -> std::result::Result<u64, String> {
    let client = xmatrix_cli_core::http::client()
        .map_err(|error| format!("HTTP client unavailable: {error}"))?;
    let download = async {
        let mut response = client
            .get(url)
            .send()
            .await
            .map_err(|error| format!("Could not download {url}: {error}"))?;
        if !response.status().is_success() {
            return Err(format!("Download from {url} returned HTTP {}", response.status()));
        }
        let mut file = tokio::fs::File::create(dest)
            .await
            .map_err(|error| format!("Could not create {}: {error}", dest.display()))?;
        let mut sha256 = Sha256::new();
        let mut sha512 = Sha512::new();
        let mut total: u64 = 0;
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|error| format!("Download interrupted from {url}: {error}"))?
        {
            total = total.saturating_add(chunk.len() as u64);
            if total > MAX_ARCHIVE_BYTES {
                return Err(format!("Archive from {url} exceeded size limit"));
            }
            match hash_kind {
                HashKind::Sha256 => sha256.update(&chunk),
                HashKind::Sha512 => sha512.update(&chunk),
            }
            file.write_all(&chunk)
                .await
                .map_err(|error| format!("Could not write {}: {error}", dest.display()))?;
        }
        file.flush()
            .await
            .map_err(|error| format!("Could not flush {}: {error}", dest.display()))?;
        let actual = match hash_kind {
            HashKind::Sha256 => sha256.finalize().to_vec(),
            HashKind::Sha512 => sha512.finalize().to_vec(),
        };
        if actual.as_slice() != expected_digest {
            return Err(format!("Checksum verification failed for {url}"));
        }
        Ok(total)
    };
    tokio::time::timeout(DOWNLOAD_TIMEOUT, download)
        .await
        .map_err(|_| format!("Timed out downloading {url}"))?
}

fn tar_program() -> &'static str {
    if cfg!(windows) { "tar.exe" } else { "tar" }
}

async fn run_tar(args: &[&std::ffi::OsStr]) -> std::result::Result<Vec<u8>, String> {
    let mut command = Command::new(tar_program());
    command
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(0x0800_0000);
    crate::process_tree::configure_tokio_process_tree(&mut command);
    let child = command
        .spawn()
        .map_err(|error| format!("Could not start {}: {error}", tar_program()))?;
    let _tree = crate::process_tree::ProcessTreeGuard::bind_tokio_child(&child)
        .map_err(|error| format!("Could not guard {}: {error}", tar_program()))?;
    let output = tokio::time::timeout(EXTRACT_TIMEOUT, child.wait_with_output())
        .await
        .map_err(|_| "Timed out extracting archive".to_string())?
        .map_err(|error| format!("Archive extraction failed: {error}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "{} exited with {}: {}",
            tar_program(),
            output.status,
            stderr.trim()
        ));
    }
    Ok(output.stdout)
}

async fn extract_verified_archive(
    archive: &Path,
    dest: &Path,
    gzip_tar: bool,
) -> std::result::Result<(), String> {
    std::fs::create_dir_all(dest)
        .map_err(|error| format!("Could not create {}: {error}", dest.display()))?;
    let list_flag = if gzip_tar { "-tzf" } else { "-tf" };
    let list_out = run_tar(&[list_flag.as_ref(), archive.as_os_str()]).await?;
    let listing = String::from_utf8_lossy(&list_out);
    for entry in listing.lines() {
        validate_archive_entry(entry)?;
    }
    let extract_flag = if gzip_tar { "-xzf" } else { "-xf" };
    run_tar(&[
        extract_flag.as_ref(),
        archive.as_os_str(),
        "-C".as_ref(),
        dest.as_os_str(),
    ])
    .await?;
    Ok(())
}

fn atomic_swap_directory(new_dir: &Path, current_dir: &Path) -> std::result::Result<(), String> {
    let parent = current_dir
        .parent()
        .ok_or_else(|| "Invalid installation directory".to_string())?;
    std::fs::create_dir_all(parent)
        .map_err(|error| format!("Could not create {}: {error}", parent.display()))?;
    let backup = parent.join(format!(".old-{}", uuid::Uuid::new_v4()));
    let had_current = current_dir.exists();
    if had_current {
        std::fs::rename(current_dir, &backup).map_err(|error| {
            format!(
                "Could not replace existing installation at {}: {error}",
                current_dir.display()
            )
        })?;
    }
    if let Err(error) = std::fs::rename(new_dir, current_dir) {
        if had_current {
            let _ = std::fs::rename(&backup, current_dir);
        }
        return Err(format!(
            "Could not activate installation at {}: {error}",
            current_dir.display()
        ));
    }
    if had_current {
        let _ = std::fs::remove_dir_all(&backup);
    }
    // Best-effort sweep of any leftover backup directories from an interrupted swap.
    if let Ok(entries) = std::fs::read_dir(parent) {
        for entry in entries.flatten() {
            if entry
                .file_name()
                .to_str()
                .is_some_and(|name| name.starts_with(".old-"))
            {
                let _ = std::fs::remove_dir_all(entry.path());
            }
        }
    }
    Ok(())
}

fn ensure_executable(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if let Ok(meta) = std::fs::metadata(path) {
            let mut perms = meta.permissions();
            if perms.mode() & 0o111 == 0 {
                perms.set_mode(perms.mode() | 0o755);
                let _ = std::fs::set_permissions(path, perms);
            }
        }
    }
    #[cfg(not(unix))]
    let _ = path;
}

/// Checks whether `launcher` resolves inside xMatrix's managed native Codex root.
pub(crate) fn is_managed_codex_launcher(launcher: &Path) -> bool {
    let Some(root) = xmatrix_cli_agent::codex_native_install_root() else {
        return false;
    };
    if launcher.starts_with(&root) {
        return true;
    }
    match (std::fs::canonicalize(launcher), std::fs::canonicalize(&root)) {
        (Ok(canon_launcher), Ok(canon_root)) => canon_launcher.starts_with(&canon_root),
        _ => false,
    }
}

fn refresh_unix_codex_symlink(root: &Path, binary: &Path) {
    #[cfg(unix)]
    {
        let Some(home) = xmatrix_cli_agent::user_home_dir() else {
            return;
        };
        let local_bin = home.join(".local").join("bin");
        let link = local_bin.join("codex");
        if let Ok(meta) = std::fs::symlink_metadata(&link) {
            if !meta.file_type().is_symlink() {
                return;
            }
            let points_into_managed = std::fs::read_link(&link)
                .ok()
                .is_some_and(|target| target.starts_with(root))
                || is_managed_codex_launcher(&link);
            if !points_into_managed {
                return;
            }
            let _ = std::fs::remove_file(&link);
        }
        if std::fs::create_dir_all(&local_bin).is_ok() {
            let _ = std::os::unix::fs::symlink(binary, &link);
        }
    }
    #[cfg(not(unix))]
    let _ = (root, binary);
}

fn remove_unix_codex_symlink_if_managed(root: &Path) {
    #[cfg(unix)]
    {
        let Some(home) = xmatrix_cli_agent::user_home_dir() else {
            return;
        };
        let link = home.join(".local").join("bin").join("codex");
        if let Ok(meta) = std::fs::symlink_metadata(&link)
            && meta.file_type().is_symlink()
        {
            let points_into_managed = std::fs::read_link(&link)
                .ok()
                .is_some_and(|target| target.starts_with(root))
                || is_managed_codex_launcher(&link);
            if points_into_managed {
                let _ = std::fs::remove_file(&link);
            }
        }
    }
    #[cfg(not(unix))]
    let _ = root;
}

/// Installs or updates Codex CLI using OpenAI's official native binary bundle
/// from `registry.npmjs.org/@openai/codex` without requiring Node.js or `npm`.
pub(crate) async fn install_or_update_codex_native(
    action: HarnessAction,
) -> HarnessActionResult {
    match install_or_update_codex_native_inner().await {
        Ok(summary) => {
            let mut ok = result("codex", action, HarnessActionStatus::Succeeded);
            ok.exit_code = Some(0);
            with_tail(ok, &summary)
        }
        Err(error) => with_tail(
            result("codex", action, HarnessActionStatus::Failed),
            &error,
        ),
    }
}

async fn download_and_extract_in_staging(
    root: &Path,
    archive_name: &str,
    url: &str,
    expected_digest: &[u8],
    hash_kind: HashKind,
    gzip_tar: bool,
) -> std::result::Result<(PathBuf, PathBuf), String> {
    std::fs::create_dir_all(root)
        .map_err(|error| format!("Could not create {}: {error}", root.display()))?;
    let staging = root.join(format!(".staging-{}", uuid::Uuid::new_v4()));
    let prepared = async {
        std::fs::create_dir_all(&staging)
            .map_err(|error| format!("Could not create staging dir: {error}"))?;
        let archive = staging.join(archive_name);
        stream_download_verified(url, &archive, expected_digest, hash_kind).await?;
        let extracted = staging.join("extracted");
        extract_verified_archive(&archive, &extracted, gzip_tar).await?;
        Ok(extracted)
    }
    .await;
    match prepared {
        Ok(extracted) => Ok((staging, extracted)),
        Err(error) => {
            let _ = std::fs::remove_dir_all(&staging);
            Err(error)
        }
    }
}

async fn install_or_update_codex_native_inner() -> std::result::Result<String, String> {
    let root = xmatrix_cli_agent::codex_native_install_root()
        .ok_or_else(|| "Could not determine local application data directory".to_string())?;
    let latest_body = fetch_bounded_bytes(CODEX_LATEST_URL).await?;
    let (version, platform_meta_url, target_triple) =
        parse_codex_platform_dep(&latest_body, std::env::consts::OS, std::env::consts::ARCH)?;
    let platform_body = fetch_bounded_bytes(&platform_meta_url).await?;
    let (tarball_url, expected_sha512) = parse_npm_tarball_dist(&platform_body)?;

    let (staging, extracted) = download_and_extract_in_staging(
        &root,
        "codex.tgz",
        &tarball_url,
        &expected_sha512,
        HashKind::Sha512,
        true,
    )
    .await?;
    let outcome = (|| {
        let vendor_dir = extracted.join("package").join("vendor").join(target_triple);
        let bin_name = if cfg!(windows) { "codex.exe" } else { "codex" };
        let staged_bin = vendor_dir.join("bin").join(bin_name);
        if !staged_bin.is_file() {
            return Err(format!(
                "Downloaded Codex package did not contain expected binary {}",
                staged_bin.display()
            ));
        }
        ensure_executable(&staged_bin);
        let current = root.join("current");
        atomic_swap_directory(&vendor_dir, &current)?;
        let active_bin = current.join("bin").join(bin_name);
        refresh_unix_codex_symlink(&root, &active_bin);
        Ok(format!(
            "Installed Codex {version} ({target_triple}) to {}.",
            active_bin.display()
        ))
    })();
    let _ = std::fs::remove_dir_all(&staging);
    outcome
}

/// Removes a standalone Unix user-local Codex launcher at `~/.local/bin/codex`
/// (and its sibling `codex-code-mode-host` binary, if present) when it matches
/// the resolved launcher. Returns `Ok(Some(path))` if removed, `Ok(None)` if
/// the launcher lives elsewhere or is a directory.
pub(crate) fn uninstall_unix_user_local_codex(
    launcher: &Path,
) -> std::result::Result<Option<PathBuf>, String> {
    #[cfg(unix)]
    {
        let Some(home) = xmatrix_cli_agent::user_home_dir() else {
            return Ok(None);
        };
        let local_bin = home.join(".local").join("bin");
        let expected = local_bin.join("codex");
        let matches_expected = launcher == expected
            || (launcher.file_name() == Some(std::ffi::OsStr::new("codex"))
                && launcher
                    .parent()
                    .and_then(|parent| std::fs::canonicalize(parent).ok())
                    .zip(std::fs::canonicalize(&local_bin).ok())
                    .is_some_and(|(left, right)| left == right));
        if !matches_expected {
            return Ok(None);
        }
        let Ok(meta) = std::fs::symlink_metadata(&expected) else {
            return Ok(None);
        };
        if meta.file_type().is_dir() {
            return Ok(None);
        }
        std::fs::remove_file(&expected)
            .map_err(|error| format!("Could not remove {}: {error}", expected.display()))?;
        let sibling = local_bin.join("codex-code-mode-host");
        if let Ok(sibling_meta) = std::fs::symlink_metadata(&sibling)
            && !sibling_meta.file_type().is_dir()
        {
            let _ = std::fs::remove_file(&sibling);
        }
        Ok(Some(expected))
    }
    #[cfg(not(unix))]
    {
        let _ = launcher;
        Ok(None)
    }
}

/// Removes xMatrix's managed native Codex installation, if present.
/// Returns `Ok(true)` if a managed installation was removed, `Ok(false)` if none existed.
pub(crate) fn uninstall_codex_native() -> std::result::Result<bool, String> {
    let Some(root) = xmatrix_cli_agent::codex_native_install_root() else {
        return Ok(false);
    };
    let current = root.join("current");
    let existed = current.exists();
    remove_unix_codex_symlink_if_managed(&root);
    if existed {
        std::fs::remove_dir_all(&current)
            .map_err(|error| format!("Could not remove {}: {error}", current.display()))?;
    }
    Ok(existed)
}

fn managed_npm_path() -> Option<PathBuf> {
    let bin_dir = xmatrix_cli_agent::managed_node_bin_dir()?;
    let npm = bin_dir.join(if cfg!(windows) { "npm.cmd" } else { "npm" });
    npm.is_file().then_some(npm)
}

/// Ensures an isolated official Node.js v22 LTS runtime is installed under
/// xMatrix's local data directory and returns its `npm` executable path.
pub(crate) async fn ensure_managed_npm() -> std::result::Result<PathBuf, String> {
    if let Some(existing) = managed_npm_path() {
        return Ok(existing);
    }
    let _guard = MANAGED_NODE_LOCK.lock().await;
    if let Some(existing) = managed_npm_path() {
        return Ok(existing);
    }

    let root = xmatrix_cli_agent::managed_node_install_root()
        .ok_or_else(|| "Could not determine local application data directory".to_string())?;
    let shasums_url = format!("{NODEJS_LTS_BASE_URL}SHASUMS256.txt");
    let shasums_bytes = fetch_bounded_bytes(&shasums_url).await?;
    let shasums_text = String::from_utf8_lossy(&shasums_bytes);
    let (filename, archive_url, expected_sha256) =
        parse_nodejs_shasums(&shasums_text, std::env::consts::OS, std::env::consts::ARCH)?;

    let is_gzip_tar = filename.ends_with(".tar.gz");
    let (staging, extracted) = download_and_extract_in_staging(
        &root,
        &filename,
        &archive_url,
        &expected_sha256,
        HashKind::Sha256,
        is_gzip_tar,
    )
    .await?;
    let outcome = (|| {
        let top_dir_name = filename
            .strip_suffix(".tar.gz")
            .or_else(|| filename.strip_suffix(".zip"))
            .ok_or_else(|| format!("Unexpected Node.js archive name: {filename}"))?;
        let staged_root = extracted.join(top_dir_name);
        let npm_rel = if cfg!(windows) {
            PathBuf::from("npm.cmd")
        } else {
            PathBuf::from("bin").join("npm")
        };
        if !staged_root.join(&npm_rel).is_file() {
            return Err(format!(
                "Downloaded Node.js archive did not contain {}",
                npm_rel.display()
            ));
        }
        let current = root.join("current");
        atomic_swap_directory(&staged_root, &current)?;
        let active_npm = current.join(npm_rel);
        ensure_executable(&active_npm);
        Ok(active_npm)
    })();
    let _ = std::fs::remove_dir_all(&staging);
    outcome
}

async fn bootstrap_tool_via_installer(
    lock: &'static Mutex<()>,
    tool_name: &str,
    unix_shell: &str,
    unix_script: &str,
    windows_script: &str,
) -> std::result::Result<PathBuf, String> {
    if let Some(found) =
        crate::runtime_daemon_harness_inventory::resolve_non_launcher_program(tool_name)
    {
        return Ok(found);
    }
    let _guard = lock.lock().await;
    if let Some(found) =
        crate::runtime_daemon_harness_inventory::resolve_non_launcher_program(tool_name)
    {
        return Ok(found);
    }
    let (shell, args): (&str, Vec<&str>) = if cfg!(windows) {
        ("powershell", vec!["-NoProfile", "-Command", windows_script])
    } else {
        (unix_shell, vec!["-c", unix_script])
    };
    let program = crate::runtime_daemon_harness_inventory::resolve_non_launcher_program(shell)
        .ok_or_else(|| format!("Could not find `{shell}` to install `{tool_name}`"))?;
    let child = crate::runtime_daemon_harness_inventory::harness_command(&program, &args)
        .spawn()
        .map_err(|error| format!("Could not start `{shell}` to install `{tool_name}`: {error}"))?;
    let _tree = crate::process_tree::ProcessTreeGuard::bind_tokio_child(&child)
        .map_err(|error| format!("Could not guard `{tool_name}` installer: {error}"))?;
    let output = tokio::time::timeout(DOWNLOAD_TIMEOUT, child.wait_with_output())
        .await
        .map_err(|_| format!("Timed out installing `{tool_name}`"))?
        .map_err(|error| format!("`{tool_name}` installer failed: {error}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        let detail = if !stderr.trim().is_empty() {
            stderr.trim()
        } else {
            stdout.trim()
        };
        return Err(format!(
            "`{tool_name}` installer exited with {}: {detail}",
            output.status
        ));
    }
    crate::runtime_daemon_harness_inventory::resolve_non_launcher_program(tool_name).ok_or_else(
        || format!("`{tool_name}` installer completed, but `{tool_name}` was still not found on PATH"),
    )
}

/// Ensures `bun` is installed via its official installer when a bun-based
/// harness (such as `omp`) runs on a machine without `bun`.
pub(crate) async fn ensure_managed_bun() -> std::result::Result<PathBuf, String> {
    bootstrap_tool_via_installer(
        &MANAGED_BUN_LOCK,
        "bun",
        "bash",
        "curl -fsSL https://bun.sh/install | bash",
        "irm 'https://bun.sh/install.ps1' | iex",
    )
    .await
}

/// Ensures `uv` is installed via its official installer when a uv-based
/// harness (such as Mistral Vibe on Windows) runs on a machine without `uv`.
pub(crate) async fn ensure_managed_uv() -> std::result::Result<PathBuf, String> {
    bootstrap_tool_via_installer(
        &MANAGED_UV_LOCK,
        "uv",
        "sh",
        "curl -LsSf https://astral.sh/uv/install.sh | sh",
        "irm 'https://astral.sh/uv/install.ps1' | iex",
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_codex_platform_dep_and_dist_integrity() {
        let latest = br#"{
            "name": "@openai/codex",
            "version": "0.177.4",
            "optionalDependencies": {
                "@openai/codex-darwin-arm64": "npm:@openai/codex@0.177.4-darwin-arm64",
                "@openai/codex-win32-x64": "npm:@openai/codex@0.177.4-win32-x64"
            }
        }"#;
        let (version, meta_url, triple) =
            parse_codex_platform_dep(latest, "macos", "aarch64").unwrap();
        assert_eq!(version, "0.177.4");
        assert_eq!(
            meta_url,
            "https://registry.npmjs.org/@openai%2fcodex/0.177.4-darwin-arm64"
        );
        assert_eq!(triple, "aarch64-apple-darwin");

        let digest_bytes = [7u8; 64];
        let encoded = base64::engine::general_purpose::STANDARD.encode(digest_bytes);
        let meta = serde_json::json!({
            "dist": {
                "tarball": "https://registry.npmjs.org/@openai/codex/-/codex-0.177.4-darwin-arm64.tgz",
                "integrity": format!("sha512-{encoded}")
            }
        });
        let (tarball, digest) = parse_npm_tarball_dist(&serde_json::to_vec(&meta).unwrap()).unwrap();
        assert!(tarball.starts_with(NPM_REGISTRY_PREFIX));
        assert_eq!(digest, digest_bytes);

        let evil = serde_json::json!({
            "dist": {
                "tarball": "https://evil.example/codex.tgz",
                "integrity": format!("sha512-{encoded}")
            }
        });
        assert!(parse_npm_tarball_dist(&serde_json::to_vec(&evil).unwrap()).is_err());
    }

    #[test]
    fn parses_nodejs_shasums_for_macos_linux_and_windows() {
        let shasums = "\
3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b  node-v22.24.0-darwin-arm64.tar.gz
041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463  node-v22.24.0-linux-x64.tar.gz
4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366  node-v22.24.0-win-x64.zip
";
        let (mac_file, mac_url, mac_hash) =
            parse_nodejs_shasums(shasums, "macos", "aarch64").unwrap();
        assert_eq!(mac_file, "node-v22.24.0-darwin-arm64.tar.gz");
        assert_eq!(
            mac_url,
            "https://nodejs.org/dist/latest-v22.x/node-v22.24.0-darwin-arm64.tar.gz"
        );
        assert_eq!(mac_hash.len(), 32);

        let (win_file, _, win_hash) = parse_nodejs_shasums(shasums, "windows", "x86_64").unwrap();
        assert_eq!(win_file, "node-v22.24.0-win-x64.zip");
        assert_eq!(win_hash.len(), 32);
    }

    #[test]
    fn validate_archive_entry_blocks_traversal_and_absolute_paths() {
        assert!(validate_archive_entry("package/vendor/aarch64-apple-darwin/bin/codex").is_ok());
        assert!(validate_archive_entry("/etc/passwd").is_err());
        assert!(validate_archive_entry("\\Windows\\System32\\cmd.exe").is_err());
        assert!(validate_archive_entry("package/../../evil").is_err());
        assert!(validate_archive_entry("C:evil.exe").is_err());
    }
}
