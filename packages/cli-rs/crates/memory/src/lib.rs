#![deny(warnings)]

mod block;
mod page;
mod page_program;
mod page_upload;
pub use block::cmd_block;
pub use page::cmd_page;

use colored::Colorize;
use serde_json::Value;
use xmatrix_cli_args::AnnotationCommand;
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::hub_client::{HubClient, emit_json_or, with_query};
use xmatrix_cli_core::protocol::{
    AnnotationEnvelope, AnnotationTarget, CreateAnnotationRequest, ListAnnotationsResponse,
    channel_annotation_route, channel_annotations_route,
};

pub async fn cmd_annotation(
    hub_url: &str,
    token: &str,
    command: AnnotationCommand,
) -> error::Result<()> {
    let api = HubClient::new(hub_url, token);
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
                xmatrix_cli_core::text_input::read_stdin_text()?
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
                .post(&channel_annotations_route(&channel_id), Some(body_value))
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
            let route = with_query(
                &channel_annotations_route(&channel_id),
                &[
                    ("namespace", namespace.as_deref()),
                    ("targetKind", target_kind.as_deref()),
                    ("messageId", message_id.as_deref()),
                    ("afterCreatedAt", after_created_at.as_deref()),
                ],
            );
            let resp: ListAnnotationsResponse = api.get(&route).await?;
            emit_json_or(json, &resp.annotations, || {
                if resp.annotations.is_empty() {
                    println!("(no annotations)");
                    return;
                }
                for ann in &resp.annotations {
                    let target = match ann.target.kind.as_str() {
                        "message" => {
                            format!(
                                "message {}",
                                ann.target.message_id.as_deref().unwrap_or("?")
                            )
                        }
                        "message_range" => format!(
                            "messages {}..{}",
                            ann.target.start_sequence.unwrap_or(0),
                            ann.target.end_sequence.unwrap_or(0)
                        ),
                        _ => "channel".into(),
                    };
                    let author = ann
                        .author_label
                        .as_deref()
                        .map_or_else(|| ann.author.clone(), |l| format!("{} ({l})", ann.author));
                    println!(
                        "{}  {}  target={target}  by={author}\n    {}",
                        ann.id.dimmed(),
                        ann.namespace,
                        serde_json::to_string(&ann.payload).unwrap_or_default()
                    );
                }
            })?;
        }
        AnnotationCommand::Delete {
            channel_id,
            annotation_id,
        } => {
            api.delete::<Value>(&channel_annotation_route(&channel_id, &annotation_id), None)
                .await?;
            println!("{} Deleted annotation {annotation_id}", "✓".green().bold());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests;
