use std::time::Duration;

use serde::{Deserialize, Serialize};
use xmatrix_cli_core::http;
use xmatrix_cli_core::protocol::{HubRoutes, with_route};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum QuestionVerb {
    Ask,
    Confirm,
    Choose,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MarkedQuestion {
    pub verb: QuestionVerb,
    pub who: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub options: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub header: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub multiple: bool,
    #[serde(rename = "allowOther", skip_serializing_if = "std::ops::Not::not")]
    pub allow_other: bool,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub suggestions: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub by: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub otherwise: Option<String>,
}

#[derive(Serialize)]
struct QuestionRequest<'a> {
    #[serde(flatten)]
    attrs: &'a MarkedQuestion,
    question: &'a str,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct MarkedQuestionReceipt {
    pub message_id: Option<String>,
    pub sequence: Option<u64>,
}

#[derive(Deserialize)]
struct QuestionResponse {
    refusal: Option<String>,
    error: Option<String>,
    #[serde(default, rename = "messageId")]
    message_id: Option<String>,
    #[serde(default)]
    sequence: Option<u64>,
}

/// Open the same Run-scoped request as the CLI's interactive commands.
/// This POST creates a new request each time. A lost response must be
/// reconciled by reading open requests before the Agent tries again.
pub async fn send_marked_question(
    hub_url: &str,
    token: &str,
    attrs: &MarkedQuestion,
    question: &str,
) -> Result<MarkedQuestionReceipt, String> {
    let body = serde_json::to_vec(&QuestionRequest { attrs, question })
        .map_err(|error| error.to_string())?;
    if body.len() > 64 * 1024 {
        return Err("the question exceeds the Hub's 64 KiB request limit".into());
    }
    let response = http::client()
        .map_err(|error| error.to_string())?
        .post(with_route(hub_url, HubRoutes::NORN_REQUEST_ASK))
        .bearer_auth(token)
        .header(reqwest::header::CONTENT_TYPE, "application/json")
        .timeout(Duration::from_secs(30))
        .body(body)
        .send()
        .await
        .map_err(|error| error.to_string())?;
    let status = response.status();
    let reply = response.json::<QuestionResponse>().await;
    match reply {
        Ok(QuestionResponse {
            refusal: Some(reason),
            ..
        })
        | Ok(QuestionResponse {
            error: Some(reason),
            ..
        }) => Err(reason),
        Ok(QuestionResponse {
            message_id,
            sequence,
            ..
        }) if status.is_success() => Ok(MarkedQuestionReceipt {
            message_id: message_id
                .map(|id| id.trim().to_string())
                .filter(|id| !id.is_empty()),
            sequence: sequence.filter(|seq| *seq > 0),
        }),
        _ => Err(format!(
            "the Hub did not acknowledge the question ({status})"
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn a_marked_question_is_posted_as_the_run_to_the_existing_card_api() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub_url, server) =
            crate::http_fixture::spawn_barrier_server(1, "application/json", |headers, body| {
                assert!(headers.starts_with("POST /api/norn/requests/ask HTTP/1.1\r\n"));
                assert!(
                    headers
                        .to_ascii_lowercase()
                        .contains("authorization: bearer run-token")
                );
                assert_eq!(
                    serde_json::from_slice::<serde_json::Value>(body).unwrap(),
                    serde_json::json!({
                        "verb": "confirm",
                        "who": "@Daniel",
                        "question": "Continue?\nThere is a deadline.",
                        "by": "2h",
                        "otherwise": "No"
                    }),
                );
                b"{\"messageId\":\"norn-ask:q-1\",\"sequence\":21}".to_vec()
            });
        let receipt = send_marked_question(
            &hub_url,
            "run-token",
            &MarkedQuestion {
                verb: QuestionVerb::Confirm,
                who: "@Daniel".into(),
                options: Vec::new(),
                header: None,
                multiple: false,
                allow_other: false,
                suggestions: Vec::new(),
                by: Some("2h".into()),
                otherwise: Some("No".into()),
            },
            "Continue?\nThere is a deadline.",
        )
        .await
        .unwrap();
        assert_eq!(receipt.message_id.as_deref(), Some("norn-ask:q-1"));
        assert_eq!(receipt.sequence, Some(21));
        server.join().unwrap();
    }
}
