//! Shared local daemon locator record (`daemon-record.json`).

use std::path::PathBuf;

use crate::config;
use crate::error::{CliError, Result};

const MAX_RECORD_BYTES: u64 = 8 * 1024;
pub(crate) const DAEMON_RECORD_SCHEMA_VERSION: u32 = 1;
const DAEMON_RECORD_FILE: &str = "daemon-record.json";
pub(crate) const MAX_SOCKET_PATH_BYTES: usize = 104;

wire_struct! {
    #[derive(Default, PartialEq, Eq)]
    pub struct DaemonRecord {
        pub schema_version: u32,
        pub pid: u32,
        pub generation?: String,
        pub auth_broker_url?: String,
        pub request_broker_url?: String,
        pub host_control_url?: String,
        pub auth_broker_socket?: String,
        pub request_broker_socket?: String,
        pub updated_at: String,
    }
}

pub(crate) fn record_dir() -> Result<PathBuf> {
    let dir = config::config_dir();
    if dir.is_absolute() {
        return Ok(dir);
    }
    Err(CliError::Launch(format!(
        "Daemon state root is not absolute ({}); set XMATRIX_CONFIG_DIR or a home directory \
         so every process resolves the same daemon record",
        dir.display(),
    )))
}

pub fn socket_path(name: &str) -> Result<PathBuf> {
    if name.is_empty() || name.contains('/') || name.contains('\\') {
        return Err(CliError::Launch(format!(
            "Daemon socket name {name:?} must be a bare file name",
        )));
    }
    let path = record_dir()?.join(format!("{name}.sock"));
    let length = path.as_os_str().as_encoded_bytes().len();
    if length > MAX_SOCKET_PATH_BYTES {
        return Err(CliError::Launch(format!(
            "Daemon socket path is {length} bytes, over the {MAX_SOCKET_PATH_BYTES}-byte limit: {}",
            path.display(),
        )));
    }
    Ok(path)
}

pub(crate) fn record_path() -> Result<PathBuf> {
    Ok(record_dir()?.join(DAEMON_RECORD_FILE))
}

pub fn read_record() -> Result<Option<DaemonRecord>> {
    let path = record_path()?;
    let Some(metadata) = crate::fs::metadata_if_exists(&path).map_err(CliError::Io)? else {
        return Ok(None);
    };
    if metadata.file_type().is_symlink() || !metadata.is_file() {
        return Err(CliError::Launch(format!(
            "Daemon record at {} is not a regular file",
            path.display(),
        )));
    }
    if metadata.len() > MAX_RECORD_BYTES {
        return Err(CliError::Launch(format!(
            "Daemon record at {} exceeds {MAX_RECORD_BYTES} bytes",
            path.display(),
        )));
    }
    let bytes = std::fs::read(&path).map_err(CliError::Io)?;
    let record: DaemonRecord = serde_json::from_slice(&bytes).map_err(|error| {
        CliError::Launch(format!(
            "Daemon record at {} could not be read: {error}",
            path.display()
        ))
    })?;
    if record.schema_version != DAEMON_RECORD_SCHEMA_VERSION {
        return Err(CliError::Launch(format!(
            "Daemon record at {} has schema version {}; this build understands {}",
            path.display(),
            record.schema_version,
            DAEMON_RECORD_SCHEMA_VERSION,
        )));
    }
    Ok(Some(record))
}

pub(crate) fn write_record(record: &DaemonRecord) -> Result<()> {
    let path = record_path()?;
    let bytes = serde_json::to_vec_pretty(record).map_err(|error| {
        CliError::Launch(format!("Daemon record could not be encoded: {error}"))
    })?;
    config::write_private_file_atomically(&path, &bytes).map_err(CliError::Io)
}

pub fn update_record(apply: impl FnOnce(&mut DaemonRecord)) -> Result<DaemonRecord> {
    let mut record = read_record().unwrap_or(None).unwrap_or_default();
    record.schema_version = DAEMON_RECORD_SCHEMA_VERSION;
    record.pid = std::process::id();
    apply(&mut record);
    record.updated_at = config::unix_now_secs().to_string();
    write_record(&record)?;
    Ok(record)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn daemon_record_roundtrip_future_schema_and_sparse_locators() {
        let full = DaemonRecord {
            schema_version: DAEMON_RECORD_SCHEMA_VERSION,
            pid: 4242,
            generation: Some("gen-1".into()),
            auth_broker_url: Some("http://127.0.0.1:54178".into()),
            request_broker_url: Some("http://127.0.0.1:54179".into()),
            host_control_url: Some("http://127.0.0.1:54165".into()),
            auth_broker_socket: Some("/tmp/xmatrix/auth-broker.sock".into()),
            request_broker_socket: Some("/tmp/xmatrix/request-broker.sock".into()),
            updated_at: "2026-09-18T00:00:00Z".into(),
        };
        let dec: DaemonRecord =
            serde_json::from_slice(&serde_json::to_vec(&full).unwrap()).unwrap();
        assert_eq!(dec, full);

        let mut future = full;
        future.schema_version = DAEMON_RECORD_SCHEMA_VERSION + 1;
        let fdec: DaemonRecord =
            serde_json::from_slice(&serde_json::to_vec(&future).unwrap()).unwrap();
        assert_ne!(fdec.schema_version, DAEMON_RECORD_SCHEMA_VERSION);

        let sparse = DaemonRecord {
            schema_version: DAEMON_RECORD_SCHEMA_VERSION,
            pid: 7,
            updated_at: "2026-09-18T00:00:00Z".into(),
            ..Default::default()
        };
        let raw = serde_json::to_string(&sparse).unwrap();
        assert!(!raw.contains("authBrokerUrl"), "{raw}");
        assert_eq!(
            serde_json::from_str::<DaemonRecord>(&raw)
                .unwrap()
                .auth_broker_url,
            None
        );
    }
}
