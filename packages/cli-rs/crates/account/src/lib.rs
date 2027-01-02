#![deny(warnings)]

pub mod billing;

use colored::Colorize;
use serde::Deserialize;
use std::time::Duration;
use xmatrix_cli_agent::ensure_local_daemon_started;
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::protocol::{self, HubRoutes, with_route};
use xmatrix_cli_core::{auth, config, daemon_auth, http, telemetry_consent};
use xmatrix_cli_update::{
    UpdateHintTarget, default_cli_release_api_url, warn_if_cli_update_available,
};

pub async fn cmd_login(
    hub_url: &str,
    machine_name: Option<&str>,
    connect: Option<&str>,
) -> error::Result<()> {
    use daemon_auth::DaemonSessionReloadOutcome as Reload;
    let response = match connect {
        Some(setup_intent) => auth::login_for_setup_intent(hub_url, setup_intent).await?,
        None => auth::login_with_browser(hub_url).await?,
    };
    if config::normalized_hub_origin(&response.hub_url) != config::normalized_hub_origin(hub_url) {
        return Err(CliError::Auth(format!(
            "Login returned a session for {}, but this command targets {}; no session was saved",
            config::normalized_hub_origin(&response.hub_url),
            config::normalized_hub_origin(hub_url)
        )));
    }
    let user = response.user.clone();
    let session = config::save_session(
        response.token,
        response.refresh_token,
        user.clone(),
        response.hub_url,
        response.relay_url,
        None,
    )
    .await?;

    println!(
        "{} Logged in as {} ({})\n  Hub: {}",
        "✓".green().bold(),
        user.name.as_deref().unwrap_or(""),
        user.email.dimmed(),
        session.hub_url.dimmed(),
    );
    if telemetry_consent::telemetry_on_by_default(&session.hub_url, &session.token).await {
        println!(
            "  This beta sends diagnostics to help fix bugs. Turn off: {}",
            "xmatrix config telemetry off".bold()
        );
    }
    let hostname = connect.map(|_| auth::local_hostname());
    xmatrix_cli_core::machine_naming::ensure_machine_name(
        &session,
        machine_name,
        hostname.as_deref(),
    )
    .await?;
    let rejoined = rejoin_this_machine(&session).await;
    if let Some(setup_intent) = connect {
        report_setup_machine(&session, setup_intent).await;
    }
    if protocol::normalize_hub_url(Some(&config::active_hub_url().await))
        != protocol::normalize_hub_url(Some(&session.hub_url))
    {
        println!("  Saved for this Hub without changing the active daemon environment");
        return Ok(());
    }
    if xmatrix_cli_core::run_env::var("XMATRIX_SKIP_DAEMON_AUTOSTART")
        .ok()
        .as_deref()
        == Some("1")
    {
        return Ok(());
    }
    let initial_sync = daemon_auth::reload_saved_session_in_local_daemon().await?;
    let mut woke_idle = if initial_sync == Reload::Unavailable {
        use xmatrix_cli_core::daemon_control::{wake_after_naming, wake_disabled_after_rejoin};
        let dir = config::config_dir();
        (rejoined && wake_disabled_after_rejoin(&dir, &session.hub_url).await?)
            || wake_after_naming(&dir, &session.hub_url).await?
    } else {
        false
    };
    let unsupported_err = || {
        CliError::Auth(
            "Login was saved, but the running daemon is too old for live session reload; update and restart the daemon once"
                .into(),
        )
    };
    match initial_sync {
        Reload::Reloaded => {
            println!(
                "{} Updated the running daemon without restarting agents",
                "✓".green().bold()
            );
        }
        Reload::AlreadyCurrent => {}
        Reload::Unsupported => return Err(unsupported_err()),
        Reload::Unavailable => {
            if !woke_idle
                && let Err(err) =
                    ensure_local_daemon_started(&session.hub_url, &session.token).await
            {
                return Err(CliError::Launch(format!(
                    "Login was saved, but the local daemon could not be started: {err}. Run `xmatrix daemon doctor` to check its state."
                )));
            }
            match wait_for_daemon_session_reload(&session.hub_url, &mut woke_idle).await? {
                Reload::Reloaded | Reload::AlreadyCurrent => {}
                Reload::Unavailable => {
                    return Err(CliError::Auth(
                        "Login was saved. The local daemon has not confirmed the session. Run `xmatrix daemon doctor` to check its state. Running agents were left in place."
                            .into(),
                    ));
                }
                Reload::Unsupported => return Err(unsupported_err()),
            }
        }
    }
    if rejoined && !woke_idle {
        restart_daemon_after_rejoin().await;
    }
    report_daemon_connection(&session.hub_url).await;
    Ok(())
}

/// The OS can start a process and the local broker can accept a login before
/// the Hub admits the control socket. A slow start must not undo login or
/// trigger another service installation.
pub async fn report_daemon_connection(hub_url: &str) {
    let config_dir = config::config_dir();
    if let Some(advice) = pending_connection_advice(&config_dir, hub_url).await {
        eprintln!("Connection not yet confirmed. {advice}");
    }
}

