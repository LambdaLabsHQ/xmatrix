//! Git credential helper backed by the Space's GitHub connector.
//!
//! Git asks this helper for a password instead of reading one from the host, so
//! a machine that runs agents for several Spaces never needs a GitHub login of
//! its own. Each answer is a short-lived token for exactly the repository Git
//! named, which is what keeps two Spaces on one machine out of each other's
//! repositories.
//!
//! The parsing here is deliberately strict. Git only sends the repository path
//! when `credential.useHttpPath=true` is set on the invocation; without it we
//! would know the host but not the repository, and the only credential we could
//! ask for would cover the whole installation. Answering nothing is the correct
//! outcome in that case -- a widened token would still work, which is exactly
//! why it would go unnoticed.

use std::collections::BTreeMap;
use std::time::Duration;

use serde::Deserialize;

use crate::daemon_auth::{load_broker_state, normalize_loopback_broker_url};
use crate::error::{CliError, Result};

tokio::task_local! {
    static SCOPED_GIT_CREDENTIAL_CAPABILITY: String;
}

/// The username GitHub expects alongside an installation token.
pub(crate) const INSTALLATION_TOKEN_USERNAME: &str = "x-access-token";

pub const GIT_CREDENTIAL_PATH: &str = "/git/credential";
pub const GIT_CREDENTIAL_CAPABILITY_HEADER: &str = "x-xmatrix-git-credential-capability";
/// Issued per run, so it travels in that run's environment rather than any file.
pub const GIT_CREDENTIAL_CAPABILITY_ENV: &str = "XMATRIX_GIT_CREDENTIAL_CAPABILITY";
const DAEMON_AUTH_URL_ENV: &str = "XMATRIX_DAEMON_AUTH_URL";

const GITHUB_HOST: &str = "github.com";

/// What Git asked for, once we have decided we can answer it.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CredentialRequest {
    pub owner: String,
    pub repo: String,
}

impl CredentialRequest {
    pub fn repository(&self) -> String {
        format!("{}/{}", self.owner, self.repo)
    }
}

/// Why a request produced no credential. Each of these is a normal outcome that
/// leaves Git to fall back on its own machinery, not an error to report.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CredentialDeclined {
    /// Not GitHub over HTTPS; nothing here applies.
    NotGitHub,
    /// Git did not send a repository path, so any token we asked for would be
    /// broader than the operation being performed.
    MissingRepositoryPath,
}

pub(crate) type CredentialDecision = std::result::Result<CredentialRequest, CredentialDeclined>;

/// Repositories whose earlier history was retired to a private backup when they
/// were published, each with the root commit of that retired history. A checkout
/// made before the switch still holds those commits; one push of an old branch
/// from it would publish all of them, and nothing on GitHub can refuse that push
/// for a public repository. So the helper refuses it the credential instead.
const RETIRED_HISTORY_ROOTS: &[(&str, &str)] = &[(
    "LambdaLabsHQ/xmatrix",
    "858e515ebaf0b4acc64a08b8364c7e69dd0d6e8b",
)];

/// Whether the repository Git is working in still holds the retired history of
/// `repository`. Git runs its credential helper from inside that repository.
pub fn holds_retired_history(repository: &str, cwd: &std::path::Path) -> bool {
    RETIRED_HISTORY_ROOTS
        .iter()
        .filter(|(name, _)| name.eq_ignore_ascii_case(repository))
        .any(|(_, root)| holds_commit(root, cwd))
}

fn holds_commit(commit: &str, cwd: &std::path::Path) -> bool {
    let mut command = std::process::Command::new("git");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt as _;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    // Never trigger a promisor lazy-fetch on partial clones (`--filter=blob:none`):
    // probing a missing retired root must inspect local objects only.
    command
        .args(["cat-file", "-e", &format!("{commit}^{{commit}}")])
        .env("GIT_NO_LAZY_FETCH", "1")
        .current_dir(cwd)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .is_ok_and(|status| status.success())
}

