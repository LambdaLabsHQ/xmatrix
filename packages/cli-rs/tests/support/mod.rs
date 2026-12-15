use std::process::Command;

/// These fixtures exercise the CLI outside an Agent Run. A standby wrapper
/// can restore the parent's profile at startup even after the test removes
/// the profile selector. Keep the OS environment and let each test supply
/// its own xMatrix configuration.
pub fn standalone_cli() -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_xmatrix"));
    for (key, _) in std::env::vars_os() {
        if key
            .to_str()
            .is_some_and(|name| name.starts_with("XMATRIX_"))
        {
            command.env_remove(key);
        }
    }
    command
}
