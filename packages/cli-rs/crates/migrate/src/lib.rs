use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use xmatrix_cli_core::error::{CliError, Result};

pub mod notion;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlackMigrationPayload {
    pub workspace_name: String,
    pub space_name: String,
    pub history_mode: String,
    pub channels: Vec<SlackMigrationChannel>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlackMigrationChannel {
    pub slack_id: Option<String>,
    pub name: String,
    pub is_private: bool,
    pub is_archived: bool,
    pub topic: Option<String>,
    pub messages: Vec<SlackMigrationMessage>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlackMigrationMessage {
    pub slack_ts: String,
    pub user_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub user_email: Option<String>,
    pub user_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub avatar_url: Option<String>,
    pub text: String,
}

#[derive(Debug)]
pub struct SlackExportStats {
    pub channel_count: usize,
    pub message_count: usize,
}

#[derive(Debug, Clone)]
struct SlackUserIdentity {
    name: String,
    email: Option<String>,
    avatar_url: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SlackUser {
    id: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    real_name: Option<String>,
    #[serde(default)]
    profile: Option<SlackUserProfile>,
}

#[derive(Debug, Deserialize)]
struct SlackUserProfile {
    #[serde(default)]
    display_name: Option<String>,
    #[serde(default)]
    real_name: Option<String>,
    #[serde(default)]
    email: Option<String>,
    #[serde(default)]
    image_192: Option<String>,
    #[serde(default)]
    image_72: Option<String>,
    #[serde(default)]
    image_48: Option<String>,
    #[serde(default)]
    image_32: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct SlackConversation {
    id: String,
    name: String,
    #[serde(default)]
    is_archived: bool,
    #[serde(default)]
    is_private: bool,
    #[serde(default)]
    topic: Option<SlackTopic>,
}

#[derive(Debug, Clone, Deserialize)]
struct SlackTopic {
    #[serde(default)]
    value: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct SlackMessage {
    ts: String,
    #[serde(default)]
    user: Option<String>,
    #[serde(default)]
    username: Option<String>,
    #[serde(default)]
    bot_profile: Option<SlackBotProfile>,
    #[serde(default)]
    text: Option<String>,
    #[serde(default)]
    files: Vec<SlackFile>,
}

#[derive(Debug, Clone, Deserialize)]
struct SlackBotProfile {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    icons: Option<SlackBotIcons>,
}

#[derive(Debug, Clone, Deserialize)]
struct SlackBotIcons {
    #[serde(default)]
    image_72: Option<String>,
    #[serde(default)]
    image_48: Option<String>,
    #[serde(default)]
    image_36: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct SlackFile {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    url_private: Option<String>,
    #[serde(default)]
    permalink: Option<String>,
}

struct ExportJson {
    path: String,
    contents: String,
}

fn migration_space_name(workspace_name: &str, override_name: Option<String>) -> String {
    override_name
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| format!("{workspace_name} Slack"))
}

fn build_channel(
    conversation: Option<&SlackConversation>,
    fallback_name: String,
    messages: Vec<SlackMigrationMessage>,
) -> SlackMigrationChannel {
    let topic = conversation
        .and_then(|c| c.topic.as_ref()?.value.as_deref())
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty());
    SlackMigrationChannel {
        slack_id: conversation.map(|c| c.id.clone()),
        name: conversation.map_or(fallback_name, |c| c.name.clone()),
        is_private: conversation.is_some_and(|c| c.is_private),
        is_archived: conversation.is_some_and(|c| c.is_archived),
        topic,
        messages,
    }
}

fn normalize_sorted_messages(
    mut messages: Vec<SlackMessage>,
    users: &HashMap<String, SlackUserIdentity>,
    max_messages_per_channel: usize,
) -> Vec<SlackMigrationMessage> {
    messages.sort_by(|l, r| {
        l.ts.parse::<f64>()
            .unwrap_or(0.0)
            .partial_cmp(&r.ts.parse::<f64>().unwrap_or(0.0))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    if max_messages_per_channel > 0 && messages.len() > max_messages_per_channel {
        messages = messages.split_off(messages.len() - max_messages_per_channel);
    }
    messages
        .into_iter()
        .filter_map(|m| normalize_message(m, users))
        .collect()
}

pub fn load_slack_export(
    export_path: &Path,
    include_archived: bool,
    max_messages_per_channel: usize,
    history_mode: String,
    space_name_override: Option<String>,
) -> Result<SlackMigrationPayload> {
    let json_files = read_export_json_files(export_path)?;
    if json_files.is_empty() {
        return Err(CliError::Launch(
            "Slack export does not contain JSON files".into(),
        ));
    }
    let workspace_name = export_path
        .file_stem()
        .and_then(|n| n.to_str())
        .map(clean_workspace_name)
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| "Slack import".into());
    let space_name = migration_space_name(&workspace_name, space_name_override);

    let mut users = HashMap::new();
    let mut conversations = HashMap::new();
    let mut messages_by_channel: HashMap<String, Vec<SlackMessage>> = HashMap::new();
    for file in &json_files {
        let base = file.path.rsplit('/').next().unwrap_or(&file.path);
        if base == "users.json" {
            for user in serde_json::from_str::<Vec<SlackUser>>(&file.contents)? {
                let id = slack_user_identity(&user);
                users.insert(user.id, id);
            }
        } else if matches!(base, "channels.json" | "groups.json") {
            for conv in serde_json::from_str::<Vec<SlackConversation>>(&file.contents)? {
                conversations.insert(conv.name.clone(), conv);
            }
        } else if let Some(ch) = slack_message_file_channel(&file.path) {
            messages_by_channel
                .entry(ch.to_string())
                .or_default()
                .extend(serde_json::from_str::<Vec<SlackMessage>>(&file.contents)?);
        }
    }

    let mut channels: Vec<SlackMigrationChannel> = messages_by_channel
        .into_iter()
        .filter_map(|(channel_name, messages)| {
            let conv = conversations.get(&channel_name);
            if conv.is_some_and(|c| c.is_archived) && !include_archived {
                return None;
            }
            let migrated = normalize_sorted_messages(messages, &users, max_messages_per_channel);
            (!migrated.is_empty()).then(|| build_channel(conv, channel_name, migrated))
        })
        .collect();
    channels.sort_by(|l, r| l.name.cmp(&r.name));
    if channels.is_empty() {
        return Err(CliError::Launch(
            "No Slack channel messages found to migrate".into(),
        ));
    }
    Ok(SlackMigrationPayload {
        workspace_name,
        space_name,
        history_mode,
        channels,
    })
}

pub fn stats(payload: &SlackMigrationPayload) -> SlackExportStats {
    SlackExportStats {
        channel_count: payload.channels.len(),
        message_count: payload.channels.iter().map(|c| c.messages.len()).sum(),
    }
}

pub async fn load_slack_workspace(
    slack_token: &str,
    include_archived: bool,
    max_messages_per_channel: usize,
    history_mode: String,
    space_name_override: Option<String>,
) -> Result<SlackMigrationPayload> {
    let client = reqwest::Client::new();
    let auth = slack_api_get::<SlackAuthTest>(&client, slack_token, "auth.test", &[]).await?;
    let workspace_name = first_non_empty(&[auth.team.as_deref()]).unwrap_or_else(|| "Slack".into());
    let space_name = migration_space_name(&workspace_name, space_name_override);

    let members: Vec<SlackUser> =
        slack_api_paginate(&client, slack_token, "users.list", &[], "members", 0).await?;
    let users: HashMap<String, SlackUserIdentity> = members
        .into_iter()
        .map(|u| {
            let id = slack_user_identity(&u);
            (u.id, id)
        })
        .collect();
    let conversations: Vec<SlackConversation> = slack_api_paginate(
        &client,
        slack_token,
        "conversations.list",
        &[
            ("types", "public_channel,private_channel".into()),
            ("exclude_archived", (!include_archived).to_string()),
        ],
        "channels",
        0,
    )
    .await?;
    if conversations.is_empty() {
        return Err(CliError::Launch(
            "Slack API returned no accessible public or private channels".into(),
        ));
    }

    let oldest = (history_mode == "free").then(|| {
        xmatrix_cli_core::config::unix_now_secs()
            .saturating_sub(90 * 24 * 60 * 60)
            .to_string()
    });
    let mut channels = Vec::with_capacity(conversations.len());
    for conv in conversations {
        let mut params = vec![("channel", conv.id.clone())];
        if let Some(oldest) = oldest.as_deref() {
            params.push(("oldest", oldest.to_string()));
        }
        let messages: Vec<SlackMessage> = slack_api_paginate(
            &client,
            slack_token,
            "conversations.history",
            &params,
            "messages",
            max_messages_per_channel,
        )
        .await?;
        let migrated = normalize_sorted_messages(messages, &users, 0);
        channels.push(build_channel(Some(&conv), String::new(), migrated));
    }
    channels.sort_by(|l, r| l.name.cmp(&r.name));
    Ok(SlackMigrationPayload {
        workspace_name,
        space_name,
        history_mode,
        channels,
    })
}

fn read_export_json_files(export_path: &Path) -> Result<Vec<ExportJson>> {
    if export_path.is_dir() {
        let mut files = Vec::new();
        read_json_files_from_dir(export_path, export_path, &mut files)?;
        return Ok(files);
    }
    if export_path.is_file()
        && export_path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("zip"))
    {
        return read_json_files_from_zip(export_path);
    }
    Err(CliError::Launch(format!(
        "Slack export path must be a .zip file or directory: {}",
        export_path.display()
    )))
}

#[derive(Debug, Deserialize)]
struct SlackAuthTest {
    #[serde(default)]
    team: Option<String>,
}

async fn slack_api_paginate<T: DeserializeOwned>(
    client: &reqwest::Client,
    slack_token: &str,
    method: &str,
    base_params: &[(&str, String)],
    items_field: &str,
    max_items: usize,
) -> Result<Vec<T>> {
    let mut cursor: Option<String> = None;
    let mut items = Vec::new();
    loop {
        let mut params = base_params.to_vec();
        params.push(("limit", "200".into()));
        if let Some(c) = cursor.as_deref() {
            params.push(("cursor", c.to_string()));
        }
        let payload =
            slack_api_get::<serde_json::Value>(client, slack_token, method, &params).await?;
        if let Some(page) = payload.get(items_field).cloned() {
            items.extend(serde_json::from_value::<Vec<T>>(page)?);
        }
        if max_items > 0 && items.len() >= max_items {
            items.truncate(max_items);
            break;
        }
        cursor = payload
            .pointer("/response_metadata/next_cursor")
            .and_then(|v| v.as_str())
            .filter(|v| !v.is_empty())
            .map(str::to_string);
        if cursor.is_none() {
            break;
        }
    }
    Ok(items)
}

async fn slack_api_get<T: DeserializeOwned>(
    client: &reqwest::Client,
    slack_token: &str,
    method: &str,
    params: &[(&str, String)],
) -> Result<T> {
    let query = params
        .iter()
        .map(|(k, v)| format!("{k}={}", urlencoding::encode(v)))
        .collect::<Vec<_>>()
        .join("&");
    let url = if query.is_empty() {
        format!("https://slack.com/api/{method}")
    } else {
        format!("https://slack.com/api/{method}?{query}")
    };
    let response = client.get(url).bearer_auth(slack_token).send().await?;
    let status = response.status();
    let payload = response.json::<serde_json::Value>().await?;
    if !status.is_success() || payload.get("ok").and_then(|v| v.as_bool()) != Some(true) {
        let error = payload
            .get("error")
            .and_then(|v| v.as_str())
            .unwrap_or("Slack API request failed");
        return Err(CliError::Http(format!("Slack {method} failed: {error}")));
    }
    Ok(serde_json::from_value(payload)?)
}

fn read_json_files_from_dir(base: &Path, dir: &Path, files: &mut Vec<ExportJson>) -> Result<()> {
    for entry in fs::read_dir(dir)? {
        let path = entry?.path();
        if path.is_dir() {
            read_json_files_from_dir(base, &path, files)?;
        } else if path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("json"))
        {
            files.push(ExportJson {
                path: notion::normalize_posix(
                    &path.strip_prefix(base).unwrap_or(&path).to_string_lossy(),
                ),
                contents: fs::read_to_string(&path)?,
            });
        }
    }
    Ok(())
}

fn read_json_files_from_zip(export_path: &Path) -> Result<Vec<ExportJson>> {
    let zip_err = |e: zip::result::ZipError| {
        CliError::Launch(format!("Could not read Slack export zip: {e}"))
    };
    let mut archive = zip::ZipArchive::new(File::open(export_path)?).map_err(zip_err)?;
    let mut files = Vec::new();
    for index in 0..archive.len() {
        let mut file = archive.by_index(index).map_err(zip_err)?;
        if file.is_dir() || !file.name().ends_with(".json") {
            continue;
        }
        let mut contents = String::new();
        file.read_to_string(&mut contents)?;
        files.push(ExportJson {
            path: notion::normalize_posix(file.name()),
            contents,
        });
    }
    Ok(files)
}

fn first_non_empty(candidates: &[Option<&str>]) -> Option<String> {
    candidates
        .iter()
        .flatten()
        .map(|v| v.trim())
        .find(|v| !v.is_empty())
        .map(str::to_string)
}

fn slack_user_identity(user: &SlackUser) -> SlackUserIdentity {
    let p = user.profile.as_ref();
    let name = first_non_empty(&[
        p.and_then(|p| p.display_name.as_deref()),
        p.and_then(|p| p.real_name.as_deref()),
        user.real_name.as_deref(),
        user.name.as_deref(),
    ])
    .unwrap_or_else(|| user.id.clone());
    let avatar_url = p.and_then(|p| {
        first_non_empty(&[
            p.image_192.as_deref(),
            p.image_72.as_deref(),
            p.image_48.as_deref(),
            p.image_32.as_deref(),
        ])
    });
    let email = p
        .and_then(|p| p.email.as_deref())
        .map(|v| v.trim().to_lowercase())
        .filter(|v| !v.is_empty());
    SlackUserIdentity {
        name,
        email,
        avatar_url,
    }
}

fn normalize_message(
    message: SlackMessage,
    users: &HashMap<String, SlackUserIdentity>,
) -> Option<SlackMigrationMessage> {
    let mut text = message.text.unwrap_or_default().trim().to_string();
    for file in message.files {
        let label = file.title.or(file.name).unwrap_or_else(|| "file".into());
        let url = file.permalink.or(file.url_private).unwrap_or_default();
        if !text.is_empty() {
            text.push('\n');
        }
        if url.is_empty() {
            text.push_str(&format!("[Slack file] {label}"));
        } else {
            text.push_str(&format!("[Slack file] {label} {url}"));
        }
    }
    if text.is_empty() {
        return None;
    }
    let user_identity = message.user.as_ref().and_then(|id| users.get(id));
    let user_name = user_identity
        .map(|u| u.name.clone())
        .or(message.username)
        .or_else(|| message.bot_profile.as_ref().and_then(|b| b.name.clone()))
        .unwrap_or_else(|| "Slack".into());
    let avatar_url = user_identity
        .and_then(|u| u.avatar_url.clone())
        .or_else(|| {
            let icons = message.bot_profile.as_ref()?.icons.as_ref()?;
            first_non_empty(&[
                icons.image_72.as_deref(),
                icons.image_48.as_deref(),
                icons.image_36.as_deref(),
            ])
        });
    Some(SlackMigrationMessage {
        slack_ts: message.ts,
        user_id: message.user,
        user_email: user_identity.and_then(|u| u.email.clone()),
        user_name,
        avatar_url,
        text,
    })
}

fn slack_message_file_channel(path: &str) -> Option<&str> {
    let (ch, filename) = path.split_once('/')?;
    (!filename.contains('/')
        && filename.len() == "0000-00-00.json".len()
        && filename.ends_with(".json")
        && filename.as_bytes().get(4) == Some(&b'-')
        && filename.as_bytes().get(7) == Some(&b'-'))
    .then_some(ch)
}

fn clean_workspace_name(name: &str) -> String {
    name.trim()
        .trim_end_matches(".zip")
        .replace(['_', '-'], " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