/// Parse the `key=value` block Git writes to a helper's stdin.
///
/// Git terminates the block with a blank line and may send a key more than
/// once; last value wins, which matches how Git itself reads helper output.
pub fn parse_credential_input(input: &str) -> BTreeMap<String, String> {
    let mut values = BTreeMap::new();
    for line in input.lines() {
        if line.is_empty() {
            break;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        values.insert(key.trim().to_string(), value.trim().to_string());
    }
    values
}

/// Decide whether this request is one we can answer, and for which repository.
pub fn decide_credential(values: &BTreeMap<String, String>) -> CredentialDecision {
    let protocol = values.get("protocol").map(String::as_str).unwrap_or("");
    let host = values.get("host").map(String::as_str).unwrap_or("");
    if protocol != "https" || !host_is_github(host) {
        return Err(CredentialDeclined::NotGitHub);
    }

    let path = values.get("path").map(String::as_str).unwrap_or("");
    parse_repository_path(path).ok_or(CredentialDeclined::MissingRepositoryPath)
}

/// GitHub is reached at exactly `github.com`; a port suffix is still the same
/// host. Anything else -- an enterprise install, a look-alike -- is not ours to
/// answer for.
fn host_is_github(host: &str) -> bool {
    let host = host.split_once(':').map(|(name, _)| name).unwrap_or(host);
    host.eq_ignore_ascii_case(GITHUB_HOST)
}

/// Extract `owner/repo` from the path Git sends, which looks like
/// `LambdaLabsHQ/xmatrix.git` or `LambdaLabsHQ/xmatrix`.
fn parse_repository_path(path: &str) -> Option<CredentialRequest> {
    let trimmed = path.trim_matches('/');
    if trimmed.is_empty() {
        return None;
    }
    let mut segments = trimmed.split('/');
    let owner = segments.next()?;
    let repo = segments.next()?;
    // A deeper path is not a repository root and must not be guessed at.
    if segments.next().is_some() {
        return None;
    }
    let repo = repo.strip_suffix(".git").unwrap_or(repo);
    if !is_path_segment(owner) || !is_path_segment(repo) {
        return None;
    }
    Some(CredentialRequest {
        owner: owner.to_string(),
        repo: repo.to_string(),
    })
}

fn is_path_segment(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 100
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
}

/// Render the answer Git expects on stdout.
pub fn format_credential_output(token: &str) -> String {
    format!("username={INSTALLATION_TOKEN_USERNAME}\npassword={token}\n")
}

/// How Git must be told to run this binary as a credential helper.
pub fn git_credential_helper_command(executable: &std::path::Path) -> String {
    // Git runs a `!`-prefixed helper through a shell, and on Windows that shell
    // is sh, where backslashes are escape characters. A native path there is
    // silently not runnable: Git reports no credential and falls back exactly as
    // if no helper were configured. Forward slashes are understood on both
    // platforms; the quotes carry paths containing spaces.
    let path = executable.display().to_string().replace('\\', "/");
    format!("\"{path}\" git-credential")
}

/// The `-c` arguments that make Git ask this helper and nothing else.
///
/// Applied only where a run actually holds a grant. Two of these three are
/// load-bearing in ways that are easy to lose:
///
/// - The empty `credential.helper` first clears whatever the host configured --
///   a keychain, `gh`'s helper, a stored credential. Without it Git may satisfy
///   the request from the machine's own GitHub login, and a run would reach
///   repositories its Space was never given.
/// - `credential.useHttpPath` is what makes Git send the repository at all.
///   Without it the helper sees only `github.com` and cannot ask for a token
///   narrower than the whole installation.
pub fn git_credential_config_args(helper_command: &str) -> Vec<String> {
    vec![
        "-c".to_string(),
        "credential.helper=".to_string(),
        "-c".to_string(),
        format!("credential.helper=!{helper_command}"),
        "-c".to_string(),
        "credential.useHttpPath=true".to_string(),
    ]
}

/// Run `fut` with a grant that Git child processes of this task should use.
///
/// The daemon process itself must not take a process-wide capability: concurrent
/// spawns for different Spaces would then share one grant. A task-local value
/// is inherited only by git/helper children launched from this spawn.
pub async fn with_scoped_capability<F>(capability: Option<String>, fut: F) -> F::Output
where
    F: std::future::Future,
{
    match capability {
        Some(capability) => {
            SCOPED_GIT_CREDENTIAL_CAPABILITY
                .scope(capability, fut)
                .await
        }
        None => fut.await,
    }
}

/// Grant for this spawn task, else the process environment (child helper path).
pub fn scoped_or_env_capability() -> Option<String> {
    if let Ok(capability) = SCOPED_GIT_CREDENTIAL_CAPABILITY.try_with(Clone::clone)
        && !capability.trim().is_empty()
    {
        return Some(capability);
    }
    crate::run_env::var(GIT_CREDENTIAL_CAPABILITY_ENV)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

/// The operations Git invokes a helper with.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CredentialOperation {
    Get,
    Store,
    Erase,
}

pub fn parse_credential_operation(value: &str) -> Result<CredentialOperation> {
    match value.trim() {
        "get" => Ok(CredentialOperation::Get),
        "store" => Ok(CredentialOperation::Store),
        "erase" => Ok(CredentialOperation::Erase),
        other => Err(CliError::Auth(format!(
            "Unsupported git credential operation: {other}"
        ))),
    }
}

#[derive(Deserialize)]
struct RepositoryTokenResponse {
    token: Option<String>,
}

/// Ask the local daemon for a token covering one repository.
///
/// The capability arrives through this process's environment, issued to this
/// run alone. It is deliberately not read from the machine-wide broker state
/// file: that file is shared by every run on the host, so a capability stored
/// there would be a capability every run holds, and the Space each run is
/// confined to would stop meaning anything.
///
/// Returns `Ok(None)` whenever the daemon simply cannot answer -- no capability
/// issued, daemon not running, too old to know this route, or unwilling to grant
/// this repository. Git then falls back to its own credential machinery, which
/// is the same behaviour as having no helper installed.
pub async fn request_repository_token(repository: &str) -> Result<Option<String>> {
    let Some(capability) = crate::run_env::var(GIT_CREDENTIAL_CAPABILITY_ENV)
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
    else {
        return Ok(None);
    };
    let Some(url) = broker_url_for_git_credentials().await? else {
        return Ok(None);
    };
    request_repository_token_from(&url, &capability, repository).await
}

/// The broker address may come from this run's environment, the same way the
/// existing auth broker is handed to agents. The machine-wide state file is the
/// fallback for callers inside the daemon itself.
async fn broker_url_for_git_credentials() -> Result<Option<String>> {
    if let Ok(url) = crate::run_env::var(DAEMON_AUTH_URL_ENV)
        && !url.trim().is_empty()
    {
        return Ok(Some(url.trim().to_string()));
    }
    Ok(load_broker_state().await?.map(|state| state.url))
}

async fn request_repository_token_from(
    broker_url: &str,
    capability: &str,
    repository: &str,
) -> Result<Option<String>> {
    if capability.len() > 256
        || !capability
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
    {
        return Err(CliError::Auth(
            "Invalid local daemon git credential capability".into(),
        ));
    }
    let Some(url) = normalize_loopback_broker_url(broker_url) else {
        return Err(CliError::Auth(
            "Invalid local daemon auth broker URL".into(),
        ));
    };
    let address = url
        .strip_prefix("http://")
        .ok_or_else(|| CliError::Auth("Invalid local daemon auth broker URL".into()))?;

    let body = serde_json::json!({ "repository": repository }).to_string();
    let request = format!(
        "POST {GIT_CREDENTIAL_PATH} HTTP/1.1\r\nhost: {address}\r\n{GIT_CREDENTIAL_CAPABILITY_HEADER}: {capability}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
        body.len()
    );
    let Some(response) = crate::daemon_control::send_loopback_http(
        address,
        request.as_bytes(),
        b"",
        Duration::from_secs(10),
        None,
    )
    .await
    else {
        return Ok(None);
    };

    let response = String::from_utf8_lossy(&response);
    let status = crate::daemon_control::http_response_status(&response)
        .ok_or_else(|| CliError::Auth("Malformed local daemon credential response".into()))?;
    if !(200..300).contains(&status) {
        return Ok(None);
    }
    let payload = response
        .split_once("\r\n\r\n")
        .map(|(_, body)| body)
        .ok_or_else(|| CliError::Auth("Malformed local daemon credential response".into()))?;
    let payload: RepositoryTokenResponse = serde_json::from_str(payload)?;
    Ok(payload
        .token
        .map(|token| token.trim().to_string())
        .filter(|token| !token.is_empty()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{http_json, spawn_http_replies};
    use xmatrix_test_support::{TempDir, git};

    fn git_out(cwd: &std::path::Path, args: &[&str]) -> String {
        let out = git::command()
            .current_dir(cwd)
            .args(args)
            .env("GIT_AUTHOR_NAME", "t")
            .env("GIT_AUTHOR_EMAIL", "t@example.com")
            .env("GIT_COMMITTER_NAME", "t")
            .env("GIT_COMMITTER_EMAIL", "t@example.com")
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "git {args:?}: {}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8(out.stdout).unwrap().trim().to_string()
    }

    #[test]
    fn retired_commit_check_matches_local_commits_without_lazy_fetching_promisor() {
        let dir = TempDir::new("xm-retired");
        git_out(&dir, &["init", "-q"]);
        git_out(&dir, &["commit", "-q", "--allow-empty", "-m", "old root"]);
        let old_root = git_out(&dir, &["rev-parse", "HEAD"]);
        assert!(holds_commit(&old_root, &dir));
        assert!(!holds_commit(
            "858e515ebaf0b4acc64a08b8364c7e69dd0d6e8b",
            &dir
        ));
        assert!(!holds_retired_history("LambdaLabsHQ/xmatrix", &dir));
        assert!(!holds_retired_history("other/repo", &dir));

        let root = TempDir::new("xm-retired-promisor");
        let (remote, seed, clone) = (
            root.join("remote.git"),
            root.join("seed"),
            root.join("clone"),
        );
        std::fs::create_dir_all(&seed).unwrap();
        git_out(&root, &["init", "-q", "--bare", remote.to_str().unwrap()]);
        git_out(&remote, &["config", "uploadpack.allowFilter", "true"]);
        git_out(
            &remote,
            &["config", "uploadpack.allowAnySHA1InWant", "true"],
        );
        git_out(&seed, &["init", "-q", "-b", "retired"]);
        git_out(
            &seed,
            &["commit", "-q", "--allow-empty", "-m", "retired root"],
        );
        let retired = git_out(&seed, &["rev-parse", "HEAD"]);
        git_out(
            &seed,
            &["remote", "add", "origin", remote.to_str().unwrap()],
        );
        git_out(&seed, &["push", "-q", "origin", "retired"]);
        git_out(&seed, &["checkout", "-q", "--orphan", "main"]);
        git_out(
            &seed,
            &["commit", "-q", "--allow-empty", "-m", "public root"],
        );
        git_out(&seed, &["push", "-q", "origin", "main"]);
        git_out(&remote, &["symbolic-ref", "HEAD", "refs/heads/main"]);
        let clone_args = [
            "clone",
            "-q",
            "--no-local",
            "--single-branch",
            "--branch",
            "main",
            "--filter=blob:none",
            remote.to_str().unwrap(),
            clone.to_str().unwrap(),
        ];
        git_out(&root, &clone_args);
        assert!(!holds_commit(&retired, &clone));
    }

    #[test]
    fn credential_input_decision_output_and_operations() {
        let parsed = parse_credential_input(
            "protocol=https\nhost=github.com\npath=LambdaLabsHQ/xmatrix.git\n\nignored=yes\n",
        );
        assert_eq!(parsed.get("protocol").map(String::as_str), Some("https"));
        assert_eq!(parsed.get("host").map(String::as_str), Some("github.com"));
        assert_eq!(parsed.get("ignored"), None);

        let decide = |proto: &str, host: &str, path: Option<&str>| {
            let mut raw = format!("protocol={proto}\nhost={host}\n");
            if let Some(p) = path {
                raw.push_str(&format!("path={p}\n"));
            }
            decide_credential(&parse_credential_input(&raw)).map(|r| r.repository().to_string())
        };
        let cases: &[(
            &str,
            &str,
            Option<&str>,
            std::result::Result<&str, CredentialDeclined>,
        )] = &[
            (
                "https",
                "github.com",
                Some("LambdaLabsHQ/xmatrix.git"),
                Ok("LambdaLabsHQ/xmatrix"),
            ),
            (
                "https",
                "github.com",
                Some("LambdaLabsHQ/xmatrix"),
                Ok("LambdaLabsHQ/xmatrix"),
            ),
            (
                "https",
                "github.com:443",
                Some("LambdaLabsHQ/xmatrix.git"),
                Ok("LambdaLabsHQ/xmatrix"),
            ),
            (
                "https",
                "github.com",
                None,
                Err(CredentialDeclined::MissingRepositoryPath),
            ),
            (
                "https",
                "github.com",
                Some("LambdaLabsHQ"),
                Err(CredentialDeclined::MissingRepositoryPath),
            ),
            (
                "https",
                "github.com",
                Some("LambdaLabsHQ/xmatrix/extra"),
                Err(CredentialDeclined::MissingRepositoryPath),
            ),
            (
                "https",
                "github.com",
                Some("/"),
                Err(CredentialDeclined::MissingRepositoryPath),
            ),
            (
                "https",
                "github.com",
                Some(""),
                Err(CredentialDeclined::MissingRepositoryPath),
            ),
            (
                "https",
                "gitlab.com",
                Some("LambdaLabsHQ/xmatrix.git"),
                Err(CredentialDeclined::NotGitHub),
            ),
            (
                "https",
                "github.com.evil.test",
                Some("LambdaLabsHQ/xmatrix.git"),
                Err(CredentialDeclined::NotGitHub),
            ),
            (
                "https",
                "ghe.internal",
                Some("LambdaLabsHQ/xmatrix.git"),
                Err(CredentialDeclined::NotGitHub),
            ),
            (
                "http",
                "github.com",
                Some("LambdaLabsHQ/xmatrix.git"),
                Err(CredentialDeclined::NotGitHub),
            ),
        ];
        for (proto, host, path, expected) in cases {
            assert_eq!(decide(proto, host, *path), expected.map(str::to_string));
        }

        assert_eq!(
            format_credential_output("ghs_example"),
            "username=x-access-token\npassword=ghs_example\n"
        );
        for (op, expected) in [
            ("get", CredentialOperation::Get),
            ("store", CredentialOperation::Store),
            ("erase", CredentialOperation::Erase),
        ] {
            assert_eq!(parse_credential_operation(op).unwrap(), expected);
        }
        assert!(parse_credential_operation("approve").is_err());
    }

    #[tokio::test]
    async fn broker_token_requests_and_scoped_grants() {
        let (addr, _, server) =
            spawn_http_replies(vec![http_json("200 OK", r#"{"token":"ghs_from_daemon"}"#)]).await;
        let token = request_repository_token_from(
            &format!("http://{addr}"),
            "grant-test",
            "LambdaLabsHQ/xmatrix",
        )
        .await
        .unwrap();
        assert_eq!(token.as_deref(), Some("ghs_from_daemon"));
        let req = &server.await.unwrap()[0];
        assert!(req.starts_with("POST /git/credential HTTP/1.1"));
        assert!(
            req.to_ascii_lowercase()
                .contains("x-xmatrix-git-credential-capability: grant-test")
        );
        assert!(req.contains(r#"{"repository":"LambdaLabsHQ/xmatrix"}"#));
        assert!(!req.contains("spaceId") && !req.contains("channelId"));

        let (addr, _, server) = spawn_http_replies(vec![http_json(
            "403 Forbidden",
            r#"{"error":"repository not granted"}"#,
        )])
        .await;
        assert_eq!(
            request_repository_token_from(
                &format!("http://{addr}"),
                "grant-test",
                "OtherOrg/secrets"
            )
            .await
            .unwrap(),
            None
        );
        server.await.unwrap();

        assert!(
            request_repository_token_from("http://127.0.0.1:1", "not a token", "a/b")
                .await
                .is_err()
        );

        let before = scoped_or_env_capability();
        let inside = with_scoped_capability(Some("cap-spawn".into()), async {
            scoped_or_env_capability()
        })
        .await;
        assert_eq!(inside.as_deref(), Some("cap-spawn"));
        assert_eq!(scoped_or_env_capability(), before);
    }
}
