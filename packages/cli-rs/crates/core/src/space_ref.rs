//! Resolve `--space` arguments (Space UUID, route key, or web URL) to Space IDs.

use crate::error::{CliError, Result};
use crate::hub_client::HubClient;
use crate::protocol::{HubRoutes, SerializedSpace};
use crate::route_key;

pub async fn resolve_space_ref(hub_url: &str, token: &str, raw: &str) -> Result<String> {
    let reference = space_reference(raw);
    if looks_like_space_id(&reference) {
        return Ok(reference);
    }
    let spaces: Vec<SerializedSpace> = HubClient::new(hub_url, token)
        .get_field(HubRoutes::SPACES, "spaces")
        .await?;
    match_space(&reference, &spaces).ok_or_else(|| {
        CliError::Launch(format!(
            "`{raw}` is not a Space you can access; pass a Space id (see `xmatrix spaces`)"
        ))
    })
}

fn space_reference(raw: &str) -> String {
    let trimmed = raw.trim();
    match trimmed.split_once("/app/") {
        Some((_, rest)) => rest.split(['/', '?', '#']).next().unwrap_or("").to_string(),
        None => trimmed.to_string(),
    }
}

fn looks_like_space_id(value: &str) -> bool {
    value.len() == 36
        && value.char_indices().all(|(i, ch)| match i {
            8 | 13 | 18 | 23 => ch == '-',
            _ => ch.is_ascii_hexdigit(),
        })
}

fn match_space(reference: &str, spaces: &[SerializedSpace]) -> Option<String> {
    let wanted = reference.to_ascii_lowercase();
    let token = route_key::key_token(&wanted, 's');
    spaces
        .iter()
        .find(|s| {
            s.id.eq_ignore_ascii_case(&wanted)
                || space_route_key(s) == wanted
                || token.as_deref() == Some(route_key::entity_token('s', &s.id).as_str())
        })
        .map(|s| s.id.clone())
}

fn space_route_key(space: &SerializedSpace) -> String {
    let slug = route_key::slug(&space.name);
    let slug = if slug.is_empty() {
        "untitled"
    } else {
        slug.as_str()
    };
    format!("{slug}-{}", route_key::entity_token('s', &space.id))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn space(id: &str, name: &str) -> SerializedSpace {
        serde_json::from_value(serde_json::json!({
            "id": id, "name": name, "ownerId": "u", "members": [],
            "createdAt": "2026-01-01T00:00:00Z", "updatedAt": "2026-01-01T00:00:00Z",
        }))
        .unwrap()
    }

    #[test]
    fn space_ids_route_keys_and_link_resolution() {
        let target = "0b5c1d9e-7f3a-4c2b-9e1d-2a6f8c4b5e70";
        assert!(looks_like_space_id(target) && !looks_like_space_id("acme-team-so7livxfrfb"));
        let spaces = [
            space("11111111-1111-4111-8111-111111111111", "Other"),
            space(target, "Acme Team"),
        ];
        assert_eq!(space_route_key(&spaces[1]), "acme-team-so7livxfrfb");
        let link = space_reference("https://xmatrix.sh/app/acme-team-so7livxfrfb/channels/bugs-c1");
        for (query, want) in [
            ("acme-team-so7livxfrfb", Some(target)),
            ("old-name-so7livxfrfb", Some(target)),
            (link.as_str(), Some(target)),
            ("lambda-labs", None),
        ] {
            assert_eq!(match_space(query, &spaces).as_deref(), want);
        }
    }
}
