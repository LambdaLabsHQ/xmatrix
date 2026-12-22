//! Private-content upload protocol shared by Channel and Page files.

use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use crate::error::{CliError, Result};
use crate::hex::lowercase_hex;
use crate::http;
use crate::hub_client::{HubClient, enc};
use crate::protocol::with_route;

pub const BLOB_MAX_BYTES: u64 = 10_000 * 64 * 1024 * 1024;
const PART_ATTEMPTS: u32 = 5;
const HASH_CHUNK_BYTES: usize = 1024 * 1024;

wire_struct! {
    struct UploadIntentResponse {
        upload: UploadIntentPaths,
    }
    struct UploadIntentPaths {
        final_path: String,
        part_bytes?: u64,
    }
    struct MultipartStatus {
        part_bytes: u64,
        part_count: u64,
        uploaded_parts: u64,
        complete: bool,
    }
}

pub struct PrivateFile<'a> {
    pub scope: &'a str,
    pub owner_kind: &'a str,
    pub owner_id: &'a str,
    pub ref_id: &'a str,
    pub content_hash: &'a str,
    pub mime_type: &'a str,
    pub path: &'a Path,
    pub size: u64,
}

pub fn sha256_file(path: &Path) -> Result<(String, u64)> {
    let mut file = std::fs::File::open(path)?;
    let (mut digest, mut buf, mut size) = (Sha256::new(), vec![0; HASH_CHUNK_BYTES], 0u64);
    loop {
        let read = file.read(&mut buf)?;
        if read == 0 {
            return Ok((lowercase_hex(&digest.finalize()), size));
        }
        digest.update(&buf[..read]);
        size += read as u64;
    }
}

fn read_range(path: &Path, offset: u64, length: u64) -> Result<Vec<u8>> {
    let mut file = std::fs::File::open(path)?;
    file.seek(SeekFrom::Start(offset))?;
    let mut bytes = Vec::with_capacity(length as usize);
    file.take(length).read_to_end(&mut bytes)?;
    if bytes.len() as u64 != length {
        return Err(CliError::Launch(format!(
            "{} changed while it was being uploaded",
            path.display()
        )));
    }
    Ok(bytes)
}

fn part_count(size: u64, part_bytes: u64) -> u64 {
    size.div_ceil(part_bytes).max(1)
}

fn part_range(size: u64, part_bytes: u64, part: u64) -> (u64, u64) {
    let offset = (part - 1) * part_bytes;
    (offset, part_bytes.min(size - offset))
}

pub async fn upload(hub_url: &str, token: &str, file: PrivateFile<'_>) -> Result<String> {
    let hub = HubClient::new(hub_url, token);
    let intent_id = uuid::Uuid::new_v4().to_string();
    let expires_at = (time::OffsetDateTime::now_utc() + time::Duration::hours(1))
        .format(&time::format_description::well_known::Rfc3339)
        .map_err(|err| CliError::Launch(format!("Cannot format upload expiry: {err}")))?;
    let admitted: UploadIntentResponse = hub
        .post(
            "/api/relay-v2/private-r2/upload-intents",
            Some(json!({
                "requestId": uuid::Uuid::new_v4().to_string(),
                "intentId": intent_id,
                "visibilityScopeId": file.scope,
                "contentHash": file.content_hash,
                "encodedSize": file.size,
                "expiresAt": expires_at,
            })),
        )
        .await?;
    let base = format!("/api/relay-v2/private-r2/uploads/{}", enc(&intent_id));
    let scope = format!("/scope/{}", enc(file.scope));
    let expected = format!("{base}{scope}");
    if admitted.upload.final_path != expected {
        return Err(CliError::Launch(
            "Hub returned a noncanonical attachment upload path".into(),
        ));
    }
    match admitted.upload.part_bytes {
        Some(part_bytes) if file.size > part_bytes => {
            upload_in_parts(hub, &file, &base, &scope, part_bytes).await?
        }
        _ => {
            http::put_bytes::<Value>(
                &with_route(hub_url, &expected),
                token,
                file.mime_type,
                file.content_hash,
                read_range(file.path, 0, file.size)?,
            )
            .await?;
        }
    }
    let committed: Value = hub
        .post(
            "/api/relay-v2/private-r2/blob-refs",
            Some(json!({
                "requestId": uuid::Uuid::new_v4().to_string(),
                "intentId": intent_id,
                "refId": file.ref_id,
                "ownerKind": file.owner_kind,
                "ownerId": file.owner_id,
                "visibilityScopeId": file.scope,
            })),
        )
        .await?;
    Ok(committed["refId"]
        .as_str()
        .filter(|v| !v.is_empty() && v.len() <= 300)
        .unwrap_or(file.ref_id)
        .to_string())
}

async fn upload_in_parts(
    hub: HubClient<'_>,
    file: &PrivateFile<'_>,
    base: &str,
    scope: &str,
    part_bytes: u64,
) -> Result<()> {
    let status: MultipartStatus = hub.post(&format!("{base}/multipart{scope}"), None).await?;
    if status.complete {
        return Ok(());
    }
    let parts = part_count(file.size, part_bytes);
    if status.part_bytes != part_bytes
        || status.part_count != parts
        || status.uploaded_parts > parts
    {
        return Err(CliError::Launch(
            "Hub returned an invalid multipart upload".into(),
        ));
    }
    for part in status.uploaded_parts + 1..=parts {
        let (offset, length) = part_range(file.size, part_bytes, part);
        let url = with_route(hub.url, &format!("{base}/multipart/parts/{part}{scope}"));
        let mut attempt = 1;
        loop {
            match http::put_bytes::<Value>(
                &url,
                hub.token,
                file.mime_type,
                file.content_hash,
                read_range(file.path, offset, length)?,
            )
            .await
            {
                Ok(_) => break,
                Err(error) if attempt < PART_ATTEMPTS && error.is_transient() => {
                    tokio::time::sleep(std::time::Duration::from_secs(1 << attempt)).await;
                    attempt += 1;
                }
                Err(error) => return Err(error),
            }
        }
    }
    hub.post::<Value>(&format!("{base}/multipart/complete{scope}"), None)
        .await?;
    Ok(())
}

#[cfg(test)]
#[path = "private_upload_tests.rs"]
mod tests;
