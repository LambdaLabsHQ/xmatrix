// Where owner clients find the local daemon broker and its owner capability.
fn daemon_request_broker_state_path() -> PathBuf {
    config::config_dir().join("daemon-request-broker.json")
}

fn persist_daemon_request_broker_state(url: &str, owner_capability: &str) {
    if let Err(error) = xmatrix_cli_core::daemon_record::update_record(|record| {
        record.request_broker_url = Some(url.to_string());
    }) {
        eprintln!("⚠ daemon record could not record the request broker locator: {error}");
    }
    let path = daemon_request_broker_state_path();
    if let Some(parent) = path.parent()
        && let Err(err) = std::fs::create_dir_all(parent) {
            eprintln!(
                "{} failed to create daemon request broker state directory: {err}",
                "⚠".yellow().bold()
            );
            return;
        }
    let state = DaemonRequestBrokerState {
        url: url.to_string(),
        owner_capability: owner_capability.to_string(),
        updated_at: config::unix_now_secs().to_string(),
    };
    let Ok(bytes) = serde_json::to_vec_pretty(&state) else {
        return;
    };
    let _ = config::write_private_file_atomically(&path, &bytes);
}

fn read_daemon_request_broker_state() -> Option<DaemonRequestBrokerState> {
    std::fs::read_to_string(daemon_request_broker_state_path())
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
}