pub async fn pending_connection_advice(
    config_dir: &std::path::Path,
    hub_url: &str,
) -> Option<&'static str> {
    use xmatrix_cli_core::daemon_control::{DaemonControlOutcome, daemon_status};
    let expected_hub = config::normalized_hub_origin(hub_url);
    let connected = async {
        loop {
            if let Ok(DaemonControlOutcome::Available(status)) = daemon_status(config_dir).await
                && config::normalized_hub_origin(&status.hub_url) == expected_hub
            {
                match status.lifecycle.as_str() {
                    "ready" => return None,
                    xmatrix_cli_core::daemon_control::MACHINE_NAME_REQUIRED => {
                        return Some(xmatrix_cli_core::machine_naming::NAME_REQUIRED_ADVICE);
                    }
                    "degraded" if status.detail.as_deref() == Some("login required") => {
                        return Some("Run `xmatrix login` to sign in again.");
                    }
                    "disabled" => return Some("Run `xmatrix login` to reconnect."),
                    _ => {}
                }
            }
            tokio::time::sleep(Duration::from_millis(500)).await;
        }
    };
    tokio::time::timeout(Duration::from_secs(12), connected)
        .await
        .unwrap_or(Some(
            "Run `xmatrix daemon doctor` to see the current step. Check the network and proxy settings. \
             If it stays offline, check for active tasks before restarting from the desktop app.",
        ))
}

/// Logging in on a Machine its owner removed is how it comes back. A daemon
/// refreshing its credential never asks for this, so a removed Machine that
/// merely wakes up stays removed.
/// Tells the page that showed the setup command which Machine this terminal became,
/// so it can follow the machine coming online. The page is only a view: failing to
/// tell it leaves the machine connected and is reported, not fatal.
async fn report_setup_machine(session: &config::CliSession, setup_intent: &str) {
    let Ok(identity) = config::machine_identity_for_owner(&session.user.id).await else {
        return;
    };
    let url = format!(
        "{}/{}/machine",
        with_route(&session.hub_url, HubRoutes::SETUP_INTENTS),
        urlencoding::encode(setup_intent.trim())
    );
    let body = serde_json::json!({ "machineId": identity.machine_id });
    if let Err(error) =
        http::request_json::<serde_json::Value>(&url, "POST", Some(&session.token), Some(body))
            .await
    {
        eprintln!(
            "{} Connected, but the xMatrix page could not be told: {error}",
            "!".yellow().bold()
        );
    }
}

async fn rejoin_this_machine(session: &config::CliSession) -> bool {
    let Ok(identity) = config::machine_identity_for_owner(&session.user.id).await else {
        return false;
    };
    let url = format!(
        "{}/{}/rejoin",
        with_route(&session.hub_url, HubRoutes::MACHINES),
        urlencoding::encode(&identity.machine_id)
    );
    match http::request_json::<serde_json::Value>(&url, "POST", Some(&session.token), None).await {
        Ok(response)
            if response
                .get("rejoined")
                .and_then(serde_json::Value::as_bool)
                == Some(true) =>
        {
            println!(
                "{} Added this machine back to your account",
                "✓".green().bold()
            );
            true
        }
        Ok(_) => false,
        Err(error) => {
            eprintln!(
                "{} Could not check whether this machine was removed: {error}",
                "⚠".yellow().bold()
            );
            false
        }
    }
}

async fn restart_daemon_after_rejoin() {
    let restarted =
        xmatrix_cli_core::daemon_control::request_daemon_restart(&config::config_dir()).await;
    if !matches!(
        restarted,
        Ok(xmatrix_cli_core::daemon_control::DaemonControlOutcome::Available(_))
    ) {
        println!(
            "  If this machine's daemon stays stopped, run: {}",
            "xmatrix setup daemon".bold()
        );
    }
}

async fn wait_for_daemon_session_reload(
    hub_url: &str,
    woke_idle: &mut bool,
) -> error::Result<daemon_auth::DaemonSessionReloadOutcome> {
    for _ in 0..20 {
        match daemon_auth::reload_saved_session_in_local_daemon().await? {
            daemon_auth::DaemonSessionReloadOutcome::Unavailable => {
                // A lookup started before naming can finish closing the old
                // daemon session after login's first wake check.
                if !*woke_idle {
                    *woke_idle = xmatrix_cli_core::daemon_control::wake_after_naming(
                        &config::config_dir(),
                        hub_url,
                    )
                    .await?;
                }
                tokio::time::sleep(Duration::from_millis(250)).await;
            }
            outcome => return Ok(outcome),
        }
    }
    Ok(daemon_auth::DaemonSessionReloadOutcome::Unavailable)
}

