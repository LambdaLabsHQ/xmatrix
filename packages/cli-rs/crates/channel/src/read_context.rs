use super::*;
use xmatrix_cli_core::channel_read_context::{OpenedChannelThread, render_channel_read_context};

/// What one read of a Channel knows before its first transcript line.
pub struct ChannelReadContext {
    /// The rendered `## Channel context (read-only)` block.
    pub text: String,
    /// The same threads the block lists, kept structured so each transcript
    /// line can carry its own thread state instead of relying on the reader
    /// to cross-reference the block.
    pub threads: Vec<OpenedChannelThread>,
}

/// The catalog read narrowed to one Channel and its direct children. An older
/// Hub ignores the parameter and answers with the complete catalog, which
/// `render_context` filters to the same result.
pub(crate) fn channel_family_route(channel_id: &str) -> String {
    format!(
        "{}?familyOfChannelId={}",
        HubRoutes::CHANNELS,
        urlencoding::encode(channel_id)
    )
}

/// Read the authorized directory afresh: history caches must not freeze Summary or thread links.
pub async fn load_channel_read_context(
    hub_url: &str,
    token: &str,
    channel_id: &str,
) -> error::Result<ChannelReadContext> {
    #[derive(Deserialize)]
    struct Response {
        channels: Vec<protocol::SerializedChannel>,
    }
    let response: Response = http::request_json(
        &with_route(hub_url, &channel_family_route(channel_id)),
        "GET",
        Some(token),
        None,
    )
    .await?;
    render_context(&response.channels, channel_id)
}

fn render_context(
    channels: &[protocol::SerializedChannel],
    channel_id: &str,
) -> error::Result<ChannelReadContext> {
    let channel = channels
        .iter()
        .find(|channel| channel.id == channel_id)
        .ok_or_else(|| {
            CliError::Launch("Channel context is not in the authorized directory".into())
        })?;
    let mut threads = channels
        .iter()
        .filter_map(|child| {
            let metadata = child.metadata.as_ref()?;
            if metadata.get("kind")?.as_str()? != "thread"
                || metadata.get("threadRootChannelId")?.as_str()? != channel_id
            {
                return None;
            }
            let root_message_id = metadata.get("threadRootMessageId")?.as_str()?;
            if root_message_id.is_empty() {
                return None;
            }
            Some(OpenedChannelThread {
                channel_id: child.id.clone(),
                root_message_id: root_message_id.into(),
                name: child.name.clone(),
            })
        })
        .collect::<Vec<_>>();
    threads.sort_by(|a, b| {
        a.root_message_id
            .cmp(&b.root_message_id)
            .then(a.channel_id.cmp(&b.channel_id))
    });
    let text = render_channel_read_context(
        channel.summary.as_deref(),
        channel.summary_source.as_ref(),
        &threads,
    );
    Ok(ChannelReadContext { text, threads })
}

/// What a newly launched Run reads before its first turn, rendered by the Hub
/// (`GET /api/channels/:id/launch-context`) so its wording, budget and order
/// change with a Hub deploy.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchContext {
    /// Context and transcript for the first prompt; absent when there is
    /// nothing in front of the message the Run was started for.
    pub text: Option<String>,
    /// The newest sequence the text covers.
    pub through_sequence: Option<u64>,
    /// Monotonic Channel content revision at the launch snapshot read.
    pub content_revision: Option<u64>,
    /// Exact RFC-3339 millisecond timestamp when the launch snapshot was read.
    pub snapshot_at: Option<String>,
    /// Oldest sequence covered by `edited_versions` in this snapshot window.
    pub snapshot_from_sequence: Option<u64>,
    /// `messageId -> entityVersion` for messages in `[snapshot_from_sequence, through_sequence]`
    /// whose version exceeded 1 at launch snapshot time.
    pub edited_versions: Option<std::collections::BTreeMap<String, u64>>,
    /// The message the Run was started for, as that read returned it.
    pub started_for: Option<protocol::ChannelMessage>,
    /// The first message's ordinary input, prepared by the Hub.
    pub started_for_prompt: Option<String>,
    /// The latest co-writing instruction the read stepped past.
    pub co_write: Option<protocol::ChannelPageCoWrite>,
}

pub async fn load_launch_context(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    started_for: Option<&str>,
) -> error::Result<LaunchContext> {
    let mut route = format!(
        "/api/channels/{}/launch-context",
        urlencoding::encode(channel_id)
    );
    if let Some(message_id) = started_for {
        route.push_str("?startedFor=");
        route.push_str(&urlencoding::encode(message_id));
    }
    http::request_json(&with_route(hub_url, &route), "GET", Some(token), None).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    fn channel(id: &str, metadata: Value) -> protocol::SerializedChannel {
        serde_json::from_value(json!({
            "id": id, "metadata": metadata,
            "summary": "Implementation is already in the thread.",
            "mode": "open", "createdBy": "user", "createdAt": "2026-09-13"
        }))
        .unwrap()
    }

    #[test]
    fn find_routes_and_visible_thread_context() {
        let mut found = channel("a", Value::Null);
        found.name = Some("CI 状态颜色".into());
        for (q, exp) in [
            ("颜色 implementation", true),
            ("THREAD ci", true),
            ("颜色 billing", false),
            ("  ", true),
        ] {
            assert_eq!(crate::channel_holds_words(&found, q), exp, "{q}");
        }

        let base = HubRoutes::CHANNELS;
        for (space, find, suffix) in [
            (None, None, ""),
            (None, Some("   "), ""),
            (Some("space 1"), None, "?spaceId=space%201"),
            (Some("s"), Some(" CI  颜色 "), "?spaceId=s&find=CI%20%E9%A2%9C%E8%89%B2"),
        ] {
            assert_eq!(crate::channels_route(space, find), format!("{base}{suffix}"));
        }
        assert_eq!(channel_family_route("c/1 2"), format!("{base}?familyOfChannelId=c%2F1%202"));

        let channels = vec![
            channel("parent", Value::Null),
            channel("opened", json!({"kind": "thread", "threadRootChannelId": "parent", "threadRootMessageId": "root-message"})),
            channel("ordinary", json!({})),
            channel("wrong-root", json!({"kind": "thread", "threadRootChannelId": "other", "threadRootMessageId": "secret"})),
        ];
        let ctx = render_context(&channels, "parent").unwrap();
        assert_eq!((ctx.threads.len(), ctx.threads[0].channel_id.as_str()), (1, "opened"));
        for n in [
            "Implementation is already in the thread.",
            "\"channelId\":\"opened\"",
            "\"rootMessageId\":\"root-message\"",
        ] {
            assert!(ctx.text.contains(n), "{n}");
        }
        assert!(!ctx.text.contains("\"ordinary\"") && !ctx.text.contains("secret"));
        assert!(render_context(&channels, "inaccessible").is_err());
    }
}
