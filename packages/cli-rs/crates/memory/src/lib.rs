#![deny(warnings)]

mod block;
mod page;
mod page_program;
mod page_upload;
pub use block::cmd_block;
pub use page::cmd_page;

use colored::Colorize;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value};
use xmatrix_cli_args::AnnotationCommand;
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::http;
use xmatrix_cli_core::protocol::{
    AnnotationEnvelope, AnnotationTarget, CreateAnnotationRequest, ListAnnotationsResponse,
    channel_annotation_route, channel_annotations_route, with_route,
};

#[derive(Clone, Copy)]
pub(crate) struct HubApi<'a> {
    pub(crate) hub_url: &'a str,
    pub(crate) token: &'a str,
}

impl<'a> HubApi<'a> {
    pub(crate) fn new(hub_url: &'a str, token: &'a str) -> Self {
        Self { hub_url, token }
    }

    pub(crate) async fn request<T: DeserializeOwned>(
        self,
        method: &str,
        route: &str,
        body: Option<Value>,
    ) -> error::Result<T> {
        http::request_json(
            &with_route(self.hub_url, route),
            method,
            Some(self.token),
            body,
        )
        .await
    }

    pub(crate) async fn get<T: DeserializeOwned>(self, route: &str) -> error::Result<T> {
        self.request("GET", route, None).await
    }

    pub(crate) async fn field<T: DeserializeOwned>(
        self,
        method: &str,
        route: &str,
        body: Option<Value>,
        key: &str,
    ) -> error::Result<T> {
        let mut raw: Value = self.request(method, route, body).await?;
        let inner = raw
            .get_mut(key)
            .map(Value::take)
            .ok_or_else(|| CliError::Launch(format!("missing `{key}` in Hub response")))?;
        serde_json::from_value(inner).map_err(Into::into)
    }

    pub(crate) async fn get_field<T: DeserializeOwned>(
        self,
        route: &str,
        key: &str,
    ) -> error::Result<T> {
        self.field("GET", route, None, key).await
    }

    pub(crate) async fn post<T: DeserializeOwned>(
        self,
        route: &str,
        body: Value,
    ) -> error::Result<T> {
        self.request("POST", route, Some(body)).await
    }

    pub(crate) async fn put<T: DeserializeOwned>(
        self,
        route: &str,
        body: Value,
    ) -> error::Result<T> {
        self.request("PUT", route, Some(body)).await
    }

    pub(crate) async fn patch<T: DeserializeOwned>(
        self,
        route: &str,
        body: Value,
    ) -> error::Result<T> {
        self.request("PATCH", route, Some(body)).await
    }

    pub(crate) async fn delete<T: DeserializeOwned>(self, route: &str) -> error::Result<T> {
        self.request("DELETE", route, None).await
    }
}

pub(crate) fn enc(value: &str) -> String {
    urlencoding::encode(value).into_owned()
}

pub(crate) fn append_query(path: String, params: &[(&str, Option<&str>)]) -> String {
    let qs: Vec<String> = params
        .iter()
        .filter_map(|(k, v)| Some(format!("{k}={}", enc((*v)?))))
        .collect();
    if qs.is_empty() {
        path
    } else {
        format!("{path}?{}", qs.join("&"))
    }
}

pub(crate) fn insert_opt_str(map: &mut Map<String, Value>, key: &str, value: Option<String>) {
    if let Some(value) = value {
        map.insert(key.into(), Value::String(value));
    }
}

pub async fn cmd_annotation(
    hub_url: &str,
    token: &str,
    command: AnnotationCommand,
) -> error::Result<()> {
    let api = HubApi::new(hub_url, token);
    match command {
        AnnotationCommand::Create {
            channel_id,
            namespace,
            target_kind,
            message_id,
            start_sequence,
            end_sequence,
            payload,
            payload_file,
            payload_stdin,
        } => {
            let payload_str = if payload_stdin {
                use std::io::Read;
                let mut s = String::new();
                std::io::stdin()
                    .read_to_string(&mut s)
                    .map_err(|e| CliError::Launch(format!("read stdin: {e}")))?;
                s
            } else if let Some(f) = payload_file {
                std::fs::read_to_string(&f)
                    .map_err(|e| CliError::Launch(format!("read {}: {e}", f.display())))?
            } else if let Some(p) = payload {
                p
            } else {
                return Err(CliError::Launch(
                    "one of --payload / --payload-file / --payload-stdin required".into(),
                ));
            };
            let payload_json: Value = serde_json::from_str(&payload_str)
                .map_err(|e| CliError::Launch(format!("invalid JSON payload: {e}")))?;
            let is_range = target_kind == "message_range";
            let body = CreateAnnotationRequest {
                namespace,
                target: AnnotationTarget {
                    message_id: (target_kind == "message").then_some(message_id).flatten(),
                    start_sequence: is_range.then_some(start_sequence).flatten(),
                    end_sequence: is_range.then_some(end_sequence).flatten(),
                    kind: target_kind,
                },
                payload: payload_json,
            };
            let body_value = serde_json::to_value(&body)
                .map_err(|e| CliError::Launch(format!("encode body: {e}")))?;
            let resp: AnnotationEnvelope = api
                .post(&channel_annotations_route(&channel_id), body_value)
                .await?;
            println!(
                "{} Created annotation {} ({})",
                "✓".green().bold(),
                resp.annotation.id.dimmed(),
                resp.annotation.namespace
            );
        }
        AnnotationCommand::List {
            channel_id,
            namespace,
            target_kind,
            message_id,
            after_created_at,
            json,
        } => {
            let route = append_query(
                channel_annotations_route(&channel_id),
                &[
                    ("namespace", namespace.as_deref()),
                    ("targetKind", target_kind.as_deref()),
                    ("messageId", message_id.as_deref()),
                    ("afterCreatedAt", after_created_at.as_deref()),
                ],
            );
            let resp: ListAnnotationsResponse = api.get(&route).await?;
            if json {
                println!(
                    "{}",
                    serde_json::to_string_pretty(&resp.annotations).unwrap_or_default()
                );
            } else if resp.annotations.is_empty() {
                println!("(no annotations)");
            } else {
                for ann in &resp.annotations {
                    let target_summary = match ann.target.kind.as_str() {
                        "message" => format!(
                            "message {}",
                            ann.target.message_id.as_deref().unwrap_or("?")
                        ),
                        "message_range" => format!(
                            "messages {}..{}",
                            ann.target.start_sequence.unwrap_or(0),
                            ann.target.end_sequence.unwrap_or(0)
                        ),
                        _ => "channel".to_string(),
                    };
                    let author = match &ann.author_label {
                        Some(l) => format!("{} ({})", ann.author, l),
                        None => ann.author.clone(),
                    };
                    println!(
                        "{}  {}  target={}  by={}\n    {}",
                        ann.id.dimmed(),
                        ann.namespace,
                        target_summary,
                        author,
                        serde_json::to_string(&ann.payload).unwrap_or_default()
                    );
                }
            }
        }
        AnnotationCommand::Delete {
            channel_id,
            annotation_id,
        } => {
            let _: Value = api
                .delete(&channel_annotation_route(&channel_id, &annotation_id))
                .await?;
            println!(
                "{} Deleted annotation {}",
                "✓".green().bold(),
                annotation_id
            );
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests;