pub async fn cmd_logout(hub_url: &str, all: bool) -> error::Result<()> {
    if all {
        for session in config::sessions_in_state_root(&config::config_dir()).await {
            auth::end_hub_session(&session).await;
        }
        config::clear_all_sessions().await?;
        println!("{} Logged out of all stored sessions", "✓".green().bold());
    } else {
        if let Some(session) = config::load_session_for_hub(hub_url).await {
            auth::end_hub_session(&session).await;
        }
        config::clear_session_for_hub(hub_url).await?;
        println!("{} Logged out of {}", "✓".green().bold(), hub_url);
    }
    Ok(())
}

pub async fn cmd_whoami(hub_url: &str) -> error::Result<()> {
    let session = config::load_session_for_hub(hub_url)
        .await
        .ok_or_else(|| CliError::Auth("Not logged in. Run: xmatrix login".into()))?;

    let verified = verify_saved_session(&session).await;
    let (session, user, verified_remote) = match verified {
        Ok(user) => (session, user, true),
        Err(initial_err) => match auth::refresh_cli_session(&session).await {
            Ok(refreshed) => match verify_saved_session(&refreshed).await {
                Ok(user) => (refreshed, user, true),
                Err(refreshed_err) => {
                    eprintln!(
                        "{} saved session could not be verified with the Hub after refresh: {refreshed_err}",
                        "⚠".yellow().bold()
                    );
                    let cached_user = refreshed.user.clone();
                    (refreshed, cached_user, false)
                }
            },
            Err(refresh_err) => {
                eprintln!(
                    "{} saved session could not be verified with the Hub: {initial_err}",
                    "⚠".yellow().bold()
                );
                eprintln!(
                    "{} session refresh failed: {refresh_err}",
                    "⚠".yellow().bold()
                );
                (session.clone(), session.user.clone(), false)
            }
        },
    };

    println!(
        "{}  {}\n{} {}\n{}    {}\n{}   {}\n{} {}\n{} {}",
        "User:".bold(),
        user.name.as_deref().unwrap_or("(no name)"),
        "Email:".bold(),
        user.email,
        "ID:".bold(),
        user.id,
        "Hub:".bold(),
        session.hub_url,
        "Environment:".bold(),
        environment_label(&session.hub_url),
        "Verified:".bold(),
        if verified_remote { "yes" } else { "no" },
    );
    Ok(())
}

async fn verify_saved_session(session: &config::CliSession) -> error::Result<protocol::AuthUser> {
    #[derive(Deserialize)]
    struct MeResponse {
        user: protocol::AuthUser,
    }

    let response: MeResponse = http::request_json(
        &with_route(&session.hub_url, HubRoutes::ME),
        "GET",
        Some(&session.token),
        None,
    )
    .await?;
    Ok(response.user)
}

pub async fn cmd_status(hub_url: &str) -> error::Result<()> {
    let url = with_route(hub_url, HubRoutes::STATUS);
    let resp: serde_json::Value = http::request_json(&url, "GET", None, None).await?;

    println!(
        "{} Hub is reachable\n  Environment: {}\n  Hub: {hub_url}",
        "✓".green().bold(),
        environment_label(hub_url)
    );
    if let Some(status) = resp.get("status").and_then(|v| v.as_str()) {
        println!("  Status: {status}");
    }
    warn_if_cli_update_available(default_cli_release_api_url(), UpdateHintTarget::Cli).await;
    Ok(())
}

fn environment_label(hub_url: &str) -> &'static str {
    if config::normalized_hub_origin(hub_url) == protocol::DEFAULT_HUB_URL {
        "production"
    } else {
        "custom"
    }
}

pub async fn cmd_list(hub_url: &str, token: &str, json_output: bool) -> error::Result<()> {
    #[derive(Deserialize)]
    struct AgentsResponse {
        instances: Vec<protocol::SerializedAgent>,
    }

    let url = with_route(hub_url, HubRoutes::AGENT_INSTANCES);
    let response: AgentsResponse = http::request_json(&url, "GET", Some(token), None).await?;
    let current_channel = xmatrix_cli_core::run_env::var("XMATRIX_AUTO_JOIN_CHANNEL_ID")
        .ok()
        .and_then(|v| clean_opt(Some(&v)));
    let mut agents = response.instances;
    if let Some(channel_id) = current_channel.as_deref()
        && let Some(channel) = fetch_current_channel(hub_url, token, channel_id).await
    {
        merge_addressable_channel_peers(&mut agents, &channel);
    }

    let now = time::OffsetDateTime::now_utc();
    if json_output {
        let views = agent_usage_views_in_channel(&agents, now, current_channel.as_deref());
        let rendered = serde_json::to_string_pretty(&views)
            .map_err(|err| CliError::Launch(format!("Failed to serialize agent list: {err}")))?;
        xmatrix_cli_core::stdout::write_stdout_line(format_args!("{rendered}"))?;
        return Ok(());
    }
    if agents.is_empty() {
        xmatrix_cli_core::stdout::write_stdout_line(format_args!("No agents connected."))?;
        return Ok(());
    }
    let mut out = std::io::stdout().lock();
    for line in format_agent_list_lines(&agents, now, current_channel.as_deref()) {
        if !xmatrix_cli_core::stdout::write_line(&mut out, format_args!("{line}"))? {
            return Ok(());
        }
    }
    xmatrix_cli_core::stdout::write_line(
        &mut out,
        format_args!(
            "{}",
            "Which harnesses each Machine runs, online and quota: xmatrix agent list".dimmed()
        ),
    )?;
    Ok(())
}

