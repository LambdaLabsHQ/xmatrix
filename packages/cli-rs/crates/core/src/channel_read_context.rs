//! Read-only Channel context derived from the currently authorized catalog.
use crate::protocol::ChannelSummarySource;

wire_struct! {
    #[derive(Default)]
    pub struct OpenedChannelThread {
        pub channel_id: String,
        pub root_message_id: String,
        pub name~: Option<String>,
    }
}

pub fn thread_root_marker(threads: &[OpenedChannelThread], message_id: &str) -> Option<String> {
    let markers: Vec<_> = threads
        .iter()
        .filter(|t| t.root_message_id == message_id)
        .map(|t| {
            format!(
                "[thread={}: picked up; work continues in the thread]",
                t.channel_id
            )
        })
        .collect();
    (!markers.is_empty()).then(|| markers.join(" "))
}

pub fn render_channel_read_context(
    summary: Option<&str>,
    source: Option<&ChannelSummarySource>,
    threads: &[OpenedChannelThread],
) -> String {
    let mut output = String::from(CHANNEL_CONTEXT_HEADING);
    if let Some(summary) = summary.filter(|v| !v.trim().is_empty()) {
        let written = source.map(summary_source_label).unwrap_or_default();
        output.push_str(&format!(
            "\nSummary ({written}derived; may lag recent messages; where it contradicts the transcript or the thread list below, they win):\n"
        ));
        for line in summary.lines() {
            output.push_str(&format!("  {}\n", line.replace('<', "&lt;")));
        }
    } else {
        output.push_str("\nSummary: unavailable.\n");
    }
    push_opened_threads(&mut output, threads);
    output
}

pub fn render_channel_threads_context(threads: &[OpenedChannelThread]) -> Option<String> {
    if threads.is_empty() {
        return None;
    }
    let mut output = String::from(CHANNEL_CONTEXT_HEADING);
    push_opened_threads(&mut output, threads);
    Some(output)
}

const CHANNEL_CONTEXT_HEADING: &str = "## Channel context (read-only)\n";

fn push_opened_threads(output: &mut String, threads: &[OpenedChannelThread]) {
    if threads.is_empty() {
        return;
    }
    output.push_str("\nOpened threads (root message → thread Channel; continue thread-specific work there). Every root message listed here has been picked up, so never report it as unclaimed:\n");
    for thread in threads {
        let value = serde_json::to_string(thread).expect("thread fields serialize");
        output.push_str(&format!("  {}\n", value.replace('<', "\\u003c")));
    }
}

fn summary_source_label(source: &ChannelSummarySource) -> String {
    let through = source
        .through_sequence
        .map(|s| format!(" through #{s}"))
        .unwrap_or_default();
    format!(
        "by {}{through} at {}; ",
        source.author.agent_name.replace('<', "&lt;"),
        source.generated_at.replace('<', "&lt;")
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn thread(root: &str, channel: &str) -> OpenedChannelThread {
        OpenedChannelThread {
            channel_id: channel.into(),
            root_message_id: root.into(),
            name: None,
        }
    }

    #[test]
    fn thread_markers_precedence_and_summary_attribution() {
        let threads = [thread("root-1", "thread-a"), thread("root-1", "thread-b")];
        let marker = thread_root_marker(&threads, "root-1").unwrap();
        assert_eq!(marker.matches("picked up; work continues").count(), 2);
        assert!(marker.contains("thread=thread-a"));
        assert!(thread_root_marker(&threads[..1], "root-2").is_none());
        assert!(thread_root_marker(&[], "root-1").is_none());

        let out = render_channel_read_context(Some("four items unclaimed"), None, &threads[..1]);
        for needle in [
            "where it contradicts the transcript or the thread list below, they win",
            "never report it as unclaimed",
            "\"channelId\":\"thread-a\"",
        ] {
            assert!(out.contains(needle), "{out}");
        }

        let source: ChannelSummarySource = serde_json::from_value(serde_json::json!({
            "author": { "kind": "task", "agentName": "claude" },
            "generatedAt": "2026-10-02T08:57:23.000Z",
            "throughSequence": 65,
        }))
        .unwrap();
        let attr = render_channel_read_context(Some("summary"), Some(&source), &[]);
        assert!(attr.contains("Summary (by claude through #65 at 2026-10-02T08:57:23.000Z; derived; may lag recent messages;"));
    }
}
