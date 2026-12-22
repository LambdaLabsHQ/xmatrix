// `xmatrix channel subscribe --wait`: subscribe, then wait until the Hub's
// GitHub webhook posts a report in the conversation. Recognizes both legacy
// appended verdict messages and in-place edited PR/commit/run fact blocks via
// structured metadata `state` (never `editedAt`).

use std::future::Future;
use std::time::{Duration, Instant};

use colored::Colorize;
use serde_json::Value;
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::protocol;

use crate::{Subscribed, cmd_channel_subscribe, fetch_channel_chat_history};

const READ_INTERVAL: Duration = Duration::from_secs(10);
const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(300);
const READ_LIMIT: u32 = 200;

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum WaitTarget {
    Run {
        run_id: String,
    },
    PullRequest {
        link: String,
        repository: String,
        number: u64,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum StructuredWaitOutcome {
    Pending,
    HandedOff {
        next_run_id: String,
        summary: String,
    },
    Passed {
        summary: String,
    },
    Failed {
        summary: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct BaselineFingerprint(String);

pub(crate) fn wait_target(url: &str) -> Option<WaitTarget> {
    let path = url.trim().strip_prefix("https://github.com/")?;
    let parts: Vec<&str> = path.split(['/', '?', '#']).collect();
    match parts.as_slice() {
        [o, r, "actions", "runs", id, ..] if !o.is_empty() && !r.is_empty() && is_number(id) => {
            Some(WaitTarget::Run {
                run_id: (*id).into(),
            })
        }
        [o, r, "pull", n, ..] if !o.is_empty() && !r.is_empty() && is_number(n) => {
            Some(WaitTarget::PullRequest {
                link: format!("github.com/{o}/{r}/pull/{n}").to_lowercase(),
                repository: format!("{o}/{r}").to_lowercase(),
                number: n.parse().ok()?,
            })
        }
        _ => None,
    }
}

fn is_number(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit())
}

fn pr_status_fact(m: &protocol::ChannelMessage) -> Option<&Value> {
    m.metadata
        .as_ref()?
        .get("xmatrixGitHubPullRequest")
        .filter(|f| f["event"] == "status")
}

fn workflow_group_runs(m: &protocol::ChannelMessage) -> Option<&[Value]> {
    m.metadata
        .as_ref()?
        .get("xmatrixGitHubWorkflowRun")
        .filter(|f| f["kind"] == "group")?
        .get("runs")?
        .as_array()
        .map(Vec::as_slice)
}

fn is_terminal_pr(s: &str) -> bool {
    matches!(
        s,
        "ci_passed" | "ci_failed" | "merged" | "closed" | "released"
    )
}

fn is_terminal_run(s: &str) -> bool {
    matches!(s, "passed" | "failed" | "cancelled")
}

pub(crate) fn is_report(target: &WaitTarget, ch: &str, msg: &protocol::ChannelMessage) -> bool {
    match target {
        WaitTarget::Run { run_id } => {
            if workflow_group_runs(msg).is_some() {
                return false;
            }
            let first = format!("app:github:run:{run_id}:{ch}");
            msg.message_id == first
                || msg
                    .message_id
                    .strip_prefix(&first)
                    .and_then(|r| r.strip_prefix(":a"))
                    .is_some_and(is_number)
        }
        WaitTarget::PullRequest { link, .. } => {
            const IGNORED: &[&str] = &[
                "app:github:follow:",
                "app:github:run:",
                "app:github:pr:",
                "app:github:commit:",
            ];
            pr_status_fact(msg).is_none()
                && msg.message_id.starts_with("app:github:")
                && !IGNORED.iter().any(|p| msg.message_id.starts_with(p))
                && msg.body.to_lowercase().contains(&format!("{link})"))
        }
    }
}

fn pr_fp(fact: &Value) -> Option<BaselineFingerprint> {
    let ci = &fact["latestCi"];
    Some(BaselineFingerprint(format!(
        "{}|{}|{}",
        fact["state"].as_str()?,
        ci["sha"].as_str().unwrap_or(""),
        ci["settledAt"].as_str().unwrap_or("")
    )))
}

fn run_fp(e: &Value) -> Option<BaselineFingerprint> {
    Some(BaselineFingerprint(format!(
        "{}|{}|{}",
        e["runId"].as_u64()?,
        e["status"].as_str()?,
        e["attempt"].as_u64().unwrap_or(1)
    )))
}

fn find_pr_block<'a>(
    msgs: &'a [protocol::ChannelMessage],
    repo: &str,
    num: u64,
) -> Option<(&'a protocol::ChannelMessage, &'a Value)> {
    msgs.iter().rev().find_map(|m| {
        let fact = pr_status_fact(m)?;
        (fact["repository"]
            .as_str()
            .unwrap_or("")
            .eq_ignore_ascii_case(repo)
            && fact["number"].as_u64() == Some(num))
        .then_some((m, fact))
    })
}

fn find_run_entry(runs: &[Value], id: u64) -> Option<&Value> {
    runs.iter().find(|e| e["runId"].as_u64() == Some(id))
}

fn find_wf_block(
    msgs: &[protocol::ChannelMessage],
    id: u64,
) -> Option<(&protocol::ChannelMessage, &[Value])> {
    msgs.iter().rev().find_map(|m| {
        let runs = workflow_group_runs(m)?;
        find_run_entry(runs, id).map(|_| (m, runs))
    })
}

pub(crate) fn baseline_fingerprint(
    target: &WaitTarget,
    msgs: &[protocol::ChannelMessage],
) -> Option<BaselineFingerprint> {
    match target {
        WaitTarget::PullRequest {
            repository, number, ..
        } => {
            let (_, fact) = find_pr_block(msgs, repository, *number)?;
            is_terminal_pr(fact["state"].as_str().unwrap_or(""))
                .then(|| pr_fp(fact))
                .flatten()
        }
        WaitTarget::Run { run_id } => {
            let id = run_id.parse().ok()?;
            let entry = find_run_entry(find_wf_block(msgs, id)?.1, id)?;
            is_terminal_run(entry["status"].as_str().unwrap_or(""))
                .then(|| run_fp(entry))
                .flatten()
        }
    }
}

pub(crate) fn check_structured_blocks(
    target: &WaitTarget,
    baseline: Option<&BaselineFingerprint>,
    msgs: &[protocol::ChannelMessage],
) -> StructuredWaitOutcome {
    match target {
        WaitTarget::PullRequest {
            repository, number, ..
        } => {
            let Some((msg, fact)) = find_pr_block(msgs, repository, *number) else {
                return StructuredWaitOutcome::Pending;
            };
            let state = fact["state"].as_str().unwrap_or("");
            if !is_terminal_pr(state) || (baseline.is_some() && pr_fp(fact).as_ref() == baseline) {
                return StructuredWaitOutcome::Pending;
            }
            let summary = msg.body.trim().to_string();
            if state == "ci_failed" {
                StructuredWaitOutcome::Failed { summary }
            } else {
                StructuredWaitOutcome::Passed { summary }
            }
        }
        WaitTarget::Run { run_id } => {
            let Ok(mut cur) = run_id.parse::<u64>() else {
                return StructuredWaitOutcome::Pending;
            };
            let Some((msg, runs)) = find_wf_block(msgs, cur) else {
                return StructuredWaitOutcome::Pending;
            };
            let summary = || msg.body.trim().to_string();
            for _ in 0..16 {
                let Some(entry) = find_run_entry(runs, cur) else {
                    return StructuredWaitOutcome::HandedOff {
                        next_run_id: cur.to_string(),
                        summary: summary(),
                    };
                };
                match entry["status"].as_str().unwrap_or("") {
                    "handed_off" => match entry["replacedByRunId"].as_u64() {
                        Some(next) => cur = next,
                        None => return StructuredWaitOutcome::Failed { summary: summary() },
                    },
                    "running" if cur.to_string() != *run_id => {
                        return StructuredWaitOutcome::HandedOff {
                            next_run_id: cur.to_string(),
                            summary: summary(),
                        };
                    }
                    s if is_terminal_run(s) => {
                        if cur.to_string() == *run_id
                            && baseline.is_some()
                            && run_fp(entry).as_ref() == baseline
                        {
                            return StructuredWaitOutcome::Pending;
                        }
                        return if s == "passed" {
                            StructuredWaitOutcome::Passed { summary: summary() }
                        } else {
                            StructuredWaitOutcome::Failed { summary: summary() }
                        };
                    }
                    _ => return StructuredWaitOutcome::Pending,
                }
            }
            StructuredWaitOutcome::Pending
        }
    }
}

pub(crate) fn handed_to(target: &WaitTarget, body: &str) -> Option<String> {
    if !matches!(target, WaitTarget::Run { .. })
        || !body
            .trim_end()
            .ends_with("this conversation follows it now.")
    {
        return None;
    }
    let id: String = body
        .rsplit("/actions/runs/")
        .next()?
        .chars()
        .take_while(char::is_ascii_digit)
        .collect();
    (!id.is_empty()).then_some(id)
}

pub(crate) fn report_failed(target: &WaitTarget, body: &str) -> bool {
    let body = body.trim_end();
    match target {
        WaitTarget::Run { .. } => !body.ends_with(" passed."),
        WaitTarget::PullRequest { .. } => body.starts_with("CI failed"),
    }
}

fn refused_credential(error: &CliError) -> bool {
    matches!(error, CliError::Auth(_))
        || matches!(error, CliError::HttpStatus(s) if s.status == 401)
}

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
    let recent = fetch_channel_chat_history(hub_url, &token, channel_id, READ_LIMIT, None).await?;
    let mut after = recent.iter().filter_map(|m| m.sequence).max().unwrap_or(0);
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
    let (started, mut said) = (Instant::now(), Instant::now());
    loop {
        let mut messages = match fetch_channel_chat_history(
            hub_url, &token, channel_id, READ_LIMIT, None,
        )
        .await
        {
            Ok(m) => m,
            Err(e) if refused_credential(&e) => {
                token = fresh_token().await.map_err(|renew| {
                    CliError::Auth(format!("The wait's credential expired and could not be renewed ({renew}). The subscription stays, so the report still arrives in this conversation."))
                })?;
                continue;
            }
            Err(e) => {
                eprintln!("Reading the conversation failed, retrying: {e}");
                Vec::new()
            }
        };
        messages.sort_by(protocol::compare_channel_messages);
        match check_structured_blocks(&target, baseline.as_ref(), &messages) {
            StructuredWaitOutcome::Passed { summary } => {
                println!("{} {summary}", "Reported:".bold());
                return Ok(());
            }
            StructuredWaitOutcome::Failed { summary } => {
                println!("{} {summary}", "Reported:".bold());
                return Err(CliError::Launch("It reported a failure.".into()));
            }
            StructuredWaitOutcome::HandedOff {
                next_run_id,
                summary,
            } => {
                println!("{} {summary}", "Followed:".bold());
                target = WaitTarget::Run {
                    run_id: next_run_id,
                };
                baseline = None;
            }
            StructuredWaitOutcome::Pending => {}
        }
        for m in &messages {
            if !m.sequence.is_some_and(|seq| seq > after) || !is_report(&target, channel_id, m) {
                continue;
            }
            if let Some(next) = handed_to(&target, &m.body) {
                println!("{} {}", "Followed:".bold(), m.body.trim());
                target = WaitTarget::Run { run_id: next };
                baseline = None;
                continue;
            }
            println!("{} {}", "Reported:".bold(), m.body.trim());
            return if report_failed(&target, &m.body) {
                Err(CliError::Launch("It reported a failure.".into()))
            } else {
                Ok(())
            };
        }
        if let Some(through) = messages.iter().filter_map(|m| m.sequence).max() {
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hub::test_util::{bare_msg, parse};
    use serde_json::json;

    fn msg(id: &str, seq: u64, body: &str, meta: Option<Value>) -> protocol::ChannelMessage {
        let mut m = bare_msg(id, seq, body);
        m.channel_id = "c1".into();
        m.metadata = meta;
        m
    }

    fn pr_block(
        sha: &str,
        state: &str,
        ci: &str,
        settled: Option<&str>,
    ) -> protocol::ChannelMessage {
        let mut latest = json!({"sha": sha, "state": ci});
        if let Some(at) = settled {
            latest["settledAt"] = json!(at);
        }
        let mut meta: Value = parse(
            r#"{"xmatrixGitHubPullRequest":{"repository":"LambdaLabsHQ/xmatrix","number":2447,"event":"status","url":"https://github.com/LambdaLabsHQ/xmatrix/pull/2447"}}"#,
        );
        meta["xmatrixGitHubPullRequest"]["state"] = json!(state);
        meta["xmatrixGitHubPullRequest"]["latestCi"] = latest;
        msg(
            "app:github:pr:lambdalabshq/xmatrix#2447:c1",
            5,
            &format!("PR #2447 · {state}"),
            Some(meta),
        )
    }

    fn wf_block(body: &str, state: &str, runs: &str) -> protocol::ChannelMessage {
        let meta = json!({"xmatrixGitHubWorkflowRun": {"kind": "group", "repository": "LambdaLabsHQ/xmatrix", "commitSha": "628cb53", "state": state, "runs": parse::<Value>(runs)}});
        msg(
            "app:github:commit:lambdalabshq/xmatrix@628cb53:c1",
            7,
            body,
            Some(meta),
        )
    }

    #[test]
    fn in_place_pr_and_workflow_blocks_track_terminal_and_handoff_states() {
        let pr = wait_target("https://github.com/LambdaLabsHQ/xmatrix/pull/2447").unwrap();
        let running = pr_block("aaa1111", "ci_running", "running", None);
        let base = baseline_fingerprint(&pr, std::slice::from_ref(&running));
        assert!(
            base.is_none()
                && check_structured_blocks(&pr, None, &[running]) == StructuredWaitOutcome::Pending
        );
        let passed = pr_block(
            "aaa1111",
            "ci_passed",
            "passed",
            Some("2026-12-02T08:00:00Z"),
        );
        assert!(matches!(
            check_structured_blocks(&pr, None, &[passed]),
            StructuredWaitOutcome::Passed { .. }
        ));

        let old_fail = pr_block(
            "aaa1111",
            "ci_failed",
            "failed",
            Some("2026-12-02T07:00:00Z"),
        );
        let old_base = baseline_fingerprint(&pr, std::slice::from_ref(&old_fail));
        assert!(
            old_base.is_some()
                && check_structured_blocks(&pr, old_base.as_ref(), &[old_fail])
                    == StructuredWaitOutcome::Pending
        );
        let new_fail = pr_block(
            "bbb2222",
            "ci_failed",
            "failed",
            Some("2026-12-02T08:05:00Z"),
        );
        assert!(matches!(
            check_structured_blocks(&pr, old_base.as_ref(), &[new_fail]),
            StructuredWaitOutcome::Failed { .. }
        ));

        let run = wait_target("https://github.com/LambdaLabsHQ/xmatrix/actions/runs/101").unwrap();
        let ho = wf_block(
            "提交 `628cb53`· 跑着",
            "running",
            r#"[{"runId":101,"name":"Train","url":"https://github.com/LambdaLabsHQ/xmatrix/actions/runs/101","status":"handed_off","replacedByRunId":102},{"runId":102,"name":"Train","url":"https://github.com/LambdaLabsHQ/xmatrix/actions/runs/102","status":"running"}]"#,
        );
        let want_ho = StructuredWaitOutcome::HandedOff {
            next_run_id: "102".into(),
            summary: "提交 `628cb53`· 跑着".into(),
        };
        assert_eq!(check_structured_blocks(&run, None, &[ho]), want_ho);
        let ok = wf_block(
            "提交 `628cb53`· 已通过",
            "passed",
            r#"[{"runId":101,"name":"Train","url":"https://github.com/LambdaLabsHQ/xmatrix/actions/runs/101","status":"handed_off","replacedByRunId":102},{"runId":102,"name":"Train","url":"https://github.com/LambdaLabsHQ/xmatrix/actions/runs/102","status":"passed","verdict":"passed"}]"#,
        );
        assert!(matches!(
            check_structured_blocks(&run, None, &[ok]),
            StructuredWaitOutcome::Passed { .. }
        ));
    }

    #[test]
    fn target_parsing_report_matching_handoff_and_failure_classification() {
        let r123 = WaitTarget::Run {
            run_id: "123".into(),
        };
        let pr42 = WaitTarget::PullRequest {
            link: "github.com/o/r/pull/42".into(),
            repository: "o/r".into(),
            number: 42,
        };
        for (url, exp) in [
            (
                "https://github.com/O/R/actions/runs/123",
                Some(r123.clone()),
            ),
            (
                "https://github.com/O/R/actions/runs/123/job/9",
                Some(r123.clone()),
            ),
            (
                "https://github.com/O/R/pull/42#issuecomment-1",
                Some(pr42.clone()),
            ),
            ("https://gitlab.com/O/R/pull/42", None),
            ("https://github.com/O/R/pull/x", None),
        ] {
            assert_eq!(wait_target(url), exp, "{url}");
        }
        let ci = "CI passed on [O/R#42](https://github.com/O/R/pull/42) at abc.";
        let ci420 = "CI passed on [O/R#420](https://github.com/O/R/pull/420) at abc.";
        for (t, ch, id, body, exp) in [
            (&r123, "c1", "app:github:run:123:c1", "x passed.", true),
            (&r123, "c1", "app:github:run:123:c1:a2", "x passed.", true),
            (&r123, "c1", "app:github:run:123:c1:ax", "x passed.", false),
            (&r123, "c1", "app:github:run:1234:c1", "x passed.", false),
            (&r123, "c1", "app:github:run:1234:c1:a2", "x passed.", false),
            (&r123, "c2", "app:github:run:123:c1", "x passed.", false),
            (&pr42, "c1", "app:github:ci:abc:42:t:c1", ci, true),
            (&pr42, "c1", "app:github:follow:x:c1", ci, false),
            (&pr42, "c1", "app:github:ci:abc:420:t:c1", ci420, false),
            (&pr42, "c1", "user-message", ci, false),
        ] {
            assert_eq!(is_report(t, ch, &msg(id, 10, body, None)), exp, "{id}");
        }
        assert_eq!(handed_to(&r123, "Workflow run [A #1](https://github.com/o/r/actions/runs/123) in o/r was cancelled; [B #2](https://github.com/o/r/actions/runs/456) took its place, and this conversation follows it now.").as_deref(), Some("456"));
        assert_eq!(
            handed_to(
                &r123,
                "Workflow run [A #1](https://github.com/o/r/actions/runs/123) in o/r cancelled."
            ),
            None
        );
        for (t, text, failed) in [
            (&r123, "Workflow run [x](u) in o/r passed.", false),
            (&r123, "Workflow run [x](u) in o/r failed.", true),
            (&r123, "Workflow run [x](u) in o/r cancelled.", true),
            (&pr42, "CI failed on [O/R#1](u) at abc.", true),
            (&pr42, "Merged [O/R#1](u)", false),
        ] {
            assert_eq!(report_failed(t, text), failed, "{text}");
        }
        assert!(
            refused_credential(&CliError::Auth("expired".into()))
                && !refused_credential(&CliError::Http("reset".into()))
        );
    }
}