async fn fetch_current_channel(
    hub_url: &str,
    token: &str,
    channel_id: &str,
) -> Option<protocol::SerializedChannel> {
    #[derive(Deserialize)]
    struct ChannelsResponse {
        channels: Vec<protocol::SerializedChannel>,
    }

    let url = format!(
        "{}?familyOfChannelId={}",
        with_route(hub_url, HubRoutes::CHANNELS),
        urlencoding::encode(channel_id),
    );
    let response: ChannelsResponse = http::request_json(&url, "GET", Some(token), None)
        .await
        .ok()?;
    response
        .channels
        .into_iter()
        .find(|channel| channel.id == channel_id)
}

/// Mirrors `ADDRESSABLE_AGENT_INSTANCE_RESTS` in
/// `packages/protocol/src/authority-foundation.ts` (`wake_failed` and stopped
/// require `:reborn` and are excluded).
fn is_addressable_rest(rest: Option<&str>) -> bool {
    matches!(rest, Some("sleeping" | "interrupted" | "waking"))
}

/// Mirrors `LIVE_AGENT_STATUSES` in `packages/protocol/src/authority-foundation.ts`.
fn is_live_status(status: &str) -> bool {
    matches!(status, "online" | "busy" | "idle")
}

/// Merge addressable resting Instances (`sleeping`, `interrupted`, `waking`)
/// from the current Channel's presence into the live `/api/agent-instances`
/// list so an Agent can discover peers that a message will wake without
/// showing `wake_failed` or stopped Instances.
fn merge_addressable_channel_peers(
    agents: &mut Vec<protocol::SerializedAgent>,
    channel: &protocol::SerializedChannel,
) {
    let mut existing: std::collections::HashSet<String> = agents
        .iter()
        .map(|agent| {
            agent
                .instance_id
                .as_deref()
                .unwrap_or(&agent.id)
                .to_string()
        })
        .collect();
    let Some(presence) = channel.member_presence.as_ref() else {
        return;
    };
    for member in presence.values() {
        if member.kind != "agent" {
            continue;
        }
        let Some(instances) = member.instances.as_ref() else {
            continue;
        };
        for instance in instances {
            if existing.contains(&instance.id) {
                continue;
            }
            if !is_live_status(&instance.status) && !is_addressable_rest(instance.rest.as_deref()) {
                continue;
            }
            let name = member
                .label
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .unwrap_or_else(|| instance.label.split(':').next().unwrap_or(&instance.label))
                .to_string();
            let status = instance
                .rest
                .as_deref()
                .filter(|rest| !is_live_status(&instance.status) && !rest.is_empty())
                .unwrap_or(&instance.status)
                .to_string();
            existing.insert(instance.id.clone());
            agents.push(protocol::SerializedAgent {
                id: instance.id.clone(),
                instance_id: Some(instance.id.clone()),
                user_id: String::new(),
                name,
                agent_type: "agent".into(),
                lifetime: Some("short".into()),
                email: String::new(),
                metadata: serde_json::json!({ "channelId": channel.id }),
                connected_at: instance.connected_at.clone(),
                last_seen_at: instance.last_seen_at.clone(),
                status,
                avatar_url: member.avatar_url.clone(),
                runtime_state: instance.runtime_state.clone(),
                model: instance.model.clone(),
                usage: instance.usage.clone(),
                instances: Some(vec![instance.clone()]),
            });
        }
    }
}

fn split_instance_id(raw: &str) -> Option<(&str, &str)> {
    let (channel_id, ordinal) = raw.rsplit_once(':')?;
    if channel_id.is_empty()
        || ordinal.is_empty()
        || ordinal.starts_with('0')
        || !ordinal.bytes().all(|byte| byte.is_ascii_digit())
    {
        return None;
    }
    Some((channel_id, ordinal))
}

