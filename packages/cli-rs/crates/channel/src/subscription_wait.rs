// `xmatrix channel subscribe --wait`: subscribe, then stay until what was
// subscribed to reports in the conversation. The report comes from the Hub's
// GitHub webhook, so this reads only the conversation on the Hub and never
// GitHub. Recognizes both legacy newly-appended verdict messages and in-place
// edited PR/commit/run fact blocks via their structured metadata `state` (never
// `editedAt`), so it works across both old and new Hubs.

use std::future::Future;
use std::time::{Duration, Instant};

use colored::Colorize;
use serde_json::Value;
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::protocol;

use crate::{Subscribed, cmd_channel_subscribe, fetch_channel_chat_history};

/// How often the conversation is read for the report.
const READ_INTERVAL: Duration = Duration::from_secs(10);
/// How often a line says the wait goes on, so a harness that cuts a silent
/// command sees output.
const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(300);
/// Messages read per pass.
const READ_LIMIT: u32 = 200;

/// What a subscription waits on, from its URL.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum WaitTarget {
    /// A workflow run, by id: matched against either a legacy per-run message or
    /// an in-place grouped/standalone run fact block.
    Run { run_id: String },
    /// A pull request: matched against either a legacy GitHub message linking it
    /// or its single in-place PR status fact block.
    PullRequest {
        link: String,
        repository: String,
        number: u64,
    },
}

/// Terminal verdict read from either a structured in-place block or a legacy message.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum StructuredWaitOutcome {
    /// Target has not reached a new terminal state yet.
    Pending,
    /// Run was cancelled and replaced by a newer run id that is still in flight.
    HandedOff {
        next_run_id: String,
        summary: String,
    },
    /// Target settled cleanly (CI passed, PR merged/closed/released, or run passed).
    Passed { summary: String },
    /// Target settled in failure (CI failed, or run failed/cancelled).
    Failed { summary: String },
}

/// Snapshot of a block's structured terminal fingerprint captured BEFORE waiting,
/// so an already-settled older commit/attempt on the same in-place block does
/// not prematurely satisfy a new wait.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct BaselineFingerprint(String);

pub(crate) fn wait_target(url: &str) -> Option<WaitTarget> {
    let path = url.trim().strip_prefix("https://github.com/")?;
    let parts: Vec<&str> = path.split(['/', '?', '#']).collect();
    match parts.as_slice() {
        [owner, repo, "actions", "runs", run_id, ..]
            if !owner.is_empty() && !repo.is_empty() && is_number(run_id) =>
        {
            Some(WaitTarget::Run {
                run_id: (*run_id).to_string(),
            })
        }
        [owner, repo, "pull", number, ..]
            if !owner.is_empty() && !repo.is_empty() && is_number(number) =>
        {
            let parsed_number = number.parse::<u64>().ok()?;
            Some(WaitTarget::PullRequest {
                link: format!("github.com/{owner}/{repo}/pull/{number}").to_lowercase(),
                repository: format!("{owner}/{repo}").to_lowercase(),
                number: parsed_number,
            })
        }
        _ => None,
    }
}

fn is_number(value: &str) -> bool {
    !value.is_empty() && value.bytes().all(|byte| byte.is_ascii_digit())
}

/// Whether this newly appended message is a legacy report the wait is for.
pub(crate) fn is_report(
    target: &WaitTarget,
    channel_id: &str,
    message: &protocol::ChannelMessage,
) -> bool {
    match target {
        // Each attempt of a re-run run has its own legacy verdict: `…:<channel>:a<N>` after the first.
        WaitTarget::Run { run_id } => {
            if is_in_place_group_block(message) {
                return false;
            }
            let first = format!("app:github:run:{run_id}:{channel_id}");
            message.message_id == first
                || message
                    .message_id
                    .strip_prefix(&first)
                    .and_then(|rest| rest.strip_prefix(":a"))
                    .is_some_and(is_number)
        }
        WaitTarget::PullRequest { link, .. } => {
            if is_in_place_pr_block(message) {
                return false;
            }
            message.message_id.starts_with("app:github:")
                && !message.message_id.starts_with("app:github:follow:")
                && !message.message_id.starts_with("app:github:run:")
                && !message.message_id.starts_with("app:github:pr:")
                && !message.message_id.starts_with("app:github:commit:")
                && message.body.to_lowercase().contains(&format!("{link})"))
        }
    }
}

