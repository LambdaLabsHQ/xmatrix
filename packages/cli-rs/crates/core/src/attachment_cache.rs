use std::path::{Path, PathBuf};

use crate::config::{stage_and_replace_atomically, unix_now_secs};
use crate::hex::sha256_hex;
use crate::protocol::ChannelAttachment;

pub fn attachment_cache_dir() -> PathBuf {
    attachment_cache_dir_at(&crate::config::config_dir())
}

pub(crate) fn attachment_cache_dir_at(profile_state_root: &Path) -> PathBuf {
    profile_state_root.join("attachment-cache")
}

pub fn cache_stem_for_url(url: &str) -> String {
    let key = match reqwest::Url::parse(url) {
        Ok(parsed) if parsed.path().contains("/attachments/") => parsed.path().to_string(),
        Ok(parsed) => parsed.as_str().to_string(),
        Err(_) => url.to_string(),
    };
    sha256_hex(key.as_bytes())
}

pub fn cache_stem_for_identity(
    channel_id: &str,
    message_id: &str,
    attachment_id: &str,
    size: u64,
) -> String {
    sha256_hex(format!("identity\0{channel_id}\0{message_id}\0{attachment_id}\0{size}").as_bytes())
}

pub(crate) fn cache_stem_for_bytes(bytes: &[u8]) -> String {
    sha256_hex(bytes)
}

pub fn cached_attachment_path(stem: &str) -> PathBuf {
    attachment_cache_dir().join(stem)
}

pub(crate) fn read_cached_attachment(stem: &str, expected_size: Option<u64>) -> Option<Vec<u8>> {
    let bytes = std::fs::read(cached_attachment_path(stem)).ok()?;
    (!bytes.is_empty() && expected_size.is_none_or(|s| bytes.len() as u64 == s)).then_some(bytes)
}

pub(crate) const REFUSED_ATTACHMENT_TTL_SECS: u64 = 60 * 60;

fn refused_marker_path(dir: &Path, stem: &str) -> PathBuf {
    dir.join(format!("{stem}.refused"))
}

pub(crate) fn attachment_recently_refused(stem: &str) -> bool {
    attachment_refused_within(&attachment_cache_dir(), stem, unix_now_secs())
}

pub(crate) fn remember_refused_attachment(stem: &str) -> std::io::Result<()> {
    remember_refused_attachment_at(&attachment_cache_dir(), stem, unix_now_secs())
}

fn attachment_refused_within(dir: &Path, stem: &str, now_secs: u64) -> bool {
    std::fs::read_to_string(refused_marker_path(dir, stem))
        .ok()
        .and_then(|t| t.trim().parse::<u64>().ok())
        .is_some_and(|at| now_secs.saturating_sub(at) < REFUSED_ATTACHMENT_TTL_SECS)
}

fn remember_refused_attachment_at(dir: &Path, stem: &str, now_secs: u64) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    std::fs::write(refused_marker_path(dir, stem), now_secs.to_string())
}

pub fn write_cached_attachment(stem: &str, bytes: &[u8]) -> std::io::Result<PathBuf> {
    if bytes.is_empty() {
        return Err(std::io::Error::new(
            std::io::ErrorKind::InvalidInput,
            "cached attachment body is empty",
        ));
    }
    std::fs::create_dir_all(attachment_cache_dir())?;
    let destination = cached_attachment_path(stem);
    stage_and_replace_atomically(&destination, |tmp| std::fs::write(tmp, bytes))?;
    Ok(destination)
}

pub fn cache_stem_for_attachment(attachment: &ChannelAttachment, bytes: Option<&[u8]>) -> String {
    use crate::hub_client::non_empty;
    if let (Some(cid), Some(mid)) = (
        non_empty(attachment.channel_id.as_deref()),
        non_empty(attachment.message_id.as_deref()),
    ) && !attachment.id.trim().is_empty()
        && attachment.size > 0
    {
        return cache_stem_for_identity(cid, mid, attachment.id.trim(), attachment.size);
    }
    if let Some(url) = attachment
        .url
        .as_deref()
        .map(str::trim)
        .filter(|v| v.starts_with("http://") || v.starts_with("https://"))
    {
        return cache_stem_for_url(url);
    }
    cache_stem_for_bytes(bytes.unwrap_or(attachment.data_url.as_bytes()))
}

pub fn read_cached_attachment_bytes(attachment: &ChannelAttachment) -> Option<Vec<u8>> {
    let stem = cache_stem_for_attachment(attachment, None);
    read_cached_attachment(&stem, (attachment.size > 0).then_some(attachment.size))
}

pub fn store_cached_attachment_bytes(
    attachment: &ChannelAttachment,
    bytes: &[u8],
) -> std::io::Result<PathBuf> {
    write_cached_attachment(&cache_stem_for_attachment(attachment, Some(bytes)), bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cache_stems_identity_sizes_and_refusal_ttl() {
        assert_eq!(
            cache_stem_for_url(
                "https://xmatrix.sh/api/xmatrix/channels/ch-1/attachments/att-1?token=one"
            ),
            cache_stem_for_url(
                "https://xmatrix.sh/api/xmatrix/channels/ch-1/attachments/att-1?token=two"
            ),
        );
        let first = cache_stem_for_identity("ch", "msg", "att", 12);
        let second = cache_stem_for_identity("ch", "msg", "att", 13);
        assert!(first != second && first.len() == 64);

        let dir = xmatrix_test_support::TempDir::new("refused-att");
        assert!(!attachment_refused_within(&dir, &first, 1_000));
        remember_refused_attachment_at(&dir, &first, 1_000).unwrap();
        assert!(attachment_refused_within(&dir, &first, 1_000));
        assert!(attachment_refused_within(
            &dir,
            &first,
            1_000 + REFUSED_ATTACHMENT_TTL_SECS - 1
        ));
        assert!(!attachment_refused_within(
            &dir,
            &first,
            1_000 + REFUSED_ATTACHMENT_TTL_SECS
        ));
        assert!(!attachment_refused_within(
            &dir,
            &cache_stem_for_identity("ch", "msg", "other", 12),
            1_000
        ));
    }
}
