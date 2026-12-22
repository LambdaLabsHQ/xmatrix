//! Streaming attachment/page-media download cache with size & SHA-256 verification.

use std::future::Future;
use std::io::Write;
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};

use crate::attachment_cache::{
    attachment_cache_dir, attachment_recently_refused, cached_attachment_path,
    remember_refused_attachment,
};
use crate::config::{replace_file_atomically, stage_and_replace_atomically, unique_temporary_path};
use crate::error::{CliError, Result};
use crate::hex::lowercase_hex;
use crate::http;

pub const MEDIA_FETCH_CONCURRENCY: usize = 8;

pub enum LocalCopy<'a> {
    Named {
        prefix: &'a str,
        id: &'a str,
        name: &'a str,
    },
    At(PathBuf),
}

pub struct CachedMedia<'a> {
    pub stem: String,
    pub expected_size: Option<u64>,
    pub content_hash: Option<&'a str>,
    pub mime_type: &'a str,
    pub copy: LocalCopy<'a>,
}

impl CachedMedia<'_> {
    pub async fn fetch<F, S>(&self, send: S) -> Result<PathBuf>
    where
        S: FnOnce() -> F,
        F: Future<Output = Result<reqwest::Response>>,
    {
        if self.expected_size == Some(0) {
            return Err(CliError::Http("Media is empty".into()));
        }
        let cached = cached_attachment_path(&self.stem);
        if cached_body_is_whole(&cached, self.expected_size) {
            return self.write_copy(self.mime_type, &cached);
        }
        if attachment_recently_refused(&self.stem) {
            return Err(CliError::Http(
                "Media was refused recently; not requesting it again yet".into(),
            ));
        }
        let response = send().await?;
        if matches!(
            response.status(),
            reqwest::StatusCode::FORBIDDEN | reqwest::StatusCode::NOT_FOUND
        ) {
            let _ = remember_refused_attachment(&self.stem);
        }
        let response = http::require_success(response).await?;
        if self
            .expected_size
            .is_some_and(|s| response.content_length().is_some_and(|l| l != s))
        {
            return Err(CliError::Http(
                "Media length does not match authority".into(),
            ));
        }
        let mime_type = http::response_mime_type(&response)
            .map(str::to_string)
            .unwrap_or_else(|| self.mime_type.to_string());
        let kind = |m: &str| m.split('/').next().unwrap_or("").to_ascii_lowercase();
        if !mime_type.eq_ignore_ascii_case(self.mime_type)
            && !self.mime_type.is_empty()
            && kind(&mime_type) != kind(self.mime_type)
        {
            return Err(CliError::Http(format!(
                "Media type {mime_type} is not the {} the authority stated",
                self.mime_type
            )));
        }
        self.stream_into_cache(response, &cached).await?;
        self.write_copy(&mime_type, &cached)
    }

    async fn stream_into_cache(
        &self,
        mut response: reqwest::Response,
        cached: &Path,
    ) -> Result<()> {
        std::fs::create_dir_all(attachment_cache_dir())?;
        let temporary = unique_temporary_path(cached);
        let result = async {
            let mut file = std::io::BufWriter::new(std::fs::File::create(&temporary)?);
            let (mut hasher, mut received) = (Sha256::new(), 0u64);
            while let Some(chunk) = response
                .chunk()
                .await
                .map_err(|err| CliError::Http(format!("media body read failed: {err}")))?
            {
                received += chunk.len() as u64;
                if self.expected_size.is_some_and(|s| received > s) {
                    return Err(CliError::Http(
                        "Media body length does not match authority".into(),
                    ));
                }
                hasher.update(&chunk);
                file.write_all(&chunk)?;
            }
            file.flush()?;
            if received == 0 || self.expected_size.is_some_and(|s| received != s) {
                return Err(CliError::Http(
                    "Media body length does not match authority".into(),
                ));
            }
            if self
                .content_hash
                .is_some_and(|h| lowercase_hex(&hasher.finalize()) != h)
            {
                return Err(CliError::Http(
                    "Media body does not match its content hash".into(),
                ));
            }
            replace_file_atomically(&temporary, cached)?;
            Ok(())
        }
        .await;
        if result.is_err() {
            let _ = std::fs::remove_file(&temporary);
        }
        result
    }

    fn write_copy(&self, mime_type: &str, cached: &Path) -> Result<PathBuf> {
        let path = match &self.copy {
            LocalCopy::At(path) => path.clone(),
            LocalCopy::Named { prefix, id, name } => {
                let safe: String = Path::new(name)
                    .file_stem()
                    .and_then(|v| v.to_str())
                    .unwrap_or("attachment")
                    .chars()
                    .map(|c| {
                        if c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.') {
                            c
                        } else {
                            '-'
                        }
                    })
                    .collect();
                attachment_cache_dir().join(format!(
                    "{prefix}-{}-{safe}.{}",
                    &id[..id.len().min(12)],
                    crate::media_types::media_extension(mime_type, name),
                ))
            }
        };
        if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
            std::fs::create_dir_all(parent)?;
        }
        if path != cached {
            stage_and_replace_atomically(&path, |tmp| std::fs::copy(cached, tmp).map(|_| ()))?;
        }
        Ok(path)
    }
}

fn cached_body_is_whole(path: &Path, expected_size: Option<u64>) -> bool {
    std::fs::metadata(path)
        .is_ok_and(|m| m.is_file() && m.len() > 0 && expected_size.is_none_or(|s| m.len() == s))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_cached_body_is_reused_only_at_the_stated_size() {
        let path = std::env::temp_dir().join(format!("xmatrix-media-cache-{}", std::process::id()));
        std::fs::write(&path, b"body").unwrap();
        assert!(cached_body_is_whole(&path, Some(4)));
        assert!(cached_body_is_whole(&path, None));
        assert!(!cached_body_is_whole(&path, Some(5)));
        let _ = std::fs::remove_file(&path);
        assert!(!cached_body_is_whole(&path, None));
    }
}
