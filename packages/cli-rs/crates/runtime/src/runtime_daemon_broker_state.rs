// Where owner clients find the local daemon broker and its owner capability.
fn daemon_request_broker_state_path() -> PathBuf {
    config::config_dir().join("daemon-request-broker.json")
}

fn persist_daemon_request_broker_state(url: &str, owner_capability: &str) {
    let state = DaemonRequestBrokerState {
        url: url.to_string(),
        owner_capability: owner_capability.to_string(),
        updated_at: config::unix_now_secs().to_string(),
    };
    persist_daemon_broker_state(
        "request broker",
        &daemon_request_broker_state_path(),
        &state,
        |record| record.request_broker_url = Some(url.to_string()),
    );
}

fn read_daemon_request_broker_state() -> Option<DaemonRequestBrokerState> {
    read_daemon_json_file(&daemon_request_broker_state_path())
}
