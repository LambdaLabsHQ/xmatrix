use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use urlencoding::encode as enc;
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::http;
use xmatrix_cli_core::protocol::{self, with_route};

#[derive(Clone, Copy)]
pub(crate) struct Hub<'a> {
    pub url: &'a str,
    pub token: &'a str,
}

#[derive(Deserialize)]
pub(crate) struct ChannelsEnvelope {
    pub channels: Vec<protocol::SerializedChannel>,
}

#[derive(Deserialize)]
pub(crate) struct ChannelEnvelope {
    pub channel: protocol::SerializedChannel,
}

impl<'a> Hub<'a> {
    pub fn new(url: &'a str, token: &'a str) -> Self {
        Self { url, token }
    }

    pub async fn request<T: DeserializeOwned>(
        self,
        method: &str,
        route: &str,
        body: Option<Value>,
    ) -> error::Result<T> {
        http::request_json(&with_route(self.url, route), method, Some(self.token), body).await
    }

    pub async fn get<T: DeserializeOwned>(self, route: &str) -> error::Result<T> {
        self.request("GET", route, None).await
    }

    pub async fn post<T: DeserializeOwned>(
        self,
        route: &str,
        body: Option<Value>,
    ) -> error::Result<T> {
        self.request("POST", route, body).await
    }

    pub async fn patch<T: DeserializeOwned>(self, route: &str, body: Value) -> error::Result<T> {
        self.request("PATCH", route, Some(body)).await
    }

    pub async fn delete<T: DeserializeOwned>(
        self,
        route: &str,
        body: Option<Value>,
    ) -> error::Result<T> {
        self.request("DELETE", route, body).await
    }

    pub async fn resolve_channel(self, selector: &str) -> error::Result<String> {
        crate::resolve_channel_reference(self.url, self.token, selector).await
    }

    pub async fn channel_route(
        self,
        channel_ref: &str,
        suffix: &str,
    ) -> error::Result<(String, String)> {
        let id = self.resolve_channel(channel_ref).await?;
        Ok((id.clone(), channel_path(&id, suffix)))
    }
}

pub(crate) fn channel_path(channel_id: &str, suffix: &str) -> String {
    format!("/api/channels/{}{suffix}", enc(channel_id))
}

pub(crate) fn space_path(space_id: &str, suffix: &str) -> String {
    format!("/api/spaces/{}{suffix}", enc(space_id))
}

pub(crate) fn with_query(base: &str, params: &[(&str, Option<&str>)]) -> String {
    let query = params
        .iter()
        .filter_map(|(k, v)| {
            v.filter(|v| !v.is_empty())
                .map(|v| format!("{k}={}", enc(v)))
        })
        .collect::<Vec<_>>()
        .join("&");
    if query.is_empty() {
        base.to_string()
    } else {
        format!("{base}?{query}")
    }
}

pub(crate) fn non_empty(value: Option<&str>) -> Option<&str> {
    value.map(str::trim).filter(|s| !s.is_empty())
}

pub(crate) fn str_map(pairs: &[(&str, Option<&str>)]) -> Map<String, Value> {
    let mut map = Map::new();
    for &(k, v) in pairs {
        put_opt_str(&mut map, k, v);
    }
    map
}

pub(crate) fn put_opt_str(map: &mut Map<String, Value>, key: &str, value: Option<&str>) {
    if let Some(value) = value {
        map.insert(key.into(), Value::String(value.to_string()));
    }
}

pub(crate) fn put_flag(map: &mut Map<String, Value>, key: &str, enabled: bool) {
    if enabled {
        map.insert(key.into(), Value::Bool(true));
    }
}

pub(crate) fn put_comment_flags(
    map: &mut Map<String, Value>,
    launch: bool,
    wait: bool,
    final_for: Option<&str>,
) {
    put_flag(map, "launch", launch);
    put_flag(map, "wait", wait);
    put_opt_str(map, "finalForExecutionId", final_for);
}

pub(crate) fn format_block_address(id: Option<&str>, sequence: Option<u64>) -> String {
    match (id, sequence.filter(|seq| *seq > 0)) {
        (Some(id), Some(seq)) => format!(" [#{seq} ({id})]"),
        (Some(id), None) => format!(" [{id}]"),
        _ => String::new(),
    }
}

pub(crate) fn print_json<T: Serialize>(value: &T) -> error::Result<()> {
    println!("{}", serde_json::to_string_pretty(value)?);
    Ok(())
}

