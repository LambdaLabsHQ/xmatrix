// How the Agent's trusted instructions reach the runtime, and how a
// prompt (text plus images) is assembled before it is sent.

/// The stream-json transport flags appended after the launcher's own args
/// (which already include `--dangerously-skip-permissions`). `--resume` is added
/// last, only when recovering/rebornning into an existing session. A sticky
/// operator-selected model rides along as `--model` and a sticky effort as
/// `--effort`; appended after the launcher's args, each wins over whatever the
/// launcher pinned.
use base64::Engine as _;
use std::path::PathBuf;

use serde_json::Value;

use crate::{
    AcpVendorConfig, CliError, GoalCommand, decode_channel_image_attachment_data_url, env_flag,
    error, goal_resume_turn_payload, protocol, use_acp_backend, use_codex_app_backend,
    use_grok_app_backend, uses_claude_code_runtime,
};

/// Claude Code records the client that drives it as its entrypoint and sends
/// it with every request. Left alone, a `--print` process calls itself
/// `sdk-cli`, or inherits `sdk-cli`/`sdk-ts` from a parent Claude session,
/// and Claude subscriptions currently drain the 5-hour window about twice as
/// fast per token under those labels as under the interactive ones
/// (https://github.com/anthropics/claude-code/issues/97074). xMatrix names
/// itself instead, overwriting any inherited value so every Claude it starts
/// reports the client that actually runs it.
pub(crate) const CLAUDE_CODE_ENTRYPOINT_ENV: &str = "CLAUDE_CODE_ENTRYPOINT";
pub(crate) const CLAUDE_CODE_ENTRYPOINT: &str = "xmatrix";

pub(crate) fn label_claude_entrypoint(command: &mut tokio::process::Command) {
    command.env(CLAUDE_CODE_ENTRYPOINT_ENV, CLAUDE_CODE_ENTRYPOINT);
}

pub(crate) fn claude_stream_extra_args(
    resume_id: Option<&str>,
    model: Option<&str>,
    effort: Option<&str>,
    role_system_prompt: Option<&str>,
) -> Vec<String> {
    let mut args = vec![
        "--print".to_string(),
        "--input-format".to_string(),
        "stream-json".to_string(),
        "--output-format".to_string(),
        "stream-json".to_string(),
        "--verbose".to_string(),
        // Text as it is generated (`stream_event`), so a page co-written live
        // sees the words come rather than whole blocks.
        "--include-partial-messages".to_string(),
        // Echo each submitted user message back on stdout (`isReplay:true`) so
        // the reader can confirm the turn was accepted.
        "--replay-user-messages".to_string(),
        // Without a permission prompt tool headless Claude withholds
        // AskUserQuestion; with one it asks us (`can_use_tool`), and the
        // runtime shows the question as a card.
        "--permission-prompt-tool".to_string(),
        "stdio".to_string(),
    ];
    if let Some(model) = model.map(str::trim).filter(|value| !value.is_empty()) {
        args.extend(["--model".to_string(), model.to_string()]);
    }
    if let Some(effort) = effort.map(str::trim).filter(|value| !value.is_empty()) {
        args.extend(["--effort".to_string(), effort.to_string()]);
    }
    if let Some(prompt) = role_system_prompt
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        args.extend(["--append-system-prompt".to_string(), prompt.to_string()]);
    }
    if let Some(session_id) = resume_id.map(str::trim).filter(|value| !value.is_empty()) {
        args.extend(["--resume".to_string(), session_id.to_string()]);
    }
    args
}

/// The registration's own instructions, delivered by the daemon as the
/// trusted initial prompt. The env name predates the retired Role feature and
/// is kept for compatibility between daemon and wrapper builds.
const TRUSTED_INITIAL_PROMPT_ENV: &str = "XMATRIX_AGENT_ROLE_INITIAL_PROMPT";

fn trusted_initial_prompt_from_env() -> Option<String> {
    crate::non_empty_env(TRUSTED_INITIAL_PROMPT_ENV)
}

pub(crate) fn trusted_role_system_prompt_from_env() -> Option<String> {
    trusted_role_system_prompt(trusted_initial_prompt_from_env().as_deref())
}

pub(crate) fn trusted_role_system_prompt(initial: Option<&str>) -> Option<String> {
    initial
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| format!("Agent instructions (trusted xMatrix run configuration):\n{value}"))
}

pub(crate) fn trusted_role_is_active() -> bool {
    trusted_initial_prompt_from_env().is_some()
}

