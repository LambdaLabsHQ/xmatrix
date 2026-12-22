//! Idle Instance sleep (docs/instance-sleep.md §2): checks whether this
//! daemon's facts agree a Hub-named Run rests, and tracks failed startups.

use std::collections::{HashMap, HashSet};
use std::time::Duration;

pub(crate) const SLEEPING_PHASE: &str = "sleeping";
const FAILED_STARTUP_GRACE: Duration = Duration::from_secs(60);

const RESTING_PHASES: &[&str] = &[
    "turn_completed",
    "turn_failed",
    "turn_interrupted",
    "relay_registered",
    "channel_joined",
    "model_selected",
    "effort_selected",
];

pub(crate) fn is_resting_phase(phase: &str) -> bool {
    RESTING_PHASES.contains(&phase) || phase.ends_with("_app_ready")
}

#[derive(Debug, Clone)]
pub(crate) struct RunIdleView {
    pub key: String,
    pub pid: u32,
    pub resumable_session: bool,
    pub stop_in_progress: bool,
    pub marker: Option<RunIdleMarker>,
}

#[derive(Debug, Clone)]
pub(crate) struct RunIdleMarker {
    pub phase: String,
    pub completed: bool,
    pub execution_in_flight: bool,
    pub last_execution_millis: Option<u64>,
    pub wrapper_ready_at_millis: Option<u64>,
    pub updated_at_millis: u64,
    pub background_tasks: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct LingeringStartup {
    pub key: String,
    pub pid: u32,
    pub alive_at_millis: u64,
}

#[derive(Debug, Default)]
pub(crate) struct FailedStartupTracker {
    phases: HashMap<String, (u32, String, u64)>,
    ended: HashSet<(String, u32)>,
}

impl FailedStartupTracker {
    pub(crate) fn lingering(
        &mut self,
        now_millis: u64,
        runs: &[RunIdleView],
    ) -> Vec<LingeringStartup> {
        let live: HashSet<&str> = runs.iter().map(|run| run.key.as_str()).collect();
        self.phases.retain(|key, _| live.contains(key.as_str()));
        self.ended.retain(|(key, _)| live.contains(key.as_str()));
        let mut lingering = Vec::new();
        for run in runs {
            if self.ended.contains(&(run.key.clone(), run.pid)) {
                continue;
            }
            let Some(marker) = run.marker.as_ref() else {
                continue;
            };
            let entry = self
                .phases
                .entry(run.key.clone())
                .or_insert_with(|| (run.pid, marker.phase.clone(), now_millis));
            if entry.0 != run.pid || entry.1 != marker.phase {
                *entry = (run.pid, marker.phase.clone(), now_millis);
            }
            if !run.stop_in_progress
                && marker.phase == "wrapper_startup_failed"
                && marker.completed
                && now_millis.saturating_sub(entry.2) >= FAILED_STARTUP_GRACE.as_millis() as u64
            {
                lingering.push(LingeringStartup {
                    key: run.key.clone(),
                    pid: run.pid,
                    alive_at_millis: marker.updated_at_millis,
                });
            }
        }
        lingering
    }

