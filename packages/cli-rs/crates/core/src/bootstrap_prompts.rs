//! Official prompt transport, independent of tasks and registration instructions.
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const ENV: &str = "XMATRIX_HUB_BOOTSTRAP_PROMPTS";
const MAX_BYTES: usize = 32 * 1024;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BootstrapPrompts {
    pub schema_version: u32,
    pub bootstrap: String,
    pub channel_contract: String,
    pub channel_turn: String,
    pub goal_command: String,
    pub space_rules: String,
    pub connected_apps: String,
    pub working_mode_autonomous: String,
    pub working_mode_cautious: String,
    /// Further official texts the runtime looks up by name (`official_text`).
    /// The Hub sends them only to a daemon that declared
    /// `bootstrap_prompt_texts_v1`, so a new text needs no schema change and
    /// no CLI release; a name the Hub does not send uses the compiled copy.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub texts: BTreeMap<String, String>,
}

/// The compiled copy of every named official text, in the file the Hub reads
/// it from (`packages/hub/src/agent-bootstrap.ts`).
const COMPILED_TEXTS: &[(&str, &str)] = &[
    (
        "session-recovery",
        include_str!("../prompts/session-recovery.md"),
    ),
    (
        "session-recovery-input",
        include_str!("../prompts/session-recovery-input.md"),
    ),
    (
        "session-recovery-reborn",
        include_str!("../prompts/session-recovery-reborn.md"),
    ),
    (
        "session-recovery-quiet",
        include_str!("../prompts/session-recovery-quiet.md"),
    ),
    ("reply-marker", include_str!("../prompts/reply-marker.md")),
    (
        "question-marker",
        include_str!("../prompts/question-marker.md"),
    ),
    (
        "reply-marker-turn",
        include_str!("../prompts/reply-marker-turn.md"),
    ),
    (
        "channel-contract-marked",
        include_str!("../prompts/channel-contract-marked.md"),
    ),
    (
        "channel-turn-marked",
        include_str!("../prompts/channel-turn-marked.md"),
    ),
];

/// The official text `name`, as the Hub delivered it for this Run, else its
/// compiled copy. Panics on a name with no compiled copy: that is a CLI bug,
/// never input.
pub fn official_text(name: &str) -> String {
    BootstrapPrompts::from_env().named_text(name)
}

impl Default for BootstrapPrompts {
    fn default() -> Self {
        Self {
            schema_version: 1,
            bootstrap: include_str!("../prompts/bootstrap.md").into(),
            channel_contract: include_str!("../prompts/channel-contract.md").into(),
            channel_turn: include_str!("../prompts/channel-turn.md").into(),
            goal_command: include_str!("../prompts/goal-command.md").into(),
            space_rules: include_str!("../prompts/space-rules.md").into(),
            connected_apps: include_str!("../prompts/connected-apps.md").into(),
            working_mode_autonomous: include_str!("../prompts/working-mode-autonomous.md").into(),
            working_mode_cautious: include_str!("../prompts/working-mode-cautious.md").into(),
            texts: BTreeMap::new(),
        }
    }
}

impl BootstrapPrompts {
    pub fn named_text(&self, name: &str) -> String {
        if let Some(text) = self.texts.get(name) {
            return text.clone();
        }
        COMPILED_TEXTS
            .iter()
            .find(|(key, _)| *key == name)
            .map(|(_, text)| (*text).to_string())
            .unwrap_or_else(|| panic!("no official text named `{name}`"))
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.schema_version != 1 {
            return Err(format!(
                "unsupported Hub bootstrap schema {}",
                self.schema_version
            ));
        }
        let fields = [
            &self.bootstrap,
            &self.channel_contract,
            &self.channel_turn,
            &self.goal_command,
            &self.space_rules,
            &self.connected_apps,
            &self.working_mode_autonomous,
            &self.working_mode_cautious,
        ];
        if fields
            .into_iter()
            .chain(self.texts.values())
            .any(|text| text.trim().is_empty() || text.contains('\0'))
        {
            return Err("Hub bootstrap text must be nonempty and contain no NUL".into());
        }
        if serde_json::to_vec(self)
            .map_err(|err| err.to_string())?
            .len()
            > MAX_BYTES
        {
            return Err("Hub bootstrap exceeds 32 KiB".into());
        }
        Ok(())
    }

    pub fn from_json(json: &str) -> Result<Self, String> {
        if json.len() > MAX_BYTES {
            return Err("Hub bootstrap exceeds 32 KiB".into());
        }
        let prompts: Self = serde_json::from_str(json).map_err(|err| err.to_string())?;
        prompts.validate()?;
        Ok(prompts)
    }

    /// Absence is old-Hub compatibility. Invalid supplied data never falls back.
    pub(crate) fn from_env() -> Self {
        match crate::run_env::var(ENV) {
            Ok(json) => Self::from_json(&json).unwrap_or_else(|err| panic!("{ENV}: {err}")),
            Err(std::env::VarError::NotPresent) => Self::default(),
            Err(err) => panic!("{ENV}: {err}"),
        }
    }
}
