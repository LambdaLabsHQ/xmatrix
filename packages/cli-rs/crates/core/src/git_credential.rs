//! Git credential helper backed by the Space's GitHub connector.

use std::collections::BTreeMap;
use std::time::Duration;

use serde::Deserialize;

use crate::daemon_auth::load_broker_state;
use crate::error::{CliError, Result};

tokio::task_local! {
    static SCOPED_GIT_CREDENTIAL_CAPABILITY: String;
}

pub(crate) const INSTALLATION_TOKEN_USERNAME: &str = "x-access-token";
pub const GIT_CREDENTIAL_PATH: &str = "/git/credential";
pub const GIT_CREDENTIAL_CAPABILITY_HEADER: &str = "x-xmatrix-git-credential-capability";
pub const GIT_CREDENTIAL_CAPABILITY_ENV: &str = "XMATRIX_GIT_CREDENTIAL_CAPABILITY";
const DAEMON_AUTH_URL_ENV: &str = "XMATRIX_DAEMON_AUTH_URL";
const GITHUB_HOST: &str = "github.com";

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

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CredentialDeclined {
    NotGitHub,
    MissingRepositoryPath,
}

pub(crate) type CredentialDecision = std::result::Result<CredentialRequest, CredentialDeclined>;

const RETIRED_HISTORY_ROOTS: &[(&str, &str)] = &[(
    "LambdaLabsHQ/xmatrix",
    "858e515ebaf0b4acc64a08b8364c7e69dd0d6e8b",
)];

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
        command.creation_flags(0x0800_0000);
    }
    command
        .args(["cat-file", "-e", &format!("{commit}^{{commit}}")])
        .env("GIT_NO_LAZY_FETCH", "1")
        .current_dir(cwd)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
}

pub fn parse_credential_input(input: &str) -> BTreeMap<String, String> {
    input
        .lines()
        .take_while(|line| !line.is_empty())
        .filter_map(|line| line.split_once('='))
        .map(|(k, v)| (k.trim().to_string(), v.trim().to_string()))
        .collect()
}

pub fn decide_credential(values: &BTreeMap<String, String>) -> CredentialDecision {
    let protocol = values.get("protocol").map(String::as_str).unwrap_or("");
    let host = values.get("host").map(String::as_str).unwrap_or("");
    let host_only = host.split_once(':').map_or(host, |(n, _)| n);
    if protocol != "https" || !host_only.eq_ignore_ascii_case(GITHUB_HOST) {
        return Err(CredentialDeclined::NotGitHub);
    }
    parse_repository_path(values.get("path").map(String::as_str).unwrap_or(""))
        .ok_or(CredentialDeclined::MissingRepositoryPath)
}

fn parse_repository_path(path: &str) -> Option<CredentialRequest> {
    let mut segs = path.trim_matches('/').split('/');
    let (owner, repo) = (segs.next()?, segs.next()?);
    if segs.next().is_some() {
        return None;
    }
    let repo = repo.strip_suffix(".git").unwrap_or(repo);
    let ok = |v: &str| {
        !v.is_empty()
            && v.len() <= 100
            && v.bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
    };
    (ok(owner) && ok(repo)).then(|| CredentialRequest {
        owner: owner.to_string(),
        repo: repo.to_string(),
    })
}

pub fn format_credential_output(token: &str) -> String {
    format!("username={INSTALLATION_TOKEN_USERNAME}\npassword={token}\n")
}

pub fn git_credential_helper_command(executable: &std::path::Path) -> String {
    format!(
        "\"{}\" git-credential",
        executable.display().to_string().replace('\\', "/")
    )
}

pub fn git_credential_config_args(helper_command: &str) -> Vec<String> {
    vec![
        "-c".into(),
        "credential.helper=".into(),
        "-c".into(),
        format!("credential.helper=!{helper_command}"),
        "-c".into(),
        "credential.useHttpPath=true".into(),
    ]
}

pub async fn with_scoped_capability<F: std::future::Future>(
    capability: Option<String>,
    fut: F,
) -> F::Output {
    match capability {
        Some(cap) => SCOPED_GIT_CREDENTIAL_CAPABILITY.scope(cap, fut).await,
        None => fut.await,
    }
}

pub fn scoped_or_env_capability() -> Option<String> {
    SCOPED_GIT_CREDENTIAL_CAPABILITY
        .try_with(Clone::clone)
        .ok()
        .filter(|c| !c.trim().is_empty())
        .or_else(|| crate::config::non_empty_env(GIT_CREDENTIAL_CAPABILITY_ENV))
}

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

pub async fn request_repository_token(repository: &str) -> Result<Option<String>> {
    let Some(capability) = crate::config::non_empty_env(GIT_CREDENTIAL_CAPABILITY_ENV) else {
        return Ok(None);
    };
    let url = match crate::config::non_empty_env(DAEMON_AUTH_URL_ENV) {
        Some(url) => url,
        None => match load_broker_state().await? {
            Some(state) => state.url,
            None => return Ok(None),
        },
    };
    request_repository_token_from(&url, &capability, repository).await
}

async fn request_repository_token_from(
    broker_url: &str,
    capability: &str,
    repository: &str,
) -> Result<Option<String>> {
    if !crate::daemon_control::valid_capability_token(capability, 1) {
        return Err(CliError::Auth(
            "Invalid local daemon git credential capability".into(),
        ));
    }
    let body = serde_json::json!({ "repository": repository }).to_string();
    let Some((status, payload)) = crate::daemon_control::send_loopback_json_request(
        broker_url,
        GIT_CREDENTIAL_CAPABILITY_HEADER,
        capability,
        "POST",
        GIT_CREDENTIAL_PATH,
        body.as_bytes(),
        Duration::from_secs(10),
        None,
        "Invalid local daemon auth broker URL",
        "Malformed local daemon credential response",
    )
    .await?
    else {
        return Ok(None);
    };
    if !(200..300).contains(&status) {
        return Ok(None);
    }
    let payload: RepositoryTokenResponse = serde_json::from_slice(&payload)?;
    Ok(payload
        .token
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty()))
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