pub(crate) fn emit_json_or<T: Serialize>(
    json: bool,
    value: &T,
    fallback: impl FnOnce(),
) -> error::Result<()> {
    if json {
        print_json(value)
    } else {
        fallback();
        Ok(())
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum SubscribeKind {
    SpaceFlows,
    SpacePages,
    WorkflowRun,
    PullRequest,
}

pub(crate) fn subscribe_request(
    source: &str,
    under: Option<&str>,
    after: Option<&str>,
) -> (SubscribeKind, &'static str, Value) {
    let trimmed = source.trim();
    if trimmed.eq_ignore_ascii_case("space:flows") || trimmed.eq_ignore_ascii_case("space:pages") {
        let is_pages = trimmed.eq_ignore_ascii_case("space:pages");
        let mut payload =
            json!({ "enabled": true, "source": if is_pages { "pages" } else { "flows" } });
        if let Some(obj) = payload.as_object_mut() {
            put_opt_str(obj, "underMessageId", non_empty(under));
            put_opt_str(obj, "afterMessageId", non_empty(after));
        }
        let kind = if is_pages {
            SubscribeKind::SpacePages
        } else {
            SubscribeKind::SpaceFlows
        };
        return (kind, "/space-flows", payload);
    }
    let mut payload = json!({ "url": trimmed });
    if let Some(obj) = payload.as_object_mut() {
        if let Some(anchor) = non_empty(under) {
            obj.insert("underMessageId".into(), json!(anchor));
        } else if let Some(anchor) = non_empty(after) {
            obj.insert("afterMessageId".into(), json!(anchor));
        }
    }
    if trimmed.starts_with("https://github.com/") && trimmed.contains("/actions/runs/") {
        (SubscribeKind::WorkflowRun, "/workflow-runs", payload)
    } else {
        (SubscribeKind::PullRequest, "/pull-requests", payload)
    }
}

pub(crate) fn unsubscribe_request(
    channel_id: &str,
    target: Option<&str>,
    relation_id: Option<&str>,
    provider: Option<&str>,
    kind: Option<&str>,
) -> error::Result<(String, Option<Value>)> {
    if let Some(id) = non_empty(relation_id) {
        return Ok((
            channel_path(channel_id, &format!("/subscriptions/{}", enc(id))),
            None,
        ));
    }
    let raw = non_empty(target).ok_or_else(|| {
        CliError::Launch("Specify a target URL/source or --id <relationId>".into())
    })?;
    let key = if raw.starts_with("https://") {
        "url"
    } else {
        "source"
    };
    let payload = str_map(&[
        (key, Some(raw)),
        ("providerId", non_empty(provider)),
        ("kind", non_empty(kind)),
    ]);
    Ok((
        channel_path(channel_id, "/subscriptions"),
        Some(Value::Object(payload)),
    ))
}

pub(crate) fn format_subscription_placement_note(answer: &Value) -> String {
    match (
        non_empty(answer["blockMessageId"].as_str()),
        non_empty(answer["underMessageId"].as_str()),
        non_empty(answer["afterMessageId"].as_str()),
    ) {
        (Some(id), Some(anchor), _) => format!(" [block {id}, under {anchor}]"),
        (Some(id), None, Some(anchor)) => format!(" [block {id}, after {anchor}]"),
        (Some(id), None, None) => format!(" [block {id}]"),
        _ => String::new(),
    }
}

#[cfg(test)]
pub(crate) mod test_util {
    use serde::de::DeserializeOwned;
    use serde_json::{Value, json};
    use xmatrix_cli_core::protocol::{ChannelMessage, SerializedChannel};

    pub fn parse<T: DeserializeOwned>(raw: &str) -> T {
        serde_json::from_str(raw).unwrap()
    }

    pub fn assert_ptrs(v: &Value, expected_json: &str) {
        let map: serde_json::Map<String, Value> = parse(expected_json);
        for (ptr, want) in map {
            assert_eq!(v.pointer(&ptr), Some(&want), "{ptr} in {v}");
        }
    }

    pub fn ch(id: &str, name: &str) -> SerializedChannel {
        let mut v: Value = parse(
            r#"{"spaceId":"space-1","mode":"open","messageCount":0,"createdBy":"user:owner","createdAt":"2026-07-10T00:00:00Z","updatedAt":"2026-07-10T00:00:00Z"}"#,
        );
        v["id"] = json!(id);
        v["name"] = json!(name);
        serde_json::from_value(v).unwrap()
    }

    pub fn bare_msg(id: &str, seq: u64, body: &str) -> ChannelMessage {
        let mut v: Value = parse(
            r#"{"channelId":"ch-a","sentAt":"2026-09-18T20:00:00.000Z","from":{"identityId":"user:y","kind":"user","label":"Yiming Hu","userId":"u1","email":"y@ex.com"}}"#,
        );
        v["messageId"] = json!(id);
        v["sequence"] = json!(seq);
        v["body"] = json!(body);
        serde_json::from_value(v).unwrap()
    }
}