fn is_in_place_pr_block(message: &protocol::ChannelMessage) -> bool {
    message
        .metadata
        .as_ref()
        .and_then(|meta| meta.get("xmatrixGitHubPullRequest"))
        .and_then(|fact| fact.get("event"))
        .and_then(Value::as_str)
        == Some("status")
}

fn is_in_place_group_block(message: &protocol::ChannelMessage) -> bool {
    message
        .metadata
        .as_ref()
        .and_then(|meta| meta.get("xmatrixGitHubWorkflowRun"))
        .and_then(|fact| fact.get("kind"))
        .and_then(Value::as_str)
        == Some("group")
}

fn pr_status_fingerprint(fact: &Value) -> Option<BaselineFingerprint> {
    let state = fact.get("state").and_then(Value::as_str)?;
    let ci_sha = fact
        .get("latestCi")
        .and_then(|ci| ci.get("sha"))
        .and_then(Value::as_str)
        .unwrap_or("");
    let ci_settled = fact
        .get("latestCi")
        .and_then(|ci| ci.get("settledAt"))
        .and_then(Value::as_str)
        .unwrap_or("");
    Some(BaselineFingerprint(format!("{state}|{ci_sha}|{ci_settled}")))
}

fn run_entry_fingerprint(entry: &Value) -> Option<BaselineFingerprint> {
    let run_id = entry.get("runId").and_then(Value::as_u64)?;
    let status = entry.get("status").and_then(Value::as_str)?;
    let attempt = entry.get("attempt").and_then(Value::as_u64).unwrap_or(1);
    Some(BaselineFingerprint(format!("{run_id}|{status}|{attempt}")))
}

fn find_pr_status_block<'a>(
    messages: &'a [protocol::ChannelMessage],
    repository: &str,
    number: u64,
) -> Option<(&'a protocol::ChannelMessage, &'a Value)> {
    messages.iter().rev().find_map(|message| {
        let fact = message
            .metadata
            .as_ref()
            .and_then(|m| m.get("xmatrixGitHubPullRequest"))?;
        if fact.get("event").and_then(Value::as_str) != Some("status") {
            return None;
        }
        let fact_repo = fact
            .get("repository")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_lowercase();
        if fact_repo == repository && fact.get("number").and_then(Value::as_u64) == Some(number) {
            Some((message, fact))
        } else {
            None
        }
    })
}

fn find_workflow_group_block(
    messages: &[protocol::ChannelMessage],
    run_id: u64,
) -> Option<(&protocol::ChannelMessage, &Vec<Value>)> {
    messages.iter().rev().find_map(|message| {
        let runs = message
            .metadata
            .as_ref()
            .and_then(|m| m.get("xmatrixGitHubWorkflowRun"))
            .filter(|fact| fact.get("kind").and_then(Value::as_str) == Some("group"))
            .and_then(|fact| fact.get("runs"))
            .and_then(Value::as_array)?;
        runs.iter()
            .any(|e| e.get("runId").and_then(Value::as_u64) == Some(run_id))
            .then_some((message, runs))
    })
}

/// Capture any pre-existing terminal fingerprint on an in-place block before waiting.
pub(crate) fn baseline_fingerprint(
    target: &WaitTarget,
    messages: &[protocol::ChannelMessage],
) -> Option<BaselineFingerprint> {
    match target {
        WaitTarget::PullRequest {
            repository, number, ..
        } => {
            let (_, fact) = find_pr_status_block(messages, repository, *number)?;
            let state = fact.get("state").and_then(Value::as_str).unwrap_or("");
            if matches!(
                state,
                "ci_passed" | "ci_failed" | "merged" | "closed" | "released"
            ) {
                pr_status_fingerprint(fact)
            } else {
                None
            }
        }
        WaitTarget::Run { run_id } => {
            let target_id = run_id.parse::<u64>().ok()?;
            let (_, runs) = find_workflow_group_block(messages, target_id)?;
            let entry = runs
                .iter()
                .find(|e| e.get("runId").and_then(Value::as_u64) == Some(target_id))?;
            let status = entry.get("status").and_then(Value::as_str).unwrap_or("");
            if matches!(status, "passed" | "failed" | "cancelled") {
                run_entry_fingerprint(entry)
            } else {
                None
            }
        }
    }
}

