//! Explicit local-file upload. Page text never causes an implicit file read.

use std::path::Path;

use serde_json::Value;
use xmatrix_cli_core::error::{CliError, Result};
use xmatrix_cli_core::hub_client::HubClient;
use xmatrix_cli_core::{page_media, private_upload};

pub(crate) async fn upload(
    hub: &str,
    token: &str,
    space: &str,
    page: &str,
    path: &Path,
) -> Result<String> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let ext = if ext == "jpeg" { "jpg" } else { &ext };
    let mime_type = page_media::page_media_type(ext).ok_or_else(|| {
        CliError::Launch("Pages accept PNG, JPEG, GIF, WebP, AVIF, MP4, WebM and MOV files".into())
    })?;
    let meta = std::fs::metadata(path)
        .map_err(|e| CliError::Launch(format!("Cannot open {}: {e}", path.display())))?;
    if !meta.is_file() {
        return Err(CliError::Launch(format!(
            "{} is not a regular file",
            path.display()
        )));
    }
    if meta.len() == 0 || meta.len() > private_upload::BLOB_MAX_BYTES {
        return Err(CliError::Launch(format!(
            "Page media must be between 1 byte and {} GiB",
            private_upload::BLOB_MAX_BYTES >> 30
        )));
    }
    let access: Value = HubClient::new(hub, token)
        .get(&super::page::page_route(space, page))
        .await?;
    if access["page"]["canEdit"] != true {
        return Err(CliError::Launch("You cannot edit this Page".into()));
    }
    let (hash, size) = private_upload::sha256_file(path)
        .map_err(|e| CliError::Launch(format!("Cannot read {}: {e}", path.display())))?;
    private_upload::upload(
        hub,
        token,
        private_upload::PrivateFile {
            scope: &format!("space:{space}"),
            owner_kind: "page_media",
            owner_id: page,
            ref_id: &format!("page-media:{page}:{hash}"),
            content_hash: &hash,
            mime_type,
            path,
            size,
        },
    )
    .await?;
    Ok(format!("![media](xmatrix:page-media/{hash}.{ext})"))
}

#[cfg(test)]
#[path = "page_upload_tests.rs"]
mod tests;
