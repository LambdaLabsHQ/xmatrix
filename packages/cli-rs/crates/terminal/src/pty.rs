//! PTY wrapper: spawns child processes in a pseudo-terminal,
//! enabling ghost typing (stdin injection) and raw output capture.
use std::io::{Read, Write};

use portable_pty::{Child, CommandBuilder, MasterPty, PtySize, native_pty_system};
use xmatrix_cli_core::error::{CliError, Result};

type PtyReader = Box<dyn Read + Send>;
type PtyWriter = Box<dyn Write + Send>;
type PtyMaster = Box<dyn MasterPty + Send>;
type PtyChild = Box<dyn Child + Send + Sync>;
type PtySlave = Box<dyn portable_pty::SlavePty>;

pub struct PtyWrapper {
    child: PtyChild,
    master: PtyMaster,
    writer: PtyWriter,
    reader: PtyReader,
    // Keep the slave (ConPTY handle on Windows) alive for the session lifetime.
    _slave: PtySlave,
}

impl PtyWrapper {
    /// Spawn a command inside a new PTY.
    pub fn spawn(
        cmd: &str,
        args: &[String],
        cwd: Option<&str>,
        env_vars: &[(String, String)],
        cols: u16,
        rows: u16,
    ) -> Result<Self> {
        let pair = native_pty_system()
            .openpty(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| CliError::Pty(format!("Failed to open PTY: {e}")))?;

        let mut command = CommandBuilder::new(cmd);
        command.args(args);
        if let Some(dir) = cwd {
            command.cwd(dir);
        }
        for (key, value) in env_vars {
            command.env(key, value);
        }

        let child = pair
            .slave
            .spawn_command(command)
            .map_err(|e| CliError::Pty(format!("Failed to spawn '{cmd}': {e}")))?;
        let reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| CliError::Pty(format!("Failed to clone PTY reader: {e}")))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|e| CliError::Pty(format!("Failed to take PTY writer: {e}")))?;

        Ok(Self {
            child,
            master: pair.master,
            writer,
            reader,
            _slave: pair.slave,
        })
    }

    /// Take ownership of the PTY handles; caller must keep the slave handle alive.
    pub fn take_reader(self) -> (PtyReader, PtyWriter, PtyMaster, PtyChild, PtySlave) {
        (
            self.reader,
            self.writer,
            self.master,
            self.child,
            self._slave,
        )
    }
}
