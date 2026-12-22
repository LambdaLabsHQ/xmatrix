use std::path::{Path, PathBuf};
use std::process::Command;

#[allow(dead_code)]
pub struct TempDir(PathBuf);

#[allow(dead_code)]
impl TempDir {
    pub fn new(label: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("xmatrix-{label}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }

    pub fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// Runs the CLI binary outside any inherited `XMATRIX_*` environment.
#[allow(dead_code)]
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
