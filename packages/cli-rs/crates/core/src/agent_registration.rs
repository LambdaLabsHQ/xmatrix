//! Structured installation identity and Run-scoped launch evidence.
//! No field in these records selects an executable or grants local OS access.
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AgentRegistrationKey {
    pub owner_user_id: String,
    pub machine_id: String,
    pub harness: String,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SpaceAgentRegistrationKey {
    pub space_id: String,
    pub owner_user_id: String,
    pub machine_id: String,
    pub harness: String,
}

impl AgentRegistrationKey {
    pub fn validate(&self) -> Result<(), String> {
        identity(&self.owner_user_id)?;
        identity(&self.machine_id)?;
        let harness = &self.harness;
        if harness.is_empty()
            || harness.len() > 80
            || !harness.as_bytes()[0].is_ascii_lowercase()
            || harness == "custom"
            || !harness
                .bytes()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
        {
            return Err("Registration requires a canonical harness".into());
        }
        Ok(())
    }
}

impl SpaceAgentRegistrationKey {
    pub fn installation(&self) -> AgentRegistrationKey {
        AgentRegistrationKey {
            owner_user_id: self.owner_user_id.clone(),
            machine_id: self.machine_id.clone(),
            harness: self.harness.clone(),
        }
    }
    pub fn validate(&self) -> Result<(), String> {
        identity(&self.space_id)?;
        self.installation().validate()
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RegistrationLaunchResources {
    pub workspaces: Vec<String>,
    pub models: Vec<String>,
    /// Retired: secrets belong to the Space and a Run reads one when it needs
    /// it. The Hub still sends an empty list for daemons that require it.
    #[serde(default)]
    pub secrets: Vec<String>,
    pub capabilities: Vec<String>,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RegistrationLaunchBinding {
    pub schema_version: u32,
    pub key: SpaceAgentRegistrationKey,
    pub run_id: String,
    pub instance_id: String,
    pub allocation_id: String,
    pub authorization_digest: String,
    pub environment_version: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub runtime_model: Option<String>,
    pub resources: RegistrationLaunchResources,
}

impl RegistrationLaunchBinding {
    pub fn validate(&self) -> Result<(), String> {
        self.key.validate()?;
        if let Some(model) = &self.runtime_model {
            identity(model)?;
        }
        for value in [&self.run_id, &self.instance_id, &self.allocation_id] {
            identity(value)?;
        }
        if self.schema_version != 1
            || self.environment_version == 0
            || self.environment_version > 9_007_199_254_740_991
            || self.authorization_digest.len() != 64
            || !self
                .authorization_digest
                .bytes()
                .all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c))
            // No workspace reference means a private managed directory.
            || self.resources.workspaces.len() > 1
            || self.resources.models.len() > 1
            || self.resources.models.is_empty() != self.runtime_model.is_none()
        {
            return Err("Invalid registration launch authority".into());
        }
        for references in [
            &self.resources.workspaces,
            &self.resources.models,
            &self.resources.secrets,
            &self.resources.capabilities,
        ] {
            let mut seen = HashSet::new();
            if references.len() > 100 {
                return Err("Registration resource bound exceeded".into());
            }
            for reference in references {
                identity(reference)?;
                if reference.contains('*') || !seen.insert(reference) {
                    return Err("Invalid registration resource reference".into());
                }
            }
        }
        Ok(())
    }

    pub fn require_target(
        &self,
        machine_id: &str,
        space_id: &str,
        run_id: Option<&str>,
        instance_id: Option<&str>,
    ) -> Result<(), String> {
        self.validate()?;
        if self.key.machine_id != machine_id
            || self.key.space_id != space_id
            || run_id != Some(self.run_id.as_str())
            || instance_id != Some(self.instance_id.as_str())
        {
            return Err("Registration launch does not match this execution target".into());
        }
        Ok(())
    }
}

fn identity(value: &str) -> Result<(), String> {
    if value.is_empty()
        || value.trim() != value
        || value.len() > 300
        || value.chars().any(|c| c <= '\u{1f}' || c == '\u{7f}')
    {
        return Err("Invalid registration identity or resource reference".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn binding() -> serde_json::Value {
        json!({
            "schemaVersion": 1,
            "key": {"spaceId": "space", "ownerUserId": "owner", "machineId": "machine", "harness": "codex"},
            "runId": "run", "instanceId": "instance", "allocationId": "allocation",
            "authorizationDigest": "a".repeat(64), "environmentVersion": 1, "runtimeModel": "provider/model",
            "resources": {"workspaces": ["repo"], "models": ["model"], "secrets": [], "capabilities": []}
        })
    }

    #[test]
    fn launch_binding_validates_target_resources_versions_and_rejects_smuggled_fields() {
        let parsed: RegistrationLaunchBinding = serde_json::from_value(binding()).unwrap();
        let roundtrip: RegistrationLaunchBinding =
            serde_json::from_value(serde_json::to_value(&parsed).unwrap()).unwrap();
        roundtrip.validate().unwrap();
        parsed
            .require_target("machine", "space", Some("run"), Some("instance"))
            .unwrap();
        for (m, s, r, i) in [
            ("other", "space", Some("run"), Some("instance")),
            ("machine", "other", Some("run"), Some("instance")),
            ("machine", "space", Some("other"), Some("instance")),
            ("machine", "space", Some("run"), Some("other")),
            ("machine", "space", None, Some("instance")),
        ] {
            assert!(parsed.require_target(m, s, r, i).is_err());
        }

        for (workspaces, valid) in [(json!([]), true), (json!(["repo", "other"]), false)] {
            let mut v = binding();
            v["resources"]["workspaces"] = workspaces;
            assert_eq!(
                serde_json::from_value::<RegistrationLaunchBinding>(v)
                    .unwrap()
                    .validate()
                    .is_ok(),
                valid
            );
        }

        for smuggled in [
            "runtime",
            "env",
            "agentId",
            "profileId",
            "backend",
            "sandboxMode",
        ] {
            let mut v = binding();
            v[smuggled] = json!("injected");
            assert!(serde_json::from_value::<RegistrationLaunchBinding>(v).is_err());
        }
        let mut extra_key = binding();
        extra_key["key"]["configurationId"] = json!("extra");
        assert!(serde_json::from_value::<RegistrationLaunchBinding>(extra_key).is_err());

        for (field, invalid) in [
            ("schemaVersion", json!(2)),
            ("environmentVersion", json!(0)),
            ("authorizationDigest", json!("F".repeat(64))),
        ] {
            let mut v = binding();
            v[field] = invalid;
            assert!(
                serde_json::from_value::<RegistrationLaunchBinding>(v)
                    .unwrap()
                    .validate()
                    .is_err()
            );
        }
        let mut two_models = binding();
        two_models["resources"]["models"] = json!(["model", "other"]);
        assert!(
            serde_json::from_value::<RegistrationLaunchBinding>(two_models)
                .unwrap()
                .validate()
                .is_err()
        );
    }
}