/// Evaluate whether any in-place structured PR or commit/run block in `messages`
/// has reached a new terminal `state` for `target`. Uses structured metadata
/// fields only (never `editedAt`).
pub(crate) fn check_structured_blocks(
    target: &WaitTarget,
    baseline: Option<&BaselineFingerprint>,
    messages: &[protocol::ChannelMessage],
) -> StructuredWaitOutcome {
    match target {
        WaitTarget::PullRequest {
            repository, number, ..
        } => {
            let Some((message, fact)) = find_pr_status_block(messages, repository, *number) else {
                return StructuredWaitOutcome::Pending;
            };
            let state = fact.get("state").and_then(Value::as_str).unwrap_or("");
            if !matches!(
                state,
                "ci_passed" | "ci_failed" | "merged" | "closed" | "released"
            ) {
                return StructuredWaitOutcome::Pending;
            }
            if baseline.is_some() && pr_status_fingerprint(fact).as_ref() == baseline {
                return StructuredWaitOutcome::Pending;
            }
            let summary = message.body.trim().to_string();
            if state == "ci_failed" {
                StructuredWaitOutcome::Failed { summary }
            } else {
                StructuredWaitOutcome::Passed { summary }
            }
        }
        WaitTarget::Run { run_id } => {
            let Ok(mut current_id) = run_id.parse::<u64>() else {
                return StructuredWaitOutcome::Pending;
            };
            let Some((message, runs)) = find_workflow_group_block(messages, current_id) else {
                return StructuredWaitOutcome::Pending;
            };
            // Follow any in-block handoff chain (`replacedByRunId`) up to 16 hops.
            let mut hops = 0;
            while hops < 16 {
                hops += 1;
                let Some(entry) = runs
                    .iter()
                    .find(|e| e.get("runId").and_then(Value::as_u64) == Some(current_id))
                else {
                    return StructuredWaitOutcome::HandedOff {
                        next_run_id: current_id.to_string(),
                        summary: message.body.trim().to_string(),
                    };
                };
                let status = entry.get("status").and_then(Value::as_str).unwrap_or("");
                match status {
                    "handed_off" => {
                        if let Some(next_id) =
                            entry.get("replacedByRunId").and_then(Value::as_u64)
                        {
                            current_id = next_id;
                            continue;
                        }
                        return StructuredWaitOutcome::Failed {
                            summary: message.body.trim().to_string(),
                        };
                    }
                    "running" => {
                        if current_id.to_string() != *run_id {
                            return StructuredWaitOutcome::HandedOff {
                                next_run_id: current_id.to_string(),
                                summary: message.body.trim().to_string(),
                            };
                        }
                        return StructuredWaitOutcome::Pending;
                    }
                    "passed" | "failed" | "cancelled" => {
                        if current_id.to_string() == *run_id
                            && baseline.is_some()
                            && run_entry_fingerprint(entry).as_ref() == baseline
                        {
                            return StructuredWaitOutcome::Pending;
                        }
                        let summary = message.body.trim().to_string();
                        return if status == "passed" {
                            StructuredWaitOutcome::Passed { summary }
                        } else {
                            StructuredWaitOutcome::Failed { summary }
                        };
                    }
                    _ => return StructuredWaitOutcome::Pending,
                }
            }
            StructuredWaitOutcome::Pending
        }
    }
}

/// The run a cancelled run's legacy report hands its followers to.
pub(crate) fn handed_to(target: &WaitTarget, body: &str) -> Option<String> {
    let WaitTarget::Run { .. } = target else {
        return None;
    };
    if !body
        .trim_end()
        .ends_with("this conversation follows it now.")
    {
        return None;
    }
    let link = body.rsplit("/actions/runs/").next()?;
    let run_id: String = link.chars().take_while(char::is_ascii_digit).collect();
    (!run_id.is_empty()).then_some(run_id)
}

