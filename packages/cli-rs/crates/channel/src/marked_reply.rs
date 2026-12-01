//! A reply an Agent marked in its text (`⟦say⟧ … ⟦/say⟧`), sent for it by its
//! Run's runtime. It is the message `xmatrix send` would have sent from inside
//! the Run: the same author, the same journaled append through the daemon,
//! the same attestation of how far the Run has read, the same wait for the
//! Run's first presentation. It differs in one thing only: it never asks to
//! start anyone, so a marked reply cannot summon an Agent.

use super::{
    AgentSenderIdentity, OutgoingMessage, SendFailure, agent_sender_env_value, append_message,
    command_refusal_message, message_receipt,
};

/// The Agent a Run's runtime registered as, which is who its replies are from.
pub struct ReplyAuthor<'a> {
    pub agent_name: &'a str,
    pub agent_id: &'a str,
    pub instance_id: Option<&'a str>,
}

pub struct MarkedReply<'a> {
    /// The message id chosen when the reply opened.
    pub message_id: &'a str,
    pub body: &'a str,
    pub reply_to: Option<&'a str>,
    /// The execution this reply ends, when it is the final one.
    pub final_for: Option<&'a str>,
}

/// Send `reply` to `channel_id`. `Ok` is a published message, with what its
/// Agent must still hear about it, if anything; `Err` is why nothing was
/// published, worded for the Agent.
pub async fn send_marked_reply(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    author: ReplyAuthor<'_>,
    reply: MarkedReply<'_>,
) -> std::result::Result<Option<String>, String> {
    let sender = AgentSenderIdentity {
        agent_name: Some(author.agent_name.to_string()),
        agent_id: Some(author.agent_id.to_string()),
        instance_id: author.instance_id.map(str::to_string),
        run_id: agent_sender_env_value(&["XMATRIX_RUN_ID"]),
        execution_key: xmatrix_cli_core::access::run_execution_key(),
    };
    if reply.final_for.is_some() && !sender.is_run_session() {
        return Err("a final reply requires the authenticated Agent Run session".into());
    }
    let message_id = message_receipt::validated_message_id(reply.message_id)
        .map_err(|error| error.to_string())?;
    let outgoing = outgoing(channel_id, message_id, &reply);
    match append_message(hub_url, token, sender, outgoing).await {
        Ok(response) if response.command_refusals.is_empty() => Ok(None),
        Ok(response) => Ok(Some(command_refusal_message(&response.command_refusals))),
        // The CLI prints what is unread; here the Agent reads it itself, which
        // also counts it as read for its next send.
        Err(SendFailure::Unread { .. }) => Err(format!(
            "the Channel has newer messages than the last one you read. Read them with \
             `xmatrix channel history {channel_id}`; then reply again if your reply still \
             fits, or with what fits now"
        )),
        Err(SendFailure::Other(error)) => Err(error.to_string()),
    }
}

/// A marked reply as the append route takes it: text only, waiting on no one
/// and starting no one.
fn outgoing<'a>(
    channel_id: &'a str,
    message_id: &'a str,
    reply: &MarkedReply<'a>,
) -> OutgoingMessage<'a> {
    OutgoingMessage {
        channel_id,
        client_message_id: message_id,
        body: reply.body.to_string(),
        final_for: reply.final_for,
        reply_to: reply.reply_to,
        wait: false,
        launch: false,
        attachments: Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_marked_reply_is_an_agent_message_that_starts_no_one() {
        let reply = MarkedReply {
            message_id: "m-1",
            body: "@builder:2 please look",
            reply_to: Some("m-0"),
            final_for: Some("11111111-1111-4111-8111-111111111111"),
        };
        let sender = AgentSenderIdentity {
            agent_name: Some("claude".into()),
            agent_id: Some("agent:1".into()),
            instance_id: Some("channel:1".into()),
            run_id: Some("channel:1#1".into()),
            execution_key: Some("key".into()),
        };
        let payload = serde_json::Value::Object(super::super::message_payload(
            sender,
            outgoing("channel", "m-1", &reply),
            Some(41),
        ));
        assert_eq!(
            payload,
            serde_json::json!({
                "body": "@builder:2 please look",
                "clientMessageId": "m-1",
                "replyToMessageId": "m-0",
                "finalReplyExecutionId": "11111111-1111-4111-8111-111111111111",
                "readThroughSequence": 41,
                "senderAgentId": "agent:1",
                "senderAgentName": "claude",
                "senderAgentInstanceId": "channel:1",
                "senderRunId": "channel:1#1",
                "senderExecutionKey": "key",
            }),
            "no `launch`: a mention in a marked reply summons no one"
        );
    }
}