fn clean_opt(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

fn first_instance(agent: &protocol::SerializedAgent) -> Option<&protocol::SerializedAgentInstance> {
    agent.instances.as_deref()?.first()
}

fn agent_channel_and_ordinal(
    agent: &protocol::SerializedAgent,
) -> (Option<String>, Option<String>) {
    let parsed = split_instance_id(agent.instance_id.as_deref().unwrap_or(&agent.id));
    let channel_id = clean_opt(agent.metadata.get("channelId").and_then(|v| v.as_str()))
        .or_else(|| parsed.map(|(channel, _)| channel.to_string()));
    let ordinal = clean_opt(first_instance(agent).and_then(|i| i.channel_instance_id.as_deref()))
        .or_else(|| parsed.map(|(_, ordinal)| ordinal.to_string()));
    (channel_id, ordinal)
}

fn agent_address_with_ordinal(name: &str, ordinal: Option<&str>) -> Option<String> {
    ordinal.map(|ordinal| format!("@{}:{ordinal}", name.trim()))
}

fn agent_rest_state(agent: &protocol::SerializedAgent) -> Option<String> {
    clean_opt(first_instance(agent).and_then(|i| i.rest.as_deref()))
        .or_else(|| is_addressable_rest(Some(agent.status.as_str())).then(|| agent.status.clone()))
}

fn sort_agents_for_display<'a>(
    agents: &'a [protocol::SerializedAgent],
    current_channel: Option<&str>,
) -> Vec<&'a protocol::SerializedAgent> {
    let mut ordered: Vec<&protocol::SerializedAgent> = agents.iter().collect();
    ordered.sort_by(|left, right| {
        let (left_ch, left_ord) = agent_channel_and_ordinal(left);
        let (right_ch, right_ord) = agent_channel_and_ordinal(right);
        let left_here = current_channel.is_some_and(|ch| left_ch.as_deref() == Some(ch));
        let right_here = current_channel.is_some_and(|ch| right_ch.as_deref() == Some(ch));
        right_here
            .cmp(&left_here)
            .then_with(|| {
                if left_here && right_here {
                    let left_num = left_ord.as_deref().and_then(|v| v.parse::<u64>().ok());
                    let right_num = right_ord.as_deref().and_then(|v| v.parse::<u64>().ok());
                    left_num.cmp(&right_num)
                } else {
                    std::cmp::Ordering::Equal
                }
            })
            .then_with(|| left.name.cmp(&right.name))
            .then_with(|| left.id.cmp(&right.id))
    });
    ordered
}

fn format_agent_row(agent: &protocol::SerializedAgent, now: time::OffsetDateTime) -> String {
    // The Hub reports `offline` for an Instance whose machine is unreachable:
    // its socket is open, but nothing sent to it will be acted on. Yellow is
    // work in hand, green is free (docs/design/agent-status.md).
    let status = display_status(agent);
    let status_colored = match status {
        "online" | "idle" => status.green().to_string(),
        "offline" => status.red().to_string(),
        _ => status.yellow().to_string(),
    };
    let (channel_id, ordinal) = agent_channel_and_ordinal(agent);
    let address = agent_address_with_ordinal(&agent.name, ordinal.as_deref())
        .unwrap_or_else(|| agent.name.clone());
    let channel_display = channel_id.unwrap_or_else(|| "-".into());
    format!(
        "{:<24} {:<11} {:<24} {}",
        address,
        status_colored,
        quota_summary(agent.usage.as_ref(), now),
        channel_display.dimmed()
    )
}

fn format_agent_list_lines(
    agents: &[protocol::SerializedAgent],
    now: time::OffsetDateTime,
    current_channel: Option<&str>,
) -> Vec<String> {
    let ordered = sort_agents_for_display(agents, current_channel);
    let header = format!(
        "{:<24} {:<11} {:<24} {}",
        "ADDRESS".bold(),
        "STATUS".bold(),
        "QUOTA".bold(),
        "CHANNEL".bold()
    );
    let push_rows = |lines: &mut Vec<String>, rows: &[&protocol::SerializedAgent]| {
        lines.push(header.clone());
        lines.extend(rows.iter().map(|a| format_agent_row(a, now)));
    };
    let mut lines = Vec::new();
    let Some(channel_id) = current_channel else {
        push_rows(&mut lines, &ordered);
        return lines;
    };
    let (here, elsewhere): (Vec<_>, Vec<_>) = ordered
        .into_iter()
        .partition(|a| agent_channel_and_ordinal(a).0.as_deref() == Some(channel_id));
    lines.push(
        format!("In this channel ({channel_id}):")
            .bold()
            .to_string(),
    );
    if here.is_empty() {
        lines.push("  (none)".dimmed().to_string());
    } else {
        push_rows(&mut lines, &here);
    }
    if !elsewhere.is_empty() {
        lines.push(String::new());
        lines.push("Other channels:".bold().to_string());
        push_rows(&mut lines, &elsewhere);
    }
    lines
}

/// `waiting` for a live Instance whose runtime reports a wait, else the status
/// the Hub projected.
fn display_status(agent: &protocol::SerializedAgent) -> &str {
    let live = is_live_status(&agent.status);
    let waiting = agent
        .runtime_state
        .as_ref()
        .is_some_and(|state| state.waiting.is_some());
    if live && waiting {
        "waiting"
    } else {
        &agent.status
    }
}