/// A legacy report that says something failed: a run's verdict other than passed,
/// or a pull request's failed CI.
pub(crate) fn report_failed(target: &WaitTarget, body: &str) -> bool {
    let body = body.trim_end();
    match target {
        WaitTarget::Run { .. } => !body.ends_with(" passed."),
        WaitTarget::PullRequest { .. } => body.starts_with("CI failed"),
    }
}

/// Whether a Hub read was refused for its credential. An Agent Run's token is
/// short-lived, so a wait longer than it asks for a fresh one.
fn refused_credential(error: &CliError) -> bool {
    match error {
        CliError::Auth(_) => true,
        CliError::HttpStatus(status) => status.status == 401,
        _ => false,
    }
}

/// Subscribe and wait. `fresh_token` gives a current credential whenever the
/// one in hand is refused, since an Agent Run's token outlives no long wait.
pub async fn cmd_channel_subscribe_wait<F, Fut>(
    hub_url: &str,
    fresh_token: F,
    channel_id: &str,
    url: &str,
    timeout: Duration,
    under_anchor: Option<&str>,
    after_anchor: Option<&str>,
) -> error::Result<()>
where
    F: Fn() -> Fut,
    Fut: Future<Output = error::Result<String>>,
{
    let mut token = fresh_token().await?;
    let mut target = wait_target(url).ok_or_else(|| {
        CliError::Launch(format!(
            "--wait needs a pull request or workflow run URL on github.com, not {url}"
        ))
    })?;
    // Read where the conversation stands first, so a report that lands while
    // subscribing is not missed and any pre-existing terminal state on an
    // in-place block is recorded as the baseline.
    let recent = fetch_channel_chat_history(hub_url, &token, channel_id, READ_LIMIT, None).await?;
    let mut after = recent
        .iter()
        .filter_map(|message| message.sequence)
        .max()
        .unwrap_or(0);
    let mut baseline = baseline_fingerprint(&target, &recent);
    if let Subscribed::Completed(conclusion) =
        cmd_channel_subscribe(hub_url, &token, channel_id, url, under_anchor, after_anchor).await?
    {
        return match conclusion.as_str() {
            "success" | "skipped" | "neutral" => Ok(()),
            _ => Err(CliError::Launch(format!(
                "The run already ended: {conclusion}."
            ))),
        };
    }
    println!(
        "Waiting up to {} min for it to report in this conversation…",
        timeout.as_secs() / 60
    );
    let started = Instant::now();
    let mut said = Instant::now();
    loop {
        // Read the recent window (without `after_sequence`) so in-place edited
        // older blocks AND newly appended messages are both observed.
        let mut messages = match fetch_channel_chat_history(
            hub_url,
            &token,
            channel_id,
            READ_LIMIT,
            None,
        )
        .await
        {
            Ok(messages) => messages,
            Err(error) if refused_credential(&error) => {
                token = fresh_token().await.map_err(|renew| {
                    CliError::Auth(format!(
                        "The wait's credential expired and could not be renewed ({renew}). The subscription stays, so the report still arrives in this conversation."
                    ))
                })?;
                continue;
            }
            Err(error) => {
                eprintln!("Reading the conversation failed, retrying: {error}");
                Vec::new()
            }
        };
        messages.sort_by(protocol::compare_channel_messages);

        // 1. Check structured in-place PR/commit/run blocks by structured `state` (never `editedAt`).
        match check_structured_blocks(&target, baseline.as_ref(), &messages) {
            StructuredWaitOutcome::Passed { summary } => {
                println!("{} {}", "Reported:".bold(), summary);
                return Ok(());
            }
            StructuredWaitOutcome::Failed { summary } => {
                println!("{} {}", "Reported:".bold(), summary);
                return Err(CliError::Launch("It reported a failure.".into()));
            }
            StructuredWaitOutcome::HandedOff {
                next_run_id,
                summary,
            } => {
                println!("{} {}", "Followed:".bold(), summary);
                target = WaitTarget::Run {
                    run_id: next_run_id,
                };
                baseline = None;
            }
            StructuredWaitOutcome::Pending => {}
        }

        // 2. Legacy compatibility: check newly appended messages (`sequence > after`).
        let mut answer = None;
        for message in &messages {
            let is_new = message.sequence.is_some_and(|seq| seq > after);
            if !is_new || !is_report(&target, channel_id, message) {
                continue;
            }
            if let Some(next) = handed_to(&target, &message.body) {
                println!("{} {}", "Followed:".bold(), message.body.trim());
                target = WaitTarget::Run { run_id: next };
                baseline = None;
                continue;
            }
            answer = Some(message);
            break;
        }
        if let Some(report) = answer {
            return reported(&target, report);
        }
        if let Some(through) = messages.iter().filter_map(|message| message.sequence).max() {
            after = after.max(through);
        }
        let waited = started.elapsed();
        if waited >= timeout {
            return Err(CliError::Launch(format!(
                "Nothing reported within {} min. The subscription stays, so the report still arrives in this conversation.",
                timeout.as_secs() / 60
            )));
        }
        if said.elapsed() >= HEARTBEAT_INTERVAL {
            println!("Still waiting ({} min so far)…", waited.as_secs() / 60);
            said = Instant::now();
        }
        tokio::time::sleep(READ_INTERVAL.min(timeout - waited)).await;
    }
}

