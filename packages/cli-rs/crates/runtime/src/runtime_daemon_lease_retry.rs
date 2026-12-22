//! Transient-failure policy for the first command lease renewal.
//!
//! The renewal heartbeat already tolerates a transient failure for
//! `DAEMON_COMMAND_LEASE_RENEW_FAILURE_WINDOW_SECS`, but the synchronous
//! renewal that gates provider launch used to make exactly one attempt. A
//! single packet-level failure at spawn time therefore aborted the launch,
//! while the identical failure moments later was only logged. These helpers
//! give that first renewal the same tolerance without weakening the fence: a
//! lost fence still fails immediately, and only transport-level failures are
//! retried.

use std::time::Duration;

/// Backoff before re-attempting the first renewal, indexed from the failed
/// attempt. `None` ends the schedule, so this bounds the launch at three
/// attempts and under one second of added latency -- far inside the
/// `DAEMON_COMMAND_LEASE_RENEWED_TTL_SECS` lease the renewal is refreshing.
const INITIAL_RENEW_RETRY_BACKOFF_MS: [u64; 2] = [250, 750];

/// A polled command has already committed its physical effect before the Hub
/// completion request is sent. Keep that durable outbox moving across a short
/// Hub/PostgreSQL outage instead of waiting for a later WebSocket reconnect to
/// replay it.
const CONTROL_RESULT_RETRY_BACKOFF_MS: [u64; 4] = [250, 750, 1_500, 2_500];

/// How long to wait before retrying the first renewal after `attempt` failed
/// transiently, or `None` once the bounded schedule is exhausted.
pub(crate) fn initial_renew_retry_delay(attempt: u32) -> Option<Duration> {
    usize::try_from(attempt)
        .ok()
        .and_then(|index| INITIAL_RENEW_RETRY_BACKOFF_MS.get(index))
        .map(|millis| Duration::from_millis(*millis))
}

pub(crate) fn control_result_retry_delay(attempt: u32) -> Option<Duration> {
    usize::try_from(attempt)
        .ok()
        .and_then(|index| CONTROL_RESULT_RETRY_BACKOFF_MS.get(index))
        .map(|millis| Duration::from_millis(*millis))
}

pub(crate) fn control_result_status_is_retryable(status: reqwest::StatusCode) -> bool {
    status.is_server_error()
        || status == reqwest::StatusCode::REQUEST_TIMEOUT
        || status == reqwest::StatusCode::TOO_MANY_REQUESTS
}

/// Socket-path failures that mean "try the HTTP lease endpoint" rather than
/// "this lease is dead". Fence-lost launch errors must not fall back.
pub(crate) fn command_lease_renewal_falls_back_to_http(error: &crate::error::CliError) -> bool {
    error.is_relay_transient()
}

/// What the control socket's answer to a command admission means for the caller.
pub(crate) enum DaemonAdmissionOutcome {
    Admitted,
    /// The socket could not complete the round trip. Admission is the same
    /// Authority `renew` the lease heartbeat performs, so the HTTP lease route
    /// can still admit this command.
    FallBackToHttp(crate::error::CliError),
    /// Authority answered and refused. Retrying the same lease generation would
    /// only be refused again.
    Failed(crate::error::CliError),
}

/// Classify a socket admission so a stalled round trip costs a fallback rather
/// than the command.
///
/// A spawn without a Launch row -- reborn, handoff, management -- cannot use
/// the combined `/command-admit-authorize` preflight, which requires a
/// launchId, so the control socket is its only push-path admission. Dropping
/// the command there leaves no process, no report and a mention that waits
/// forever.
pub(crate) fn classify_socket_command_admission(
    result: crate::error::Result<String>,
) -> DaemonAdmissionOutcome {
    match result {
        Ok(_) => DaemonAdmissionOutcome::Admitted,
        Err(error) if command_lease_renewal_falls_back_to_http(&error) => {
            DaemonAdmissionOutcome::FallBackToHttp(error)
        }
        Err(error) => DaemonAdmissionOutcome::Failed(error),
    }
}

pub use xmatrix_cli_core::error::describe_error_chain;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::CliError;
    use reqwest::StatusCode;

    #[test]
    fn lease_retry_schedules_status_filters_and_admission_fallbacks() {
        assert_eq!(
            initial_renew_retry_delay(0),
            Some(Duration::from_millis(250))
        );
        assert_eq!(
            initial_renew_retry_delay(1),
            Some(Duration::from_millis(750))
        );
        assert_eq!(initial_renew_retry_delay(2), None);
        assert_eq!(initial_renew_retry_delay(u32::MAX), None);
        assert!(INITIAL_RENEW_RETRY_BACKOFF_MS.iter().sum::<u64>() < 5_000);

        assert_eq!(
            control_result_retry_delay(0),
            Some(Duration::from_millis(250))
        );
        assert_eq!(
            control_result_retry_delay(3),
            Some(Duration::from_millis(2_500))
        );
        assert_eq!(control_result_retry_delay(4), None);
        assert!(CONTROL_RESULT_RETRY_BACKOFF_MS.iter().sum::<u64>() < 10_000);

        for (status, retryable) in [
            (StatusCode::SERVICE_UNAVAILABLE, true),
            (StatusCode::REQUEST_TIMEOUT, true),
            (StatusCode::TOO_MANY_REQUESTS, true),
            (StatusCode::CONFLICT, false),
            (StatusCode::UNAUTHORIZED, false),
        ] {
            assert_eq!(control_result_status_is_retryable(status), retryable);
        }

        for msg in [
            "Machine Daemon control connection is offline",
            "command lease renewal timed out after 10s",
        ] {
            assert!(command_lease_renewal_falls_back_to_http(
                &CliError::RelayTransient(msg.into())
            ));
        }
        assert!(!command_lease_renewal_falls_back_to_http(
            &CliError::Launch(
                "Machine Daemon renewal does not own the current live spawn lease generation"
                    .into(),
            )
        ));

        for msg in [
            "command admission timed out after 10s",
            "Machine Daemon control connection is offline",
            "Machine Daemon command admission was cancelled",
        ] {
            assert!(matches!(
                classify_socket_command_admission(Err(CliError::RelayTransient(msg.into()))),
                DaemonAdmissionOutcome::FallBackToHttp(_)
            ));
        }
        assert!(matches!(
            classify_socket_command_admission(Err(CliError::Launch(
                "The command lease is stale or no longer held by this Machine".into(),
            ))),
            DaemonAdmissionOutcome::Failed(_)
        ));
        assert!(matches!(
            classify_socket_command_admission(Ok("2026-09-18T13:00:00Z".into())),
            DaemonAdmissionOutcome::Admitted
        ));
    }
}
