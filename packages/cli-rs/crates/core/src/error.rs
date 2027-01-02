use thiserror::Error;

/// Longest `source()` chain folded into one operator-facing line.
const MAX_ERROR_CHAIN_DEPTH: usize = 5;

/// Flatten an error and its `source()` chain into one line.
///
/// `reqwest::Error`'s `Display` stops at `error sending request for url (...)`
/// and keeps the actual cause — dns failure, connection reset, timeout — in
/// `source()`. Reporting only the outer message names a URL and nothing else.
pub fn describe_error_chain(error: &dyn std::error::Error) -> String {
    let mut message = error.to_string();
    let mut next = error.source();
    let mut depth = 0;
    while let Some(cause) = next {
        if depth >= MAX_ERROR_CHAIN_DEPTH {
            break;
        }
        let text = cause.to_string();
        if !text.is_empty() && !message.contains(&text) {
            message.push_str(": ");
            message.push_str(&text);
        }
        next = cause.source();
        depth += 1;
    }
    message
}

#[derive(Debug, Error)]
pub enum CliError {
    #[error("{vendor} {transport} transport: {source}")]
    ProviderTransport {
        vendor: String,
        transport: &'static str,
        source: ProviderTransportFailure,
    },

    #[error("{0}")]
    Auth(String),

    #[error(
        "The running profile belongs to a different account. Restart this profile to switch accounts."
    )]
    DaemonOwnerChanged,

    #[error("{}", crate::machine_naming::NAME_REQUIRED_ADVICE)]
    MachineNameRequired,

    #[error(
        "The running profile belongs to a different account with {active_runs} active task(s)."
    )]
    DaemonOwnerBusy { active_runs: usize },

    #[error("{0}")]
    Http(String),

    /// A Hub reply refused with an HTTP status, keeping the Hub's code and its
    /// `retryable` verdict. Displays as the Hub's message, like `Http`.
    #[error("{}", .0.message)]
    HttpStatus(Box<HttpStatusError>),

    #[error("{0}")]
    UpgradeRequired(String),

    #[error("{0}")]
    Relay(String),

    #[error("{0}")]
    RelayTransient(String),

    #[error("{0}")]
    AgentOperation(#[source] Box<AgentOperationError>),

    #[error("{0}")]
    Launch(String),

    #[error("{0}")]
    Pty(String),

    #[error("{0}")]
    Io(#[from] std::io::Error),

    #[error("{0}")]
    Json(#[from] serde_json::Error),

    #[error("{}", describe_error_chain(.0))]
    Request(#[from] reqwest::Error),

    #[error("{0}")]
    WebSocket(#[from] tokio_tungstenite::tungstenite::Error),
}

pub type Result<T> = std::result::Result<T, CliError>;

/// The Hub's transient-failure contract: `{ error, code, retryable }` with a
/// status. Only `retryable: true` means a replay may succeed; every other
/// refusal is the Hub's decision.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HttpStatusError {
    pub status: u16,
    pub code: Option<String>,
    pub retryable: bool,
    pub message: String,
}

#[derive(Clone, Debug, Error)]
pub enum ProviderTransportFailure {
    #[error("message too large ({size} bytes; limit {max_size} bytes)")]
    MessageTooLarge { size: usize, max_size: usize },
    #[error(
        "notification backlog full ({messages}/{max_messages} messages, {bytes}/{max_bytes} bytes); resume the existing session after reducing the backlog"
    )]
    BacklogFull {
        messages: usize,
        max_messages: usize,
        bytes: usize,
        max_bytes: usize,
    },
    #[error("invalid JSON at line {line}, column {column}")]
    InvalidJson { line: usize, column: usize },
    #[error("connection closed (WebSocket close code: {code:?})")]
    Closed { code: Option<u16> },
    #[error("{0}")]
    Connection(String),
}

impl ProviderTransportFailure {
    pub fn retryable(&self) -> bool {
        matches!(self, Self::Closed { .. } | Self::Connection(_))
    }
}

#[derive(Debug)]
pub struct AgentOperationError {
    pub message: String,
    pub failure: crate::protocol::AgentOperationFailure,
}
impl std::fmt::Display for AgentOperationError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            formatter,
            "{} [{}; stage={}",
            self.message, self.failure.code, self.failure.stage
        )?;
        if let Some(origin) = &self.failure.origin_stage {
            write!(formatter, "; origin={origin}")?;
        }
        write!(formatter, "; {}]", self.failure.diagnostic_id)
    }
}
impl std::error::Error for AgentOperationError {}
impl From<AgentOperationError> for CliError {
    fn from(error: AgentOperationError) -> Self {
        Self::AgentOperation(Box::new(error))
    }
}
impl CliError {
    pub fn operation_failure(&self) -> Option<&crate::protocol::AgentOperationFailure> {
        match self {
            Self::AgentOperation(error) => Some(&error.failure),
            _ => None,
        }
    }
    /// The message of a Hub HTTP refusal, whichever way it was built.
    pub fn http_message(&self) -> Option<&str> {
        match self {
            Self::Http(message) => Some(message),
            Self::HttpStatus(error) => Some(&error.message),
            _ => None,
        }
    }