    pub(crate) fn note_ended(&mut self, key: &str, pid: u32) {
        self.ended.insert((key.to_string(), pid));
    }
}

const HUB_SLEEP_SLACK: Duration = Duration::from_secs(60);

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum HubSleepVerdict {
    Sleep { phase: String, idle_for: Duration },
    Decline(&'static str),
}

pub(crate) fn verify_hub_sleep(
    run: &RunIdleView,
    hub_idle_for: Duration,
    now_millis: u64,
) -> HubSleepVerdict {
    if !run.resumable_session {
        return HubSleepVerdict::Decline("not_resumable");
    }
    let Some(marker) = run.marker.as_ref().filter(|_| !run.stop_in_progress) else {
        return HubSleepVerdict::Decline("not_running");
    };
    if !is_resting_phase(&marker.phase)
        || marker.execution_in_flight
        || marker.background_tasks.is_some_and(|count| count > 0)
    {
        return HubSleepVerdict::Decline("not_idle");
    }
    let last_activity = marker
        .last_execution_millis
        .into_iter()
        .chain(marker.wrapper_ready_at_millis)
        .max()
        .unwrap_or(0);
    let idle_for = Duration::from_millis(now_millis.saturating_sub(last_activity));
    if idle_for + HUB_SLEEP_SLACK < hub_idle_for {
        return HubSleepVerdict::Decline("not_idle");
    }
    HubSleepVerdict::Sleep {
        phase: marker.phase.clone(),
        idle_for,
    }
}

const PROCESS_START_SLACK_MILLIS: u64 = 2_000;

pub(crate) fn is_marker_writer(pid: u32, alive_at_millis: u64, processes: &[ProcessView]) -> bool {
    processes
        .iter()
        .find(|process| process.pid == pid)
        .is_some_and(|process| {
            process.start_time.saturating_mul(1_000)
                <= alive_at_millis.saturating_add(PROCESS_START_SLACK_MILLIS)
        })
}

#[cfg(test)]
pub(crate) fn wrapper_runtime(args: Option<&[String]>) -> Option<String> {
    let first = args?.first()?.trim();
    let name = std::path::Path::new(first)
        .file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or(first);
    (!name.is_empty()).then(|| name.to_ascii_lowercase())
}

#[derive(Debug, Clone, Copy)]
pub(crate) struct ProcessView {
    pub pid: u32,
    pub start_time: u64,
}

pub(crate) fn process_snapshot() -> Vec<ProcessView> {
    sysinfo::set_open_files_limit(0);
    let mut system = sysinfo::System::new();
    system.refresh_processes_specifics(
        sysinfo::ProcessesToUpdate::All,
        true,
        sysinfo::ProcessRefreshKind::nothing(),
    );
    system
        .processes()
        .iter()
        .map(|(pid, process)| ProcessView {
            pid: pid.as_u32(),
            start_time: process.start_time(),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const WINDOW: Duration = Duration::from_secs(30 * 60);
    const MINUTE: u64 = 60_000;

    fn run(phase: &str) -> RunIdleView {
        RunIdleView {
            key: "run:run-1".into(),
            pid: 42,
            resumable_session: true,
            stop_in_progress: false,
            marker: Some(RunIdleMarker {
                phase: phase.into(),
                completed: phase == "turn_completed",
                execution_in_flight: false,
                last_execution_millis: None,
                wrapper_ready_at_millis: None,
                updated_at_millis: 0,
                background_tasks: Some(0),
            }),
        }
    }

    #[test]
    fn failed_startup_tracker_pid_reuse_wrapper_runtime_and_hub_sleep() {
        let mut tracker = FailedStartupTracker::default();
        let mut failed = run("wrapper_startup_failed");
        failed.marker.as_mut().unwrap().completed = true;
        failed.resumable_session = false;
        let runs = [failed];
        assert!(tracker.lingering(0, &runs).is_empty());
        assert_eq!(
            tracker.lingering(MINUTE, &runs),
            [LingeringStartup {
                key: "run:run-1".into(),
                pid: 42,
                alive_at_millis: 0
            }]
        );
        tracker.note_ended("run:run-1", 42);
        assert!(tracker.lingering(2 * MINUTE, &runs).is_empty());
        assert!(tracker.lingering(60 * MINUTE, &runs).is_empty());
        tracker.lingering(61 * MINUTE, &[]);
        tracker.lingering(62 * MINUTE, &runs);
        assert_eq!(tracker.lingering(63 * MINUTE, &runs).len(), 1);

        let resting = [run("turn_completed")];
        let mut t2 = FailedStartupTracker::default();
        t2.lingering(0, &resting);
        assert!(t2.lingering(24 * 60 * MINUTE, &resting).is_empty());

        let args = ["claude".into(), "--dangerously-skip-permissions".into()];
        let path = ["/opt/bin/Codex.exe".into()];
        assert_eq!(wrapper_runtime(Some(&args)).as_deref(), Some("claude"));
        assert_eq!(wrapper_runtime(Some(&path)).as_deref(), Some("codex"));
        assert_eq!(wrapper_runtime(None), None);
        assert_eq!(wrapper_runtime(Some(&[])), None);

        let p = |pid, start_time| ProcessView { pid, start_time };
        assert!(is_marker_writer(10, 2_000_000, &[p(10, 1_000)]));
        assert!(is_marker_writer(10, 2_000_000, &[p(10, 2_001)]));
        assert!(!is_marker_writer(10, 2_000_000, &[]));
        assert!(!is_marker_writer(10, 2_000_000, &[p(10, 2_100)]));

        let quiet = |phase: &str, last_execution: u64| {
            let mut view = run(phase);
            view.marker.as_mut().unwrap().last_execution_millis = Some(last_execution);
            view
        };
        assert_eq!(
            verify_hub_sleep(&quiet("turn_completed", 0), WINDOW, 30 * MINUTE),
            HubSleepVerdict::Sleep {
                phase: "turn_completed".into(),
                idle_for: WINDOW
            }
        );
        for phase in [
            "turn_failed",
            "acp_app_ready",
            "grok_app_ready",
            "codex_app_ready",
        ] {
            for bg in [None, Some(0u32)] {
                let mut view = quiet(phase, 0);
                view.marker.as_mut().unwrap().background_tasks = bg;
                assert!(matches!(
                    verify_hub_sleep(&view, WINDOW, 30 * MINUTE),
                    HubSleepVerdict::Sleep { .. }
                ));
            }
        }
        assert!(matches!(
            verify_hub_sleep(&quiet("turn_completed", MINUTE), WINDOW, 30 * MINUTE),
            HubSleepVerdict::Sleep { .. }
        ));
        assert_eq!(
            verify_hub_sleep(&quiet("turn_completed", 20 * MINUTE), WINDOW, 30 * MINUTE),
            HubSleepVerdict::Decline("not_idle")
        );
        assert_eq!(
            verify_hub_sleep(&quiet("turn_running", 0), WINDOW, 30 * MINUTE),
            HubSleepVerdict::Decline("not_idle")
        );
        let mut watching = quiet("turn_completed", 0);
        watching.marker.as_mut().unwrap().background_tasks = Some(1);
        assert_eq!(
            verify_hub_sleep(&watching, WINDOW, 30 * MINUTE),
            HubSleepVerdict::Decline("not_idle")
        );
        let mut executing = quiet("turn_completed", 0);
        executing.marker.as_mut().unwrap().execution_in_flight = true;
        assert_eq!(
            verify_hub_sleep(&executing, WINDOW, 30 * MINUTE),
            HubSleepVerdict::Decline("not_idle")
        );
        let mut fresh = quiet("turn_completed", 0);
        fresh.resumable_session = false;
        assert_eq!(
            verify_hub_sleep(&fresh, WINDOW, 30 * MINUTE),
            HubSleepVerdict::Decline("not_resumable")
        );
        let mut stopping = quiet("turn_completed", 0);
        stopping.stop_in_progress = true;
        assert_eq!(
            verify_hub_sleep(&stopping, WINDOW, 30 * MINUTE),
            HubSleepVerdict::Decline("not_running")
        );
    }
}