/// The live `/api/agent-instances` response is not the persisted routing
/// candidate snapshot, so the quota shown here is display-only evidence of what
/// an Agent last reported through the provider API.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AgentUsageView {
    id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    instance_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    address: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    channel_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    channel_instance_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    in_current_channel: Option<bool>,
    name: String,
    #[serde(rename = "type")]
    agent_type: String,
    status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    rest: Option<String>,
    /// What a live Instance waits on, when its runtime reports a wait.
    #[serde(skip_serializing_if = "Option::is_none")]
    waiting: Option<protocol::AgentRuntimeWaiting>,
    #[serde(skip_serializing_if = "Option::is_none")]
    model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    quota: Option<ProviderQuotaView>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ProviderQuotaView {
    quota_source: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    quota_observed_at: Option<String>,
    stale: bool,
    windows: Vec<ProviderQuotaWindowView>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ProviderQuotaWindowView {
    #[serde(skip_serializing_if = "Option::is_none")]
    label: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    window: Option<String>,
    used_percent: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    reset_at: Option<String>,
    expired: bool,
}

const QUOTA_MAX_AGE_SECONDS: i64 = 15 * 60;
const QUOTA_EXHAUSTED_MAX_AGE_SECONDS: i64 = 31 * 24 * 60 * 60;

#[cfg(test)]
fn agent_usage_views(
    agents: &[protocol::SerializedAgent],
    now: time::OffsetDateTime,
) -> Vec<AgentUsageView> {
    agent_usage_views_in_channel(agents, now, None)
}

fn agent_usage_views_in_channel(
    agents: &[protocol::SerializedAgent],
    now: time::OffsetDateTime,
    current_channel: Option<&str>,
) -> Vec<AgentUsageView> {
    sort_agents_for_display(agents, current_channel)
        .into_iter()
        .map(|agent| {
            let (channel_id, channel_instance_id) = agent_channel_and_ordinal(agent);
            let address = agent_address_with_ordinal(&agent.name, channel_instance_id.as_deref());
            let in_current_channel = current_channel.map(|ch| channel_id.as_deref() == Some(ch));
            AgentUsageView {
                id: agent.id.clone(),
                instance_id: agent.instance_id.clone(),
                address,
                channel_id,
                channel_instance_id,
                in_current_channel,
                name: agent.name.clone(),
                agent_type: agent.agent_type.clone(),
                status: agent.status.clone(),
                rest: agent_rest_state(agent),
                waiting: (display_status(agent) == "waiting")
                    .then(|| agent.runtime_state.as_ref()?.waiting.clone())
                    .flatten(),
                model: agent.model.clone(),
                quota: provider_quota_view(agent.usage.as_ref(), now),
            }
        })
        .collect()
}

/// Only an explicit provider API read is a quota authority. Session estimates
/// and malformed windows are dropped rather than presented as account quota.
/// Freshness mirrors the routing contract: a positive balance ages out after 15
/// minutes, while an exhausted window stays a negative signal until its reset
/// (bounded to 31 days). A window whose reset already passed is ignored.
fn provider_quota_view(
    usage: Option<&protocol::LlmUsage>,
    now: time::OffsetDateTime,
) -> Option<ProviderQuotaView> {
    let usage = usage?;
    if usage.quota_source.as_deref() != Some("provider_api") {
        return None;
    }
    let now_seconds = now.unix_timestamp();
    let observed = usage
        .quota_observed_at
        .as_deref()
        .and_then(parse_rfc3339_seconds)
        .filter(|&ts| ts <= now_seconds);
    let mut any_fresh = false;
    let windows: Vec<ProviderQuotaWindowView> = usage
        .quota_usages
        .as_deref()
        .unwrap_or_default()
        .iter()
        .filter_map(|window| {
            let used_percent = window
                .percent
                .filter(|v| v.is_finite() && (0.0..=100.0).contains(v))?;
            let reset = parse_reset_seconds(window.reset_at.as_deref());
            let expired = reset.is_some_and(|reset| reset <= now_seconds);
            if !expired && let Some(observed) = observed {
                let has_reset = reset.is_some_and(|reset| reset > observed);
                let max_age = if used_percent >= 100.0 && has_reset {
                    QUOTA_EXHAUSTED_MAX_AGE_SECONDS
                } else {
                    QUOTA_MAX_AGE_SECONDS
                };
                let expires = reset
                    .filter(|_| has_reset)
                    .map_or(observed + max_age, |reset| (observed + max_age).min(reset));
                if expires > now_seconds {
                    any_fresh = true;
                }
            }
            Some(ProviderQuotaWindowView {
                label: window.label.clone(),
                window: window.window.clone(),
                used_percent,
                reset_at: window.reset_at.clone(),
                expired,
            })
        })
        .collect();
    (!windows.is_empty()).then(|| ProviderQuotaView {
        quota_source: "provider_api",
        quota_observed_at: usage.quota_observed_at.clone(),
        stale: !any_fresh,
        windows,
    })
}

fn parse_rfc3339_seconds(value: &str) -> Option<i64> {
    time::OffsetDateTime::parse(value, &time::format_description::well_known::Rfc3339)
        .ok()
        .map(time::OffsetDateTime::unix_timestamp)
}

fn parse_reset_seconds(value: Option<&str>) -> Option<i64> {
    let value = value?.trim();
    if value.is_empty() {
        return None;
    }
    let norm = |n: i64| if n > 1_000_000_000_000 { n / 1000 } else { n };
    value
        .parse::<i64>()
        .ok()
        .map(norm)
        .or_else(|| {
            value
                .parse::<f64>()
                .ok()
                .filter(|n| n.is_finite())
                .map(|n| norm(n as i64))
        })
        .or_else(|| parse_rfc3339_seconds(value))
}

fn quota_summary(usage: Option<&protocol::LlmUsage>, now: time::OffsetDateTime) -> String {
    let Some(view) = provider_quota_view(usage, now) else {
        return "-".to_string();
    };
    let windows = view
        .windows
        .iter()
        .map(|w| {
            let label = w
                .label
                .as_deref()
                .or(w.window.as_deref())
                .unwrap_or("quota");
            let expiry = if w.expired { " (reset passed)" } else { "" };
            let pct = if w.used_percent.fract().abs() < f64::EPSILON {
                format!("{}", w.used_percent as i64)
            } else {
                format!("{:.1}", w.used_percent)
            };
            format!("{label} used {pct}%{expiry}")
        })
        .collect::<Vec<_>>()
        .join(", ");
    if view.stale {
        format!("{windows} (stale)")
    } else {
        windows
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    fn agent_fixture(extra: Value) -> protocol::SerializedAgent {
        let mut base = json!({
            "id": "agent:owner:codex", "instanceId": "instance:1", "userId": "owner",
            "name": "codex", "type": "agent", "email": "secret@example.com",
            "metadata": {"runId": "run:1"}, "connectedAt": "2026-09-21T18:00:00Z",
            "lastSeenAt": "2026-09-21T18:01:00Z", "status": "idle"
        });
        base.as_object_mut()
            .unwrap()
            .extend(extra.as_object().unwrap().clone());
        serde_json::from_value(base).unwrap()
    }

    fn usage_fixture(
        src: &str,
        observed: Option<&str>,
        windows: Value,
    ) -> Option<protocol::LlmUsage> {
        agent_fixture(json!({"usage": {"quotaSource": src, "quotaObservedAt": observed, "quotaUsages": windows}})).usage
    }

    fn views_json(agents: &[protocol::SerializedAgent], ch: Option<&str>) -> Value {
        serde_json::to_value(agent_usage_views_in_channel(agents, now(), ch)).unwrap()
    }

    fn now() -> time::OffsetDateTime {
        time::OffsetDateTime::parse(
            "2026-09-21T18:30:00Z",
            &time::format_description::well_known::Rfc3339,
        )
        .unwrap()
    }

    #[test]
    fn agent_usage_views_project_status_wait_and_redacted_identity() {
        assert_eq!(
            serde_json::to_value(agent_usage_views(&[], now())).unwrap(),
            json!([])
        );

        let offline =
            agent_fixture(json!({"status": "offline", "offlineReason": "machine_offline"}));
        assert_eq!(views_json(&[offline], None)[0]["status"], "offline");

        let quoted = agent_fixture(json!({
            "model": "gpt-6-astra",
            "usage": {
                "quotaSource": "provider_api", "quotaObservedAt": "2026-09-21T18:29:00Z",
                "quotaUsages": [{"label": "1w", "window": "Codex", "percent": 100.0, "resetAt": "1790423712"}]
            }
        }));
        let e = &views_json(&[quoted], None)[0];
        assert!(
            e["id"] == "agent:owner:codex" && e["type"] == "agent" && e["model"] == "gpt-6-astra"
        );
        for hidden in ["email", "metadata", "userId"] {
            assert!(e.get(hidden).is_none(), "{hidden} must be redacted");
        }
        let q = &e["quota"];
        assert!(q["quotaSource"] == "provider_api" && q["stale"] == false);
        assert!(q["windows"][0]["usedPercent"] == 100.0 && q["windows"][0]["expired"] == false);

        let wait = json!({"status": "running", "waiting": {"kind": "tool", "label": "CI", "sinceMillis": 1_790_000_000_000u64}});
        let busy = agent_fixture(json!({"status": "busy", "runtimeState": wait.clone()}));
        assert_eq!(display_status(&busy), "waiting");
        let b = &views_json(&[busy], None)[0];
        assert!(b["status"] == "busy" && b["waiting"]["label"] == "CI");
        assert_eq!(b["waiting"]["sinceMillis"], 1_790_000_000_000u64);

        let offline_wait = agent_fixture(json!({"status": "offline", "runtimeState": wait}));
        assert_eq!(display_status(&offline_wait), "offline");
        assert!(
            views_json(&[offline_wait], None)[0]
                .get("waiting")
                .is_none()
        );
        assert_eq!(display_status(&agent_fixture(json!({}))), "idle");
    }

    #[test]
    fn provider_quota_freshness_expiry_and_filtering_contracts() {
        assert!(
            views_json(&[agent_fixture(json!({}))], None)[0]
                .get("quota")
                .is_none()
        );
        assert_eq!(quota_summary(None, now()), "-");

        for usage in [
            usage_fixture("session", None, json!([{"percent": 40.0}])),
            usage_fixture(
                "provider_api",
                Some("2026-09-21T18:29:00Z"),
                json!([{"label": "1w", "percent": 140.0}]),
            ),
        ] {
            assert!(provider_quota_view(usage.as_ref(), now()).is_none());
        }

        for (observed, raw_windows, count, stale, expected) in [
            (
                "2026-09-21T15:49:41Z",
                r#"[{"label":"1w","percent":12.0,"resetAt":"1790579768"}]"#,
                1,
                true,
                "1w used 12% (stale)",
            ),
            (
                "2026-09-21T15:49:41Z",
                r#"[{"label":"1w","percent":100.0,"resetAt":"1790423712"}]"#,
                1,
                false,
                "1w used 100%",
            ),
            (
                "2026-09-21T15:49:41Z",
                r#"[{"label":"1w","percent":12.0,"resetAt":"1790579768"},{"label":"5h","percent":140.0,"resetAt":"1790579768"}]"#,
                1,
                true,
                "1w used 12% (stale)",
            ),
            (
                "2026-09-21T18:29:00Z",
                r#"[{"label":"5h","percent":40.0,"resetAt":"1790000000"},{"label":"1w","percent":12.0,"resetAt":"1790579768"}]"#,
                2,
                false,
                "5h used 40% (reset passed), 1w used 12%",
            ),
        ] {
            let usage = usage_fixture(
                "provider_api",
                Some(observed),
                serde_json::from_str(raw_windows).unwrap(),
            );
            let view = provider_quota_view(usage.as_ref(), now()).unwrap();
            assert_eq!((view.windows.len(), view.stale), (count, stale));
            if count == 2 {
                assert!(view.windows[0].expired && !view.windows[1].expired);
            }
            assert_eq!(quota_summary(usage.as_ref(), now()), expected);
        }
    }

    #[test]
    fn list_shows_channel_addresses_and_merges_only_addressable_current_channel_peers() {
        let mut agents = vec![
            agent_fixture(
                json!({"id": "ch-other:1", "instanceId": "ch-other:1", "name": "codex", "status": "idle", "metadata": {"channelId": "ch-other"}}),
            ),
            agent_fixture(
                json!({"id": "ch-here:1", "instanceId": "ch-here:1", "name": "codex", "status": "busy", "metadata": {"channelId": "ch-here"}}),
            ),
        ];
        let channel: protocol::SerializedChannel = serde_json::from_str(
            r#"{"id":"ch-here","mode":"open","createdBy":"user-1","createdAt":"2026-09-21T18:00:00Z","memberPresence":{"ch-here:1":{"kind":"agent","label":"codex","instances":[{"id":"ch-here:1","channelInstanceId":"1","label":"codex:1","status":"busy","connectedAt":"2026-09-21T18:00:00Z","lastSeenAt":"2026-09-21T18:01:00Z"}]},"ch-here:2":{"kind":"agent","label":"cursor","instances":[{"id":"ch-here:2","channelInstanceId":"2","label":"cursor:2","status":"offline","rest":"sleeping","connectedAt":"2026-09-21T18:00:00Z","lastSeenAt":"2026-09-21T18:01:00Z"}]},"ch-here:3":{"kind":"agent","label":"claude","instances":[{"id":"ch-here:3","channelInstanceId":"3","label":"claude:3","status":"offline","rest":"wake_failed","connectedAt":"2026-09-21T18:00:00Z","lastSeenAt":"2026-09-21T18:01:00Z"}]},"ch-here:4":{"kind":"agent","label":"gemini","instances":[{"id":"ch-here:4","channelInstanceId":"4","label":"gemini:4","status":"offline","connectedAt":"2026-09-21T18:00:00Z","lastSeenAt":"2026-09-21T18:01:00Z"}]}}}"#,
        )
        .unwrap();

        merge_addressable_channel_peers(&mut agents, &channel);

        let views = views_json(&agents, Some("ch-here"));
        let entries = views.as_array().unwrap();
        assert_eq!(entries.len(), 3);
        let check = |e: &Value, addr, ch, here: bool| {
            assert_eq!(e["address"], addr);
            assert_eq!(e["channelId"], ch);
            assert_eq!(e["inCurrentChannel"], here);
        };
        check(&entries[0], "@codex:1", "ch-here", true);
        check(&entries[1], "@cursor:2", "ch-here", true);
        assert_eq!(entries[1]["status"], "sleeping");
        assert_eq!(entries[1]["rest"], "sleeping");
        check(&entries[2], "@codex:1", "ch-other", false);

        let rendered = format_agent_list_lines(&agents, now(), Some("ch-here")).join("\n");
        for expected in [
            "In this channel (ch-here):",
            "@codex:1",
            "@cursor:2",
            "sleeping",
            "Other channels:",
        ] {
            assert!(
                rendered.contains(expected),
                "{expected} missing from {rendered}"
            );
        }
        assert!(!rendered.contains("@claude:3") && !rendered.contains("@gemini:4"));
    }
}