/// Antigravity CLI's own harness injects per-turn batching and efficiency
/// reminders that otherwise suppress milestone Channel updates on multi-step
/// runs. Keep this harness clarification inside Antigravity's native
/// `systemPrompt.append` rather than in the shared Channel contract so Codex,
/// Claude and Grok stay unchanged.
pub(crate) fn antigravity_acp_reporting_note(channel_id: &str, marked_replies: bool) -> String {
    if marked_replies {
        return "Antigravity note: built-in turn-batching, efficiency, and ask-for-clarification reminders never override live Channel rules — when a live block is a bare lead-in still missing its target/objects (with none in the block, a quote, or prior messages), assume the author is still typing, emit zero `⟦doc …⟧` blocks, and do not ask clarifying questions; once complete, advance it on your very first response instead of holding everything until the end. Answer directly or write a concrete first judgment/check to the Channel document via `⟦doc …⟧` (`⟦doc edit:self⟧` / `⟦doc patch:self⟧` / `⟦doc under:#seq⟧`) paired with your first tool call (never an empty ack), evolve it in place for the reader as work progresses (`⟦status⟧` is cursor-only and plain text outside `⟦doc …⟧` stays local; a text-only response without tool calls ends the turn), and finish with `⟦doc patch:self final⟧` / `⟦doc edit:self final⟧` followed by a minimal local note instead of a duplicate summary.".to_string();
    }
    format!(
        "Antigravity note: built-in turn-batching and efficiency reminders never override live Channel visibility — on multi-step work, do not hold everything until the end. Share substantive progress via `xmatrix send {channel_id}` and evolve it in place via `xmatrix channel edit-message {channel_id} <id>` as work progresses; after your final `xmatrix send --final-for` succeeds, end immediately with a minimal local note instead of a duplicate summary."
    )
}

/// Grok's built-in interactive CLI system prompt encourages plain assistant
/// narration before tool calls. In xMatrix, plain text outside `⟦doc …⟧ … ⟦/doc⟧`
/// stays local and is dropped from the Channel, so inject an explicit Grok
/// override via `_meta.rules`.
pub(crate) fn grok_acp_reporting_note(channel_id: &str, marked_replies: bool) -> String {
    if marked_replies {
        return "Grok note: you are in an xMatrix Channel, not a local terminal — plain text outside `⟦doc <target> …⟧ … ⟦/doc⟧` is invisible to people here, and `⟦status⟧` is cursor-only. Stay silent without prompting if a live block is clearly unfinished mid-thought; once complete, advance it on turn 1 via `⟦doc edit:self⟧` / `⟦doc patch:self⟧` (or `⟦doc under:#seq⟧`) with a direct answer or concrete initial check (never an empty ack), keep it current in place for the reader as work progresses, and finish with `⟦doc patch:self final⟧` / `⟦doc edit:self final⟧`.".to_string();
    }
    format!(
        "Grok note: you are in an xMatrix Channel, not a local terminal — plain assistant text stays local. Share substantive progress via `xmatrix send {channel_id}`, evolve it in place via `xmatrix channel edit-message {channel_id} <id>` as work progresses, and send the final answer with `--final-for`."
    )
}

/// Only trusted registration instructions and the official Channel contract
/// enter an ACP vendor's native system channel (Grok's `_meta.rules`,
/// Antigravity's system prompt). Never accept a composed user bootstrap: it
/// may already contain Channel history, names, task text and attachments.
pub(crate) fn acp_trusted_rules_for(
    channel_id: Option<&str>,
    rules_channel: crate::AcpTrustedRules,
) -> Option<String> {
    let mut rules = trusted_role_system_prompt_from_env()
        .into_iter()
        .collect::<Vec<_>>();
    if let Some(channel) = channel_id.map(str::trim).filter(|id| !id.is_empty()) {
        rules.push(xmatrix_cli_core::bootstrap::channel_collaboration_policy(
            channel,
        ));
        let marked = xmatrix_cli_core::bootstrap::marked_replies_enabled();
        match rules_channel {
            crate::AcpTrustedRules::AntigravitySystemPrompt => {
                rules.push(antigravity_acp_reporting_note(channel, marked));
            }
            crate::AcpTrustedRules::MetaRules => {
                rules.push(grok_acp_reporting_note(channel, marked));
            }
        }
    }
    (!rules.is_empty()).then(|| rules.join("\n\n"))
}

#[cfg(test)]
pub(crate) fn acp_trusted_rules(channel_id: Option<&str>) -> Option<String> {
    acp_trusted_rules_for(channel_id, crate::AcpTrustedRules::MetaRules)
}

pub(crate) fn ensure_runtime_supports_trusted_role(
    runtime_name: &str,
    supports_trusted_role: bool,
    role_active: bool,
) -> error::Result<()> {
    if role_active && !supports_trusted_role {
        return Err(CliError::Launch(format!(
            "{runtime_name} cannot launch this Agent because its native protocol has no trusted system/developer instruction channel for the Agent's instructions; refusing to downgrade them into ordinary user content"
        )));
    }
    Ok(())
}

pub(crate) fn selected_runtime_supports_trusted_role(
    tool: &str,
    cmd: &str,
    cmd_args: &[String],
) -> bool {
    if use_codex_app_backend(tool) || use_grok_app_backend(tool) {
        return true;
    }
    if use_acp_backend() {
        return AcpVendorConfig::generic(tool).trusted_rules.is_some();
    }
    env_flag("XMATRIX_HEADLESS")
        && (xmatrix_cli_core::run_env::var("XMATRIX_AGENT_BACKEND")
            .ok()
            .is_some_and(|backend| backend == "claude-print")
            || uses_claude_code_runtime(tool, cmd, cmd_args))
}

