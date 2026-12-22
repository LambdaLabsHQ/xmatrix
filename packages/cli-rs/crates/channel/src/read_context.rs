use super::*;
use crate::hub::{ChannelsEnvelope, Hub, channel_path, with_query};
use xmatrix_cli_core::channel_read_context::{OpenedChannelThread, render_channel_read_context};

/// What one read of a Channel knows before its first transcript line.
pub struct ChannelReadContext {
    pub text: String,
    pub threads: Vec<OpenedChannelThread>,
}

pub(crate) fn channel_family_route(channel_id: &str) -> String {
    with_query(
        HubRoutes::CHANNELS,
        &[("familyOfChannelId", Some(channel_id))],
    )
}

/// Read the authorized directory afresh: history caches must not freeze Summary or thread links.
pub async fn load_channel_read_context(
    hub_url: &str,
    token: &str,
    channel_id: &str,
) -> error::Result<ChannelReadContext> {
    let response: ChannelsEnvelope = Hub::new(hub_url, token)
        .get(&channel_family_route(channel_id))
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
    let mut threads: Vec<_> = channels
        .iter()
        .filter_map(|child| {
            let meta = child.metadata.as_ref()?;
            (meta.get("kind")?.as_str()? == "thread"
                && meta.get("threadRootChannelId")?.as_str()? == channel_id)
                .then_some(())?;
            let root = meta
                .get("threadRootMessageId")?
                .as_str()
                .filter(|s| !s.is_empty())?;
            Some(OpenedChannelThread {
                channel_id: child.id.clone(),
                root_message_id: root.into(),
                name: child.name.clone(),
            })
        })
        .collect();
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

/// What a newly launched Run reads before its first turn (`GET /api/channels/:id/launch-context`).
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchContext {
    pub text: Option<String>,
    pub through_sequence: Option<u64>,
    pub content_revision: Option<u64>,
    pub snapshot_at: Option<String>,
    pub snapshot_from_sequence: Option<u64>,
    pub edited_versions: Option<std::collections::BTreeMap<String, u64>>,
    pub started_for: Option<protocol::ChannelMessage>,
    pub started_for_prompt: Option<String>,
    pub co_write: Option<protocol::ChannelPageCoWrite>,
}

pub async fn load_launch_context(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    started_for: Option<&str>,
) -> error::Result<LaunchContext> {
    let route = with_query(
        &channel_path(channel_id, "/launch-context"),
        &[("startedFor", started_for)],
    );
    Hub::new(hub_url, token).get(&route).await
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
            (
                Some("s"),
                Some(" CI  颜色 "),
                "?spaceId=s&find=CI%20%E9%A2%9C%E8%89%B2",
            ),
        ] {
            assert_eq!(
                crate::channels_route(space, find),
                format!("{base}{suffix}")
            );
        }
        assert_eq!(
            channel_family_route("c/1 2"),
            format!("{base}?familyOfChannelId=c%2F1%202")
        );

        let channels = vec![
            channel("parent", Value::Null),
            channel(
                "opened",
                json!({"kind": "thread", "threadRootChannelId": "parent", "threadRootMessageId": "root-message"}),
            ),
            channel("ordinary", json!({})),
            channel(
                "wrong-root",
                json!({"kind": "thread", "threadRootChannelId": "other", "threadRootMessageId": "secret"}),
            ),
        ];
        let ctx = render_context(&channels, "parent").unwrap();
        assert_eq!(
            (ctx.threads.len(), ctx.threads[0].channel_id.as_str()),
            (1, "opened")
        );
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
