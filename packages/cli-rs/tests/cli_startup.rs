use std::process::Command;

#[test]
fn cli_help_starts_without_overflowing_the_platform_stack() {
    // Force plain help text: clap may inject ANSI SGR around the binary name
    // when a color terminal is detected, which breaks exact "Usage: xmatrix"
    // substring matches on Windows.
    let output = Command::new(env!("CARGO_BIN_EXE_xmatrix"))
        .env("NO_COLOR", "1")
        .env("CLICOLOR", "0")
        .env_remove("CLICOLOR_FORCE")
        .env_remove("FORCE_COLOR")
        .arg("--help")
        .output()
        .expect("xmatrix --help should start");

    assert!(
        output.status.success(),
        "xmatrix --help failed: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let stdout = String::from_utf8_lossy(&output.stdout);
    assert!(
        stdout.contains("Usage:") && stdout.contains("xmatrix"),
        "unexpected --help stdout: {stdout}"
    );
}

#[test]
fn daemon_profile_status_reserves_stdout_for_json_only_when_requested() {
    let dir = std::env::temp_dir().join(format!("xmatrix-daemon-output-{}", std::process::id()));
    std::fs::create_dir(&dir).unwrap();
    let status = |flags: &[&str]| {
        let output = Command::new(env!("CARGO_BIN_EXE_xmatrix"))
            .args(["daemon", "profile-status"])
            .args(flags)
            .env("XMATRIX_CONFIG_DIR", &dir)
            .env_remove("XMATRIX_PROFILE")
            .env_remove("XMATRIX_RUN_PROFILE_ID")
            .env_remove("XMATRIX_HUB_URL")
            .output()
            .expect("profile-status starts");
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        String::from_utf8(output.stdout).unwrap()
    };
    let plain = status(&[]);
    let json = status(&["--json"]);
    std::fs::remove_dir_all(dir).unwrap();

    assert!(plain.contains("Environment:") && plain.contains("State: unavailable"));
    let value: serde_json::Value = serde_json::from_str(&json).expect("one JSON document");
    assert_eq!(value["state"], "unavailable");
    assert!(value["hubUrl"].is_string());
}