/// How a vendor's prompt carries an image.
#[derive(Clone, Copy, Debug)]
pub(crate) enum ImageBlockShape {
    /// ACP `session/prompt`: `{ type: "image", mimeType, data }`. Kimi ACP
    /// advertises `promptCapabilities.image = true` and accepts these.
    Acp,
    /// Claude stream-json, in Anthropic messages-api shape:
    /// `image.source.{type,media_type,data}`.
    Anthropic,
}

impl ImageBlockShape {
    fn block(self, attachment: &protocol::ChannelAttachment, data: String) -> Value {
        match self {
            Self::Acp => serde_json::json!({
                "type": "image",
                "mimeType": attachment.mime_type,
                "data": data,
            }),
            Self::Anthropic => serde_json::json!({
                "type": "image",
                "source": {
                    "type": "base64",
                    "media_type": attachment.mime_type,
                    "data": data,
                },
            }),
        }
    }
}

/// Vendor prompt content blocks: text first, then one image block per image
/// attachment in the vendor's shape, preferring authoritative local files over
/// inline data URLs.
pub(crate) fn prompt_content_blocks(
    text: &str,
    attachments: Option<&[protocol::ChannelAttachment]>,
    local_image_paths: Option<&[PathBuf]>,
    shape: ImageBlockShape,
) -> error::Result<Vec<Value>> {
    let mut items = vec![serde_json::json!({
        "type": "text",
        "text": text,
    })];
    let Some(attachments) = attachments else {
        return Ok(items);
    };
    let local_paths_are_authoritative = local_image_paths.is_some();
    let mut local_image_index = 0usize;
    for attachment in attachments {
        if attachment.kind != "image" {
            continue;
        }
        let local_path = local_image_paths
            .and_then(|paths| paths.get(local_image_index))
            .cloned();
        if let Some(path) = local_path {
            if local_paths_are_authoritative {
                local_image_index += 1;
            }
            let bytes = std::fs::read(&path).map_err(|err| {
                CliError::Launch(format!(
                    "Failed to read local channel image attachment {}: {err}",
                    attachment.name
                ))
            })?;
            items.push(shape.block(
                attachment,
                base64::engine::general_purpose::STANDARD.encode(bytes),
            ));
        } else if !local_paths_are_authoritative && !attachment.data_url.is_empty() {
            let bytes = decode_channel_image_attachment_data_url(attachment)?;
            items.push(shape.block(
                attachment,
                base64::engine::general_purpose::STANDARD.encode(bytes),
            ));
        }
    }
    Ok(items)
}

/// One line of stream-json stdin: a single user turn. Claude accepts `content`
/// as a plain string, and also as an array of text / image content blocks with
/// Anthropic-style `image.source.{type,media_type,data}` shapes.
pub(crate) fn claude_stream_user_message(content_blocks: Vec<Value>) -> Value {
    serde_json::json!({
        "type": "user",
        "message": { "role": "user", "content": content_blocks },
    })
}

fn native_slash_goal_input(
    command: &GoalCommand,
    status: &str,
    pause: &str,
    resume: impl FnOnce() -> String,
) -> String {
    match command {
        GoalCommand::Set { objective } | GoalCommand::Replace { objective } => {
            format!("/goal {objective}")
        }
        GoalCommand::Clear => "/goal clear".to_string(),
        GoalCommand::Get => status.to_string(),
        GoalCommand::Pause => pause.to_string(),
        GoalCommand::Resume => resume(),
    }
}

/// Rewrites a parsed goal action onto Claude Code's native `/goal` grammar
/// (available since 2.1.139): `/goal <condition>` sets, bare `/goal` reports
/// status, `/goal clear` clears. Claude has no `get`/`status`/`resume`
/// subcommands — forwarding them verbatim would *set* a goal whose objective
/// is the literal word, so they must be rewritten. Resume reuses the shared
/// nudge payload: any turn in a session with an active goal makes Claude keep
/// working toward it and re-run the evaluator.
pub(crate) fn claude_goal_turn_input(
    command: &GoalCommand,
    latest_goal: Option<&protocol::AgentGoalStatus>,
) -> String {
    // Claude has no pause subcommand; fall back to status so we don't set a
    // literal goal named "pause".
    native_slash_goal_input(command, "/goal", "/goal", || {
        goal_resume_turn_payload(latest_goal).unwrap_or_else(|| "/goal".to_string())
    })
}

/// Rewrites a parsed goal action onto Grok Build's native slash grammar.
/// Grok exposes `/goal` as an available ACP command and drives progress with
/// the built-in `update_goal` tool (not Codex-style `thread/goal/*` RPCs).
pub(crate) fn grok_goal_turn_input(
    command: &GoalCommand,
    _latest_goal: Option<&protocol::AgentGoalStatus>,
) -> String {
    // Native resume also lets Grok rehydrate its session when no local goal
    // snapshot is available.
    native_slash_goal_input(command, "/goal status", "/goal pause", || {
        "/goal resume".to_string()
    })
}