    #[cfg(test)]
    pub(crate) fn http_status(&self) -> Option<&HttpStatusError> {
        match self {
            Self::HttpStatus(error) => Some(error),
            _ => None,
        }
    }

    /// An outage a later attempt may get past: the network never delivered
    /// the request or its answer, or the Hub said `retryable: true`. Anything
    /// else is a rejection and retrying it repeats the same answer.
    pub fn is_transient(&self) -> bool {
        match self {
            Self::HttpStatus(error) => error.retryable,
            Self::Request(error) => {
                error.is_connect() || error.is_timeout() || error.is_request() || error.is_body()
            }
            _ => self.is_relay_transient(),
        }
    }

    pub fn is_relay_transient(&self) -> bool {
        matches!(self, Self::RelayTransient(_))
            || self
                .operation_failure()
                .is_some_and(|failure| failure.retryable)
    }
}

#[cfg(test)]
mod tests {
    use super::{CliError, ProviderTransportFailure, describe_error_chain};

    #[derive(Debug)]
    struct TestError {
        message: String,
        source: Option<Box<TestError>>,
    }
    impl std::fmt::Display for TestError {
        fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            f.write_str(&self.message)
        }
    }
    impl std::error::Error for TestError {
        fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
            self.source
                .as_deref()
                .map(|s| s as &(dyn std::error::Error + 'static))
        }
    }

    fn err(msg: impl Into<String>, source: Option<TestError>) -> TestError {
        TestError {
            message: msg.into(),
            source: source.map(Box::new),
        }
    }

    #[test]
    fn provider_transport_formatting_and_error_chain_bounds() {
        let too_large = ProviderTransportFailure::MessageTooLarge {
            size: 20_184_530,
            max_size: 16_777_216,
        };
        assert!(!too_large.retryable());
        assert_eq!(
            CliError::ProviderTransport {
                vendor: "Codex".into(),
                transport: "WebSocket",
                source: too_large,
            }
            .to_string(),
            "Codex WebSocket transport: message too large (20184530 bytes; limit 16777216 bytes)"
        );
        assert!(ProviderTransportFailure::Closed { code: Some(1000) }.retryable());

        assert_eq!(
            describe_error_chain(&err("plain failure", None)),
            "plain failure"
        );
        assert_eq!(
            describe_error_chain(&err(
                "error sending request for url (https://hub.example/api)",
                Some(err("connection reset", None))
            )),
            "error sending request for url (https://hub.example/api): connection reset"
        );
        assert_eq!(
            describe_error_chain(&err("outer: inner detail", Some(err("inner detail", None)))),
            "outer: inner detail"
        );

        let deep = (0..9).rev().fold(err("cause-9", None), |acc, i| {
            err(format!("cause-{i}"), Some(acc))
        });
        let described = describe_error_chain(&deep);
        assert!(described.starts_with("cause-0: cause-1") && !described.contains("cause-7"));
    }
}
