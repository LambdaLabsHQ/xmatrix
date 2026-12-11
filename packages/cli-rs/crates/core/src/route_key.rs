//! The web's route keys, read the way `channel-links.ts` writes them: a slug of
//! the name, then `<prefix><up to 10 base36 digits of the id>` (`s` for a
//! Space, `c` for a Channel link). The token survives a rename, so a pasted
//! link resolves by it.

const TRUSTED_SHARE_HOSTS: &[&str] = &[
    "xmatrix.page",
    "www.xmatrix.page",
    "beta.xmatrix.page",
    "xmatrix.sh",
    "www.xmatrix.sh",
    "beta.xmatrix.sh",
    "localhost",
    "127.0.0.1",
];

fn is_trusted_share_authority(authority: &str) -> bool {
    let host_port = authority.rsplit('@').next().unwrap_or(authority);
    let host = host_port
        .strip_prefix('[')
        .and_then(|rest| rest.split(']').next())
        .unwrap_or_else(|| host_port.split(':').next().unwrap_or(host_port))
        .to_ascii_lowercase();
    TRUSTED_SHARE_HOSTS.contains(&host.as_str())
}

/// Extracts the trailing 12-character lowercase base36 `publicId` from a single-segment
/// unified share link (`/p/<seg>` or `/f/<seg>`), whether given as a trusted xMatrix URL
/// or relative path. Rejects untrusted external hosts, legacy two-segment paths, and UUIDs.
pub fn share_short_id(raw: &str, prefix: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let without_query_or_hash = trimmed.split(['?', '#']).next().unwrap_or_default();
    let path = if let Some((scheme, rest)) = without_query_or_hash.split_once("://") {
        let scheme = scheme.to_ascii_lowercase();
        if scheme != "https" && scheme != "http" {
            return None;
        }
        let slash = rest.find('/')?;
        let authority = &rest[..slash];
        if !is_trusted_share_authority(authority) {
            return None;
        }
        &rest[slash..]
    } else if without_query_or_hash.starts_with('/') {
        without_query_or_hash
    } else {
        return None;
    };
    let mut segments = path.split('/').filter(|part| !part.is_empty());
    let first = segments.next()?;
    let second = segments.next()?;
    if first != prefix || segments.next().is_some() {
        return None;
    }
    let decoded = urlencoding::decode(second).ok()?.into_owned();
    let normalized = decoded.trim().to_ascii_lowercase();
    if normalized.is_empty() || is_uuid_shape(&normalized) {
        return None;
    }
    if is_public_share_id(&normalized) {
        return Some(normalized);
    }
    let (slug, id) = normalized.rsplit_once('-')?;
    if slug.is_empty() || !is_public_share_id(id) {
        return None;
    }
    Some(id.to_string())
}

fn is_public_share_id(value: &str) -> bool {
    value.len() == 12
        && value
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())
}

fn is_uuid_shape(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 36 {
        return false;
    }
    bytes.iter().enumerate().all(|(idx, &byte)| match idx {
        8 | 13 | 18 | 23 => byte == b'-',
        _ => byte.is_ascii_hexdigit(),
    })
}

/// The last path segment of a pasted link or key, without query or fragment.
pub fn last_segment(raw: &str) -> Option<String> {
    let path = raw.trim().split(['?', '#']).next().unwrap_or_default();
    let segment = path.trim_end_matches('/').rsplit('/').next()?;
    urlencoding::decode(segment)
        .ok()
        .map(|decoded| decoded.into_owned())
}

/// `<prefix><base36 id>`, cut to 10 digits, as the web mints it.
pub fn entity_token(prefix: char, id: &str) -> String {
    let compact: String = id
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect::<String>()
        .to_ascii_lowercase();
    if compact.is_empty() {
        return format!("{prefix}unknown");
    }
    let digits = u128::from_str_radix(&compact, 16).map_or(compact, base36);
    format!("{prefix}{}", &digits[..digits.len().min(10)])
}

/// The trailing `<prefix><token>` of a route key, lowercased.
pub fn key_token(key: &str, prefix: char) -> Option<String> {
    let token = key.rsplit('-').next()?.to_ascii_lowercase();
    (token.starts_with(prefix)
        && (9..=13).contains(&token.len())
        && token.bytes().all(|byte| byte.is_ascii_alphanumeric()))
    .then_some(token)
}

/// Lowercase ASCII words joined by single dashes; empty when there are none.
pub fn slug(value: &str) -> String {
    let mut slug = String::new();
    for ch in value.chars().flat_map(char::to_lowercase) {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch);
        } else if !slug.is_empty() && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    slug.trim_end_matches('-').to_string()
}

fn base36(mut value: u128) -> String {
    let mut digits = Vec::new();
    loop {
        digits.push(std::char::from_digit((value % 36) as u32, 36).unwrap_or('0'));
        value /= 36;
        if value == 0 {
            break;
        }
    }
    digits.into_iter().rev().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_match_the_web() {
        assert_eq!(
            entity_token('s', "0b5c1d9e-7f3a-4c2b-9e1d-2a6f8c4b5e70"),
            "so7livxfrfb"
        );
        assert_eq!(
            entity_token('c', "3971448a-1c8d-40b2-8d94-9a98d67af4b9"),
            "c3efck6xm5n"
        );
        assert_eq!(entity_token('c', "--"), "cunknown");
    }

    #[test]
    fn a_key_yields_its_token_and_segment() {
        assert_eq!(
            key_token("Acme-Team-So7livxfrfb", 's').as_deref(),
            Some("so7livxfrfb")
        );
        assert_eq!(key_token("lambda-labs", 's'), None);
        assert_eq!(
            last_segment("https://xmatrix.sh/app/x/channels/a%20b-c1/?view=1#m").as_deref(),
            Some("a b-c1")
        );
        assert_eq!(slug("  #Hello, World!! "), "hello-world");
    }

    #[test]
    fn parses_unified_share_short_ids() {
        assert_eq!(
            share_short_id("https://xmatrix.page/f/a1b2c3d4e5f6#doc:m1", "f").as_deref(),
            Some("a1b2c3d4e5f6")
        );
        assert_eq!(
            share_short_id("https://xmatrix.page/f/launch-log-A1B2C3D4E5F6?preview=1", "f").as_deref(),
            Some("a1b2c3d4e5f6")
        );
        assert_eq!(
            share_short_id("/p/agent-setup-k8x4m2n9q7p2#section:intro", "p").as_deref(),
            Some("k8x4m2n9q7p2")
        );
        // Reject untrusted external hosts, legacy 2-segment paths, mismatched prefixes, and UUIDs.
        assert_eq!(share_short_id("https://example.org/p/a1b2c3d4e5f6", "p"), None);
        assert_eq!(share_short_id("https://example.org/f/a1b2c3d4e5f6", "f"), None);
        assert_eq!(
            share_short_id("https://xmatrix.page/p/a1b2c3d4e5f6/?preview=1", "p").as_deref(),
            Some("a1b2c3d4e5f6")
        );
        assert_eq!(share_short_id("https://xmatrix.page/p/space/page", "p"), None);
        assert_eq!(share_short_id("https://xmatrix.page/p/a1b2c3d4e5f6", "f"), None);
        assert_eq!(
            share_short_id("https://xmatrix.page/p/11111111-2222-3333-4444-555555555555", "p"),
            None
        );
    }
}