fn reported(target: &WaitTarget, report: &protocol::ChannelMessage) -> error::Result<()> {
    println!("{} {}", "Reported:".bold(), report.body.trim());
    if report_failed(target, &report.body) {
        Err(CliError::Launch("It reported a failure.".into()))
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn message(id: &str, body: &str) -> protocol::ChannelMessage {
        serde_json::from_value(serde_json::json!({
            "messageId": id,
            "channelId": "c1",
            "sequence": 10,
            "from": { "kind": "app", "label": "GitHub", "userId": "", "email": "" },
            "body": body,
            "sentAt": "2026-11-25T00:00:00Z",
        }))
        .expect("message")
    }

    fn message_with_metadata(id: &str, sequence: u64, body: &str, metadata: Value) -> protocol::ChannelMessage {
        serde_json::from_value(serde_json::json!({
            "messageId": id,
            "channelId": "c1",
            "sequence": sequence,
            "from": { "kind": "app", "label": "GitHub", "userId": "", "email": "" },
            "body": body,
            "metadata": metadata,
            "sentAt": "2026-11-25T00:00:00Z",
        }))
        .expect("message")
    }

    #[test]
    fn in_place_pr_block_returns_when_structured_state_reaches_terminal() {
        let target = wait_target("https://github.com/LambdaLabsHQ/xmatrix/pull/2447").expect("pr target");
        let running = message_with_metadata(
            "app:github:pr:lambdalabshq/xmatrix#2447:c1",
            5,
            "[LambdaLabsHQ/xmatrix#2447](https://github.com/LambdaLabsHQ/xmatrix/pull/2447) · CI 跑着\nCI (aaa1111): 跑着",
            serde_json::json!({
                "xmatrixGitHubPullRequest": {
                    "repository": "LambdaLabsHQ/xmatrix",
                    "number": 2447,
                    "url": "https://github.com/LambdaLabsHQ/xmatrix/pull/2447",
                    "event": "status",
                    "state": "ci_running",
                    "latestCi": { "sha": "aaa1111", "state": "running" }
                }
            }),
        );
        let base = baseline_fingerprint(&target, std::slice::from_ref(&running));
        assert_eq!(base, None);
        assert_eq!(
            check_structured_blocks(&target, base.as_ref(), std::slice::from_ref(&running)),
            StructuredWaitOutcome::Pending
        );

        // Edited in place (same sequence 5, no editedAt needed): transitions to ci_passed -> returns Passed!
        let passed = message_with_metadata(
            "app:github:pr:lambdalabshq/xmatrix#2447:c1",
            5,
            "[LambdaLabsHQ/xmatrix#2447](https://github.com/LambdaLabsHQ/xmatrix/pull/2447) · CI 绿待评审\nCI (aaa1111): 通过",
            serde_json::json!({
                "xmatrixGitHubPullRequest": {
                    "repository": "LambdaLabsHQ/xmatrix",
                    "number": 2447,
                    "url": "https://github.com/LambdaLabsHQ/xmatrix/pull/2447",
                    "event": "status",
                    "state": "ci_passed",
                    "latestCi": { "sha": "aaa1111", "state": "passed", "settledAt": "2026-12-02T08:00:00Z" }
                }
            }),
        );
        assert!(matches!(
            check_structured_blocks(&target, base.as_ref(), &[passed]),
            StructuredWaitOutcome::Passed { .. }
        ));

        // Pre-existing failed state on older SHA is ignored until a new SHA settles.
        let old_fail = message_with_metadata(
            "app:github:pr:lambdalabshq/xmatrix#2447:c1",
            5,
            "CI red on old sha",
            serde_json::json!({
                "xmatrixGitHubPullRequest": {
                    "repository": "LambdaLabsHQ/xmatrix",
                    "number": 2447,
                    "url": "https://github.com/LambdaLabsHQ/xmatrix/pull/2447",
                    "event": "status",
                    "state": "ci_failed",
                    "latestCi": { "sha": "aaa1111", "state": "failed", "settledAt": "2026-12-02T07:00:00Z" }
                }
            }),
        );
        let old_base = baseline_fingerprint(&target, std::slice::from_ref(&old_fail));
        assert!(old_base.is_some());
        assert_eq!(
            check_structured_blocks(&target, old_base.as_ref(), std::slice::from_ref(&old_fail)),
            StructuredWaitOutcome::Pending
        );
        let new_fail = message_with_metadata(
            "app:github:pr:lambdalabshq/xmatrix#2447:c1",
            5,
            "CI red on new sha",
            serde_json::json!({
                "xmatrixGitHubPullRequest": {
                    "repository": "LambdaLabsHQ/xmatrix",
                    "number": 2447,
                    "url": "https://github.com/LambdaLabsHQ/xmatrix/pull/2447",
                    "event": "status",
                    "state": "ci_failed",
                    "latestCi": { "sha": "bbb2222", "state": "failed", "settledAt": "2026-12-02T08:05:00Z" }
                }
            }),
        );
        assert!(matches!(
            check_structured_blocks(&target, old_base.as_ref(), &[new_fail]),
            StructuredWaitOutcome::Failed { .. }
        ));
    }

    #[test]
    fn in_place_workflow_group_block_tracks_handoff_and_terminal_state() {
        let target = wait_target("https://github.com/LambdaLabsHQ/xmatrix/actions/runs/101").expect("run target");
        let handed_off_running = message_with_metadata(
            "app:github:commit:lambdalabshq/xmatrix@628cb53:c1",
            7,
            "提交 `628cb53`（LambdaLabsHQ/xmatrix）· 跑着",
            serde_json::json!({
                "xmatrixGitHubWorkflowRun": {
                    "kind": "group",
                    "repository": "LambdaLabsHQ/xmatrix",
                    "commitSha": "628cb53",
                    "state": "running",
                    "runs": [
                        { "runId": 101, "name": "Train", "url": "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/101", "status": "handed_off", "replacedByRunId": 102 },
                        { "runId": 102, "name": "Train", "url": "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/102", "status": "running" }
                    ]
                }
            }),
        );
        assert_eq!(
            check_structured_blocks(&target, None, &[handed_off_running]),
            StructuredWaitOutcome::HandedOff {
                next_run_id: "102".into(),
                summary: "提交 `628cb53`（LambdaLabsHQ/xmatrix）· 跑着".into(),
            }
        );

        let successor_passed = message_with_metadata(
            "app:github:commit:lambdalabshq/xmatrix@628cb53:c1",
            7,
            "提交 `628cb53`（LambdaLabsHQ/xmatrix）· 已通过",
            serde_json::json!({
                "xmatrixGitHubWorkflowRun": {
                    "kind": "group",
                    "repository": "LambdaLabsHQ/xmatrix",
                    "commitSha": "628cb53",
                    "state": "passed",
                    "runs": [
                        { "runId": 101, "name": "Train", "url": "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/101", "status": "handed_off", "replacedByRunId": 102 },
                        { "runId": 102, "name": "Train", "url": "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/102", "status": "passed", "verdict": "passed" }
                    ]
                }
            }),
        );
        assert!(matches!(
            check_structured_blocks(&target, None, &[successor_passed]),
            StructuredWaitOutcome::Passed { .. }
        ));
    }

    #[test]
    fn a_rerun_attempt_and_a_replacement_are_followed() {
        let target = WaitTarget::Run {
            run_id: "123".into(),
        };
        assert!(is_report(
            &target,
            "c1",
            &message("app:github:run:123:c1:a2", "x passed.")
        ));
        assert!(!is_report(
            &target,
            "c1",
            &message("app:github:run:123:c1:ax", "x passed.")
        ));
        assert!(!is_report(
            &target,
            "c1",
            &message("app:github:run:1234:c1:a2", "x passed.")
        ));
        assert_eq!(
            handed_to(
                &target,
                "Workflow run [A #1](https://github.com/o/r/actions/runs/123) in o/r was cancelled; [B #2](https://github.com/o/r/actions/runs/456) took its place, and this conversation follows it now."
            ),
            Some("456".into())
        );
        assert_eq!(
            handed_to(
                &target,
                "Workflow run [A #1](https://github.com/o/r/actions/runs/123) in o/r cancelled."
            ),
            None
        );
    }

    #[test]
    fn reads_targets_from_urls() {
        assert_eq!(
            wait_target("https://github.com/O/R/actions/runs/123"),
            Some(WaitTarget::Run {
                run_id: "123".into()
            })
        );
        assert_eq!(
            wait_target("https://github.com/O/R/actions/runs/123/job/9"),
            Some(WaitTarget::Run {
                run_id: "123".into()
            })
        );
        assert_eq!(
            wait_target("https://github.com/O/R/pull/42#issuecomment-1"),
            Some(WaitTarget::PullRequest {
                link: "github.com/o/r/pull/42".into(),
                repository: "o/r".into(),
                number: 42,
            })
        );
        assert_eq!(wait_target("https://gitlab.com/O/R/pull/42"), None);
        assert_eq!(wait_target("https://github.com/O/R/pull/x"), None);
    }

    #[test]
    fn matches_only_its_report() {
        let run = WaitTarget::Run {
            run_id: "123".into(),
        };
        assert!(is_report(
            &run,
            "c1",
            &message("app:github:run:123:c1", "x passed.")
        ));
        assert!(!is_report(
            &run,
            "c1",
            &message("app:github:run:1234:c1", "x passed.")
        ));
        assert!(!is_report(
            &run,
            "c2",
            &message("app:github:run:123:c1", "x passed.")
        ));

        let pr = WaitTarget::PullRequest {
            link: "github.com/o/r/pull/42".into(),
            repository: "o/r".into(),
            number: 42,
        };
        let ci = "CI passed on [O/R#42](https://github.com/O/R/pull/42) at abc.";
        assert!(is_report(
            &pr,
            "c1",
            &message("app:github:ci:abc:42:t:c1", ci)
        ));
        assert!(!is_report(
            &pr,
            "c1",
            &message("app:github:follow:x:c1", ci)
        ));
        assert!(!is_report(
            &pr,
            "c1",
            &message(
                "app:github:ci:abc:420:t:c1",
                "CI passed on [O/R#420](https://github.com/O/R/pull/420) at abc."
            )
        ));
        assert!(!is_report(&pr, "c1", &message("user-message", ci)));
    }

    #[test]
    fn renews_only_refused_credentials() {
        assert!(refused_credential(&CliError::Auth("expired".into())));
        assert!(!refused_credential(&CliError::Http("reset".into())));
    }

    #[test]
    fn tells_failures() {
        let run = WaitTarget::Run { run_id: "1".into() };
        assert!(!report_failed(&run, "Workflow run [x](u) in o/r passed."));
        assert!(report_failed(&run, "Workflow run [x](u) in o/r failed."));
        assert!(report_failed(&run, "Workflow run [x](u) in o/r cancelled."));
        let pr = WaitTarget::PullRequest {
            link: "l".into(),
            repository: "o/r".into(),
            number: 1,
        };
        assert!(report_failed(&pr, "CI failed on [O/R#1](u) at abc."));
        assert!(!report_failed(&pr, "Merged [O/R#1](u)"));
    }
}
