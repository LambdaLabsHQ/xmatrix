use std::collections::HashSet;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use urlencoding::encode as enc;
use xmatrix_cli_core::error::{CliError, Result};

use crate::hub::{Hub, emit_json_or, print_json, with_query};

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Step {
    phase: String,
    at: String,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Retry {
    attempt: u32,
    kind: Option<String>,
    next_attempt_at: Option<String>,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Activity {
    run_status: String,
    instance_status: Option<String>,
    host_name: Option<String>,
    updated_at: String,
    finished_at: Option<String>,
    phase: Option<String>,
    observed_at: Option<String>,
    evidence_stale: Option<bool>,
    wrapper_ready_at: Option<String>,
    wrapper_version: Option<String>,
    error_code: Option<String>,
    #[serde(default)]
    operation_failure: Option<xmatrix_cli_core::protocol::AgentOperationFailure>,
    diagnostic_id: Option<String>,
    connection_retry: Option<Retry>,
    #[serde(default)]
    startup_steps: Vec<Step>,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Run {
    run_id: String,
    instance_id: Option<String>,
    name: Option<String>,
    activity: Activity,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Launch {
    launch_id: String,
    channel_id: String,
    source_message_id: String,
    run_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    instance_id: Option<String>,
    target_name: Option<String>,
    state: String,
    activity: Option<Activity>,
    created_at: String,
    prepared_at: Option<String>,
    command_durable_at: Option<String>,
    admitted_at: Option<String>,
    spawned_at: Option<String>,
    connected_at: Option<String>,
    first_reply_at: Option<String>,
    error_code: Option<String>,
    error_stage: Option<String>,
    retryable: bool,
    #[serde(default)]
    attempt: u32,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Rejection {
    invocation_id: String,
    channel_id: String,
    source_message_id: String,
    target_ref: String,
    code: String,
    message: String,
    rejected_at: String,
    evidence_expires_at: String,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Selection {
    kind: String,
    limit: u16,
    has_older_messages: bool,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Continuation {
    schema_version: u32,
    run_id: String,
    channel_id: String,
    source_message_id: String,
    source_message_version: u64,
    kind: String,
    source_instance_id: String,
    source_run_id: String,
    source_name: String,
    source_ordinal: u64,
    target_instance_id: String,
    target_name: String,
    created_at: String,
    run_created_at: Option<String>,
    predecessor_exited_at: Option<String>,
    handoff_fenced_at: Option<String>,
    reborn: Option<RebornProgress>,
    activity: Option<Activity>,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct RebornProgress {
    state: String,
    stop_required: bool,
    error_code: Option<String>,
    updated_at: String,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Execution {
    id: String,
    channel_id: String,
    source_message_id: String,
    source_entity_version: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    source_input_version: Option<u64>,
    run_id: String,
    instance_id: String,
    agent_name: Option<String>,
    channel_instance_id: Option<String>,
    execution_id: String,
    revision: u64,
    state: String,
    input_disposition: Option<String>,
    started_at: String,
    updated_at: String,
    finished_at: Option<String>,
    observed_at: String,
    run_status: String,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Target {
    id: String,
    channel_id: String,
    source_message_id: String,
    source_entity_version: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    source_input_version: Option<u64>,
    target_name: String,
    channel_instance_id: String,
    resolution: String,
    instance_id: Option<String>,
    run_id: Option<String>,
    run_status: Option<String>,
    created_at: String,
}
#[derive(Debug, Deserialize, Serialize)]
struct ServerVersion {
    id: String,
    tag: Option<String>,
}
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Report {
    schema_version: u32,
    server_version: Option<ServerVersion>,
    reader_version: Option<String>,
    generated_at: String,
    channel_id: String,
    source_message_ids: Vec<String>,
    selection: Selection,
    run: Option<Run>,
    launches: Vec<Launch>,
    #[serde(default)]
    rejections: Vec<Rejection>,
    #[serde(default)]
    continuations: Vec<Continuation>,
    #[serde(default)]
    executions: Vec<Execution>,
    #[serde(default)]
    targets: Vec<Target>,
    next_cursor: Option<String>,
}

pub async fn cmd_diagnose(
    hub_url: &str,
    token: &str,
    target: &str,
    force_run: bool,
    limit: u16,
    message: Option<&str>,
    json: bool,
) -> Result<()> {
    let mut report = tokio::time::timeout(
        Duration::from_secs(30),
        load(hub_url, token, target, force_run, limit, message),
    )
    .await
    .map_err(|_| CliError::Relay("Invocation diagnosis timed out; nothing was changed".into()))??;
    report.reader_version = Some(xmatrix_cli_core::version::current().to_string());
    emit_json_or(json, &report, || print_report(&report))
}

async fn load(
    hub_url: &str,
    token: &str,
    target: &str,
    force_run: bool,
    limit: u16,
    message: Option<&str>,
) -> Result<Report> {
    let hub = Hub::new(hub_url, token);
    let run_mode = force_run || target.starts_with("run:");
    if run_mode && message.is_some() {
        return Err(CliError::Relay(
            "--message applies to Channel diagnosis only".into(),
        ));
    }
    let ch_id = if run_mode {
        None
    } else {
        Some(hub.resolve_channel(target).await?)
    };
    let mut body = if run_mode {
        serde_json::json!({"runId": target, "limit": limit})
    } else {
        serde_json::json!({"channelId": ch_id, "limit": limit})
    };
    if let Some(m) = message {
        body["sourceMessageIds"] = serde_json::json!([m]);
    }
    let (mut combined, mut cursors, mut seen): (
        Option<Report>,
        HashSet<String>,
        [HashSet<String>; 5],
    ) = Default::default();
    for _ in 0..50 {
        let mut p: Report = hub
            .post("/api/invocations/diagnostics", Some(body.clone()))
            .await?;
        let oversized = [
            p.source_message_ids.len(),
            p.launches.len(),
            p.rejections.len(),
            p.continuations.len(),
            p.executions.len(),
            p.targets.len(),
        ]
        .into_iter()
        .any(|n| n > 100);
        if p.schema_version != 1
            || oversized
            || ch_id.as_ref().is_some_and(|id| id != &p.channel_id)
            || (run_mode && p.run.as_ref().is_none_or(|r| r.run_id != target))
            || combined.as_ref().is_some_and(|f| {
                f.channel_id != p.channel_id || f.source_message_ids != p.source_message_ids
            })
        {
            return Err(CliError::Relay(
                "Diagnostic response scope is invalid".into(),
            ));
        }
        let sel: HashSet<&str> = p.source_message_ids.iter().map(String::as_str).collect();
        let ch = p.channel_id.as_str();
        macro_rules! check {
            ($i:expr, $lbl:expr, $items:expr, |$x:ident| $id:expr, $ok:expr) => {
                for $x in $items {
                    if !($ok)
                        || $x.channel_id != ch
                        || !sel.contains($x.source_message_id.as_str())
                        || !seen[$i].insert($id.clone())
                    {
                        return Err(CliError::Relay(format!(
                            "Diagnostic {} page is inconsistent",
                            $lbl
                        )));
                    }
                }
            };
        }
        check!(
            0,
            "launch",
            &p.launches,
            |x| x.launch_id,
            !run_mode || x.run_id == target
        );
        check!(
            1,
            "rejection",
            &p.rejections,
            |x| x.invocation_id,
            !run_mode
        );
        let next = p.next_cursor.take();
        check!(
            2,
            "continuation",
            &p.continuations,
            |x| x.run_id,
            x.schema_version == 1 && (!run_mode || x.run_id == target)
        );
        check!(
            3,
            "execution",
            &p.executions,
            |x| x.id,
            !run_mode || x.run_id == target
        );
        check!(
            4,
            "target",
            &p.targets,
            |x| x.id,
            !run_mode || x.run_id.as_deref() == Some(target)
        );
        body["sourceMessageIds"] = serde_json::json!(p.source_message_ids);
        if let Some(f) = combined.as_mut() {
            f.launches.append(&mut p.launches);
            f.rejections.append(&mut p.rejections);
            f.continuations.append(&mut p.continuations);
            f.executions.append(&mut p.executions);
            f.targets.append(&mut p.targets);
        } else {
            combined = Some(p);
        }
        match next {
            None => return Ok(combined.expect("first page stored")),
            Some(c) if !c.is_empty() && c.len() <= 2000 && cursors.insert(c.clone()) => {
                body["cursor"] = serde_json::json!(c)
            }
            _ => {
                return Err(CliError::Relay(
                    "Diagnostic pagination did not advance".into(),
                ));
            }
        }
    }
    Err(CliError::Relay(
        "Diagnostic pagination exceeded its bound; use --message or --run".into(),
    ))
}

fn safe(text: &str) -> String {
    text.chars()
        .filter(|ch| !ch.is_control())
        .take(300)
        .collect()
}

fn kvs(rows: &[(&str, Option<&str>)]) {
    for &(label, val) in rows {
        if let Some(v) = val {
            println!("  {label}: {}", safe(v));
        }
    }
}

fn timeline(rows: &[(&str, Option<&str>)]) {
    for &(name, at) in rows {
        if let Some(at) = at {
            println!("  {}  {name}", safe(at));
        }
    }
}

fn print_activity(a: &Activity) {
    kvs(&[(
        "Agent wrapper version",
        Some(a.wrapper_version.as_deref().unwrap_or("unreported")),
    )]);
    println!(
        "  Run record: {} | wrapper phase: {}",
        safe(&a.run_status),
        safe(a.phase.as_deref().unwrap_or("unconfirmed"))
    );
    if a.evidence_stale == Some(true) {
        println!("  Machine evidence is stale; current execution is not confirmed.");
    }
    for s in &a.startup_steps {
        println!("  {}  {}", safe(&s.at), safe(&s.phase));
    }
    if let Some(r) = &a.connection_retry {
        println!(
            "  {} retries: {}",
            safe(r.kind.as_deref().unwrap_or("Connection")),
            r.attempt
        );
        kvs(&[("Retry scheduled", r.next_attempt_at.as_deref())]);
    }
    kvs(&[
        (
            "Failed step",
            a.operation_failure.as_ref().map(|f| f.stage.as_str()),
        ),
        (
            "Failure origin",
            a.operation_failure
                .as_ref()
                .and_then(|f| f.origin_stage.as_deref()),
        ),
        ("Error", a.error_code.as_deref()),
        ("Diagnostic", a.diagnostic_id.as_deref()),
    ]);
}

fn print_report(report: &Report) {
    if let Some(v) = &report.reader_version {
        println!("Diagnostic CLI: {}", safe(v));
    }
    if let Some(v) = &report.server_version {
        let tag = v
            .tag
            .as_ref()
            .map(|t| format!(" ({})", safe(t)))
            .unwrap_or_default();
        println!("Hub version: {}{tag}", safe(&v.id));
    }
    println!(
        "Channel: {}\nObserved: {}",
        safe(&report.channel_id),
        safe(&report.generated_at)
    );
    if report.selection.kind == "recent-messages" {
        let hint = if report.selection.has_older_messages {
            " (use --message or a Run ID for older invocations)"
        } else {
            ""
        };
        println!(
            "Selection: latest {} messages{hint}",
            report.selection.limit
        );
    }
    if let Some(run) = &report.run {
        println!("Run: {}", safe(&run.run_id));
        print_activity(&run.activity);
    }
    for l in &report.launches {
        let who = l
            .target_name
            .as_deref()
            .or(l.instance_id.as_deref())
            .unwrap_or("Agent");
        println!("\n@{} · launch record: {}", safe(who), safe(&l.state));
        kvs(&[
            ("Launch", Some(&l.launch_id)),
            ("Source message", Some(&l.source_message_id)),
        ]);
        timeline(&[
            ("prepared", l.prepared_at.as_deref()),
            ("command stored", l.command_durable_at.as_deref()),
            ("machine admitted", l.admitted_at.as_deref()),
            ("process created", l.spawned_at.as_deref()),
            ("server connection claim", l.connected_at.as_deref()),
            ("first reply committed", l.first_reply_at.as_deref()),
        ]);
        if let Some(a) = &l.activity {
            print_activity(a);
        }
        kvs(&[
            ("Launch error", l.error_code.as_deref()),
            ("Failed stage", l.error_stage.as_deref()),
        ]);
        if l.attempt > 0 {
            println!("  Command delivery retries: {}", l.attempt);
        }
        if l.retryable && l.state == "failed" {
            println!("  Startup retry is available in the invocation details.");
        }
    }
    for r in &report.rejections {
        println!(
            "\n@{} · not started\n  {}: {}",
            safe(&r.target_ref),
            safe(&r.code),
            safe(&r.message)
        );
    }
    for c in &report.continuations {
        println!(
            "\n@{} → @{} · {}",
            safe(&c.source_name),
            safe(&c.target_name),
            safe(&c.kind)
        );
        kvs(&[
            ("Run", Some(&c.run_id)),
            ("Source message", Some(&c.source_message_id)),
        ]);
        let created = c
            .run_created_at
            .as_deref()
            .or_else(|| c.reborn.is_none().then_some(c.created_at.as_str()));
        timeline(&[
            (
                "previous process stopped",
                c.predecessor_exited_at.as_deref(),
            ),
            ("handoff recorded", c.handoff_fenced_at.as_deref()),
            ("successor Run created", created),
        ]);
        if let Some(r) = &c.reborn {
            let stop = if r.stop_required {
                "required"
            } else {
                "not required"
            };
            let err = r
                .error_code
                .as_deref()
                .map(|e| format!(" · {}", safe(e)))
                .unwrap_or_default();
            println!(
                "  Reborn: {} (stop {stop}; updated {}){err}",
                safe(&r.state),
                safe(&r.updated_at)
            );
        }
        match &c.activity {
            Some(a) => print_activity(a),
            None => println!("  Successor Run: not created yet"),
        }
    }
    for t in &report.targets {
        println!(
            "\n@{}:{} · target {}",
            safe(&t.target_name),
            safe(&t.channel_instance_id),
            safe(&t.resolution)
        );
        kvs(&[
            ("Source message", Some(&t.source_message_id)),
            ("Original Run", t.run_id.as_deref()),
        ]);
    }
    for e in &report.executions {
        println!(
            "\nExecution: {} · {}",
            safe(&e.execution_id),
            safe(&e.state)
        );
        kvs(&[("Run", Some(&e.run_id)), ("Instance", Some(&e.instance_id))]);
        println!(
            "  Source message: {} (version {})",
            safe(&e.source_message_id),
            e.source_entity_version
        );
        kvs(&[
            ("Started", Some(&e.started_at)),
            ("Updated", Some(&e.updated_at)),
            ("Observed", Some(&e.observed_at)),
            ("Input", e.input_disposition.as_deref()),
            ("Finished", e.finished_at.as_deref()),
        ]);
    }
    if report.run.is_none()
        && report.launches.is_empty()
        && report.rejections.is_empty()
        && report.continuations.is_empty()
        && report.executions.is_empty()
        && report.targets.is_empty()
    {
        println!("No invocation evidence in this selection.");
    }
}

pub async fn cmd_decision_evidence(
    hub_url: &str,
    token: &str,
    target: &str,
    message: &str,
    ref_id: &str,
) -> Result<()> {
    let hub = Hub::new(hub_url, token);
    let (_, base) = hub
        .channel_route(
            target,
            &format!("/messages/{}/decision-evidence", enc(message)),
        )
        .await?;
    let route = with_query(&base, &[("refId", (!ref_id.is_empty()).then_some(ref_id))]);
    let value: serde_json::Value = tokio::time::timeout(Duration::from_secs(30), hub.get(&route))
        .await
        .map_err(|_| CliError::Relay("Decision evidence read timed out".into()))??;
    print_json(&value)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hub::test_util::parse;

    #[tokio::test]
    async fn diagnosis_uses_read_endpoint_and_drops_unknown_private_fields() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub_url, server) = crate::http_fixture::spawn_barrier_server(
            1,
            "application/json",
            |headers, body| {
                assert!(headers.starts_with("POST /api/invocations/diagnostics "));
                assert_eq!(
                    serde_json::from_slice::<serde_json::Value>(body).unwrap()["runId"],
                    "run:one"
                );
                br#"{"schemaVersion":1,"generatedAt":"2026-09-13T00:00:00Z","channelId":"channel","sourceMessageIds":["message"],"selection":{"kind":"run","limit":1,"hasOlderMessages":false},"run":{"runId":"run:one","activity":{"runStatus":"exited","updatedAt":"2026-09-13T00:00:00Z","phase":"wrapper_startup_failed","token":"PRIVATE_SENTINEL","cwd":"/private/path"}},"launches":[{"launchId":"launch","channelId":"channel","sourceMessageId":"message","runId":"run:one","state":"connected","createdAt":"2026-09-13T00:00:00Z","retryable":false,"sourceMention":"@agent:new:/private/path","errorMessage":"PRIVATE_SENTINEL"}],"targets":[{"id":"target","channelId":"channel","sourceMessageId":"message","sourceEntityVersion":1,"targetName":"agent","channelInstanceId":"1","resolution":"resolved","runId":"run:one","createdAt":"2026-09-13T00:00:00Z","sourceMention":"PRIVATE_SENTINEL","sourceBodyHash":"PRIVATE_SENTINEL"}],"executions":[{"id":"binding","channelId":"channel","sourceMessageId":"message","sourceEntityVersion":1,"sourceBodyHash":"PRIVATE_SENTINEL","runId":"run:one","instanceId":"instance","executionId":"execution","revision":2,"state":"completed","inputDisposition":"submitted","runStatus":"exited","startedAt":"2026-09-13T00:00:00Z","updatedAt":"2026-09-13T00:00:01Z","observedAt":"2026-09-13T00:00:02Z"}],"rejections":[],"nextCursor":null,"rawStderr":"PRIVATE_SENTINEL"}"#.to_vec()
            },
        );
        let report = load(&hub_url, "fixture-token", "run:one", false, 20, None)
            .await
            .unwrap();
        server.join().unwrap();
        let json = serde_json::to_string(&report).unwrap();
        assert!(
            json.contains("wrapper_startup_failed") && report.executions[0].state == "completed"
        );
        assert_eq!((report.executions.len(), report.targets.len()), (1, 1));
        for forbidden in ["PRIVATE_SENTINEL", "/private/path", "sourceMention"] {
            assert!(!json.contains(forbidden), "{forbidden}");
        }
    }

    #[test]
    fn safe_output_and_continuation_records_strip_control_and_private_fields() {
        assert_eq!(safe("agent\x1b[2J\nname"), "agent[2Jname");
        assert_eq!(safe(&"a".repeat(1000)).len(), 300);

        let reborn: Continuation = parse(
            r#"{"schemaVersion":1,"kind":"reborn","runId":"successor","channelId":"channel","sourceMessageId":"message","sourceMessageVersion":1,"sourceInstanceId":"instance-a","sourceRunId":"prior","sourceName":"Alpha","sourceOrdinal":1,"targetInstanceId":"instance-a","targetName":"Alpha","createdAt":"2026-09-13T00:00:00Z","reborn":{"state":"failed","stopRequired":true,"errorCode":"reborn_spawn_failed","updatedAt":"2026-09-13T00:00:05Z"}}"#,
        );
        let r = reborn.reborn.expect("reborn progress");
        assert!(
            reborn.activity.is_none()
                && r.state == "failed"
                && r.error_code.as_deref() == Some("reborn_spawn_failed")
        );

        let handoff: Continuation = parse(
            r#"{"schemaVersion":1,"kind":"handoff","runId":"successor","channelId":"channel","sourceMessageId":"message","sourceMessageVersion":1,"sourceInstanceId":"instance-a","sourceRunId":"prior","sourceName":"Alpha","sourceOrdinal":1,"targetInstanceId":"instance-b","targetName":"Beta","createdAt":"2026-09-13T00:00:00Z","sourceMention":"PRIVATE_SENTINEL","sourceContentHash":"PRIVATE_SENTINEL","metadata":{"token":"PRIVATE_SENTINEL"},"activity":{"runStatus":"running","updatedAt":"2026-09-13T00:00:00Z","phase":"runtime_ready"}}"#,
        );
        assert_eq!(
            (handoff.source_run_id.as_str(), handoff.run_id.as_str()),
            ("prior", "successor")
        );
        assert!(
            handoff.activity.is_some()
                && !serde_json::to_string(&handoff)
                    .unwrap()
                    .contains("PRIVATE_SENTINEL")
        );
    }
}
