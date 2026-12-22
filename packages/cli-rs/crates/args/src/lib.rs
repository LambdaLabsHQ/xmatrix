use std::path::PathBuf;

use clap::{Parser, Subcommand, ValueEnum};
mod harness;
pub use harness::{HarnessApplyAction, HarnessAutoUpdateState, HarnessCommand, HarnessTargetArgs};

#[derive(Parser)]
#[command(
    name = "xmatrix",
    about = "xMatrix CLI — AI cross-ecosystem communication",
    after_help = "More commands are defined by the Hub: run `xmatrix commands` to list them."
)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Option<Commands>,
    /// Hub URL override for a custom deployment
    #[arg(long, env = "XMATRIX_HUB_URL", global = true)]
    pub hub_url: Option<String>,
    /// Auth token override
    #[arg(long, env = "XMATRIX_TOKEN")]
    pub token: Option<String>,
}

#[derive(Subcommand)]
pub enum SetupCommand {
    /// Install the daemon startup entry (launchd on macOS, systemd --user on
    /// Linux) for one binary and start it now
    Daemon {
        /// Daemon binary to register; defaults to this executable
        #[arg(long)]
        binary: Option<PathBuf>,
    },
    /// Copy this binary (or another seed) into the user's bin directory,
    /// prove the copy runs, and optionally register the daemon from it
    Install {
        /// Seed binary to copy; defaults to this executable
        #[arg(long)]
        from: Option<PathBuf>,
        /// Directory to install into; defaults to ~/.local/bin
        #[arg(long)]
        into: Option<PathBuf>,
        /// Also register and start the daemon from the installed copy
        #[arg(long)]
        daemon: bool,
        /// Print the result as one JSON line
        #[arg(long)]
        json: bool,
    },
    /// Remove the daemon startup entry (launchd, systemd --user, or Windows
    /// Scheduled Task and HKCU Run fallback) and stop the managed daemon
    Uninstall,
}

#[derive(Subcommand)]
pub enum SessionCommand {
    /// Save a session read from stdin as JSON (`{token, refreshToken, user,
    /// hubUrl, relayUrl}`) and hot-reload it into the running daemon
    Import {
        /// Read the session JSON from stdin (required: tokens never go on
        /// the command line)
        #[arg(long)]
        stdin: bool,
        /// Print the result as one JSON line
        #[arg(long)]
        json: bool,
    },
    /// Print the selected profile, its saved session without tokens, and
    /// the machine id
    Show {
        /// Print as JSON
        #[arg(long)]
        json: bool,
        /// Include the access token (for a local client that owns the store)
        #[arg(long)]
        with_token: bool,
    },
}

#[derive(Copy, Clone, Debug, Eq, PartialEq, ValueEnum)]
pub enum SecretAccessArg {
    /// Any live Agent Run in the Space reads it when it asks.
    Auto,
    /// A Space admin approves each Run on a card in its Channel.
    Ask,
}

impl SecretAccessArg {
    pub fn as_str(self) -> &'static str {
        match self {
            SecretAccessArg::Auto => "auto",
            SecretAccessArg::Ask => "ask",
        }
    }
}

#[derive(Subcommand)]
pub enum Commands {
    /// Authenticate with xMatrix
    Login {
        /// Name this Machine before starting its daemon; required for a new headless login.
        #[arg(long, env = "XMATRIX_MACHINE_NAME")]
        machine_name: Option<String>,
        /// Connect this machine with the setup command copied from xMatrix: approve the
        /// terminal on that page; the machine is named after its hostname unless named already.
        #[arg(long, env = "XMATRIX_CONNECT", value_name = "SETUP_ID")]
        connect: Option<String>,
    },
    /// Remove stored credentials for the selected Hub
    Logout {
        /// Remove every stored Hub session
        #[arg(long)]
        all: bool,
    },
    /// Hand a Hub session to the local credential store, or read the
    /// resolved local context (used by the Desktop App)
    Session {
        #[command(subcommand)]
        command: SessionCommand,
    },
    /// Show current user
    Whoami,
    /// Star xMatrix on GitHub; only a person at a terminal can, never an Agent run
    Star,
    /// Inspect billing, or issue Pro codes as an operator; never purchases
    Billing {
        #[command(subcommand)]
        command: BillingCommand,
    },
    /// Answer a Git credential request for this run's repository.
    ///
    /// Git invokes this; it is not meant to be run by hand. Git writes the
    /// request on stdin and reads the answer from stdout.
    #[command(name = "git-credential", hide = true)]
    GitCredential {
        /// `get`, `store`, or `erase`, as passed by Git.
        operation: String,
    },
    /// Check Hub connectivity
    Status,
    /// Read invocation diagnostics without restarting or sending a message
    Diagnose {
        /// Channel URL/ID, or a Run ID beginning with run:
        target: String,
        /// Interpret a non-prefixed ID as a Run ID
        #[arg(long)]
        run: bool,
        /// Number of recent messages to inspect for a Channel
        #[arg(long, default_value_t = 20, value_parser = clap::value_parser!(u16).range(1..=100))]
        limit: u16,
        /// Inspect one exact source message instead of a recent window
        #[arg(long, conflicts_with = "run")]
        message: Option<String>,
        /// Read one sent message's commit receipt instead of invocation progress
        #[arg(long, conflicts_with_all = ["run", "message"])]
        receipt: Option<String>,
        /// List decision records, or read one exact record; requires --message
        #[arg(long, num_args = 0..=1, default_missing_value = "", requires = "message", conflicts_with_all = ["run", "receipt"])]
        decision_evidence: Option<String>,
        /// Print a safe, structured diagnostic report
        #[arg(long)]
        json: bool,
    },
    /// Update this xMatrix CLI binary from the latest release of its channel
    Update {
        /// Release metadata URL (default: the dev feed for a beta, the stable feed otherwise)
        #[arg(long, env = "XMATRIX_RELEASE_API_URL")]
        release_api_url: Option<String>,
        /// Reinstall when the latest release is this binary's own version
        #[arg(long)]
        force: bool,
    },
    /// Internal: hand this agent run to this CLI's version. The daemon starts
    /// it when a run it hosts is behind; it is not for Agents or people.
    #[command(name = "update-self", hide = true)]
    UpdateSelf,
    /// Register this machine's daemon with the login-session manager
    Setup {
        /// Choose the Machine name before starting a daemon for the signed-in owner.
        #[arg(long, global = true, env = "XMATRIX_MACHINE_NAME")]
        machine_name: Option<String>,
        #[command(subcommand)]
        command: SetupCommand,
    },
    /// List live Agent Instances; each Machine's harnesses are in `xmatrix agent list`
    #[command(alias = "ls")]
    List {
        /// Emit machine-readable JSON with narrow fields including provider quota
        #[arg(long)]
        json: bool,
    },
    /// List each Machine's Agents (harness, online, quota) and manage them in a Space
    Agent {
        #[command(subcommand)]
        command: AgentCommand,
    },
    /// List workspace channels, most recently active first; `--find <words>` finds a conversation by title and summary
    Channels {
        /// Filter by space ID
        #[arg(long)]
        space: Option<String>,
        /// Only an open project's intake: conversations its participants started
        #[arg(long)]
        intake: bool,
        /// Find a conversation: keep those whose title, topic or summary holds every word, and show each summary. One request, however many conversations there are; never read each one's history to search
        #[arg(long, value_name = "WORDS")]
        find: Option<String>,
    },
    /// List spaces
    Spaces,
    /// Create or manage spaces
    Space {
        #[command(subcommand)]
        command: SpaceCommand,
    },
    /// Inspect or rename this Machine; every Machine's Agents are in `xmatrix agent list`
    Machine {
        #[command(subcommand)]
        command: MachineCommand,
    },
    /// Inspect, install, update or configure harnesses on a Machine
    Harness {
        #[command(subcommand)]
        command: HarnessCommand,
    },
    /// Register or list local directories as workspaces
    Workspace {
        #[command(subcommand)]
        command: WorkspaceCommand,
    },
    /// Run or inspect the local machine daemon for chat-launched workspace tasks
    Daemon {
        #[command(subcommand)]
        command: Option<DaemonCommand>,
    },
    /// Request privileged local-daemon command execution
    Request {
        #[command(subcommand)]
        command: RequestCommand,
    },
    /// Manage your Hub secret catalog
    #[command(alias = "secrets")]
    Secret {
        #[command(subcommand)]
        command: SecretCommand,
    },
    /// Connected apps (connectors) of this Space
    Connector {
        #[command(subcommand)]
        command: ConnectorCliCommand,
    },
    /// Check out a repository worktree for this Agent Run to work in
    Repo {
        #[command(subcommand)]
        command: RepoCliCommand,
    },
    /// Inspect the goal this agent run keeps working toward
    Goal {
        #[command(subcommand)]
        command: GoalCliCommand,
    },
    /// Create, inspect, or subscribe to channels
    Channel {
        #[command(subcommand)]
        command: ChannelCommand,
    },
    /// Work with channel attachments
    Attachment {
        #[command(subcommand)]
        command: AttachmentCommand,
    },
    /// Migrate data from another collaboration tool
    Migrate {
        #[command(subcommand)]
        command: MigrateCommand,
    },
    /// Show or set config
    ///
    /// Local privacy switches: `quotaProbes on|off` (every provider quota
    /// probe), `telemetry on|off`, and `quotaAccess <harness> on|off`: allow
    /// xMatrix to read a harness's local sign-in on this computer to show its
    /// quota, for a harness with no official quota interface (Cursor, and
    /// OpenCode before 2.2.0).
    Config {
        /// Key to show or set
        key: Option<String>,
        /// Value to set (for `quotaAccess`: the harness)
        value: Option<String>,
        /// For `quotaAccess <harness>`: on or off
        setting: Option<String>,
    },
    /// memory-fabric: generic channel annotations primitive (raw Hub API)
    Annotation {
        #[command(subcommand)]
        command: AnnotationCommand,
    },
    /// Ask to read a Channel or Space outside this Agent Run's own Space, and
    /// let its owner approve, deny, or revoke that read-only grant
    Access {
        #[command(subcommand)]
        command: AccessCommand,
    },
    /// Pages: the Space's living documents (read, edit content, link to this conversation)
    Page {
        #[command(subcommand)]
        command: PageCommand,
    },
    /// Unified blocks: list, read, place, move, unplace, edit, and transfer-home across containers
    Block {
        #[command(subcommand)]
        command: BlockCommand,
    },
    /// Run an external command (passthrough)
    #[command(external_subcommand)]
    External(Vec<String>),
}

#[derive(Subcommand, Debug)]
pub enum BillingCommand {
    /// Inspect Space Pro billing
    Space {
        #[command(subcommand)]
        command: SpaceBillingCommand,
    },
    /// Open the billing page; does not create a checkout or trial
    Open,
    /// Complimentary Pro codes (platform admins and the Agent Runs they own)
    Grant {
        #[command(subcommand)]
        command: BillingGrantCommand,
    },
    /// The operator's own email addresses, which campaigns skip and grants refuse
    Internal {
        #[command(subcommand)]
        command: BillingInternalCommand,
    },
    /// Operator email campaigns (platform admins and the Agent Runs they own)
    Campaign {
        #[command(subcommand)]
        command: BillingCampaignCommand,
    },
}

#[derive(Subcommand, Debug)]
pub enum BillingInternalCommand {
    /// List the listed internal addresses
    List,
    /// Add an internal address
    Add { email: String },
    /// Remove an internal address
    Remove { email: String },
}

#[derive(Subcommand, Debug)]
pub enum BillingCampaignCommand {
    /// Send one batch (at most 50 people, by user id) of a campaign
    Send {
        /// Campaign id, for example feedback-pro-2026-11
        campaign: String,
        /// Comma-separated user ids; never email addresses
        #[arg(long, value_delimiter = ',', required = true)]
        users: Vec<String>,
        /// Report who would be mailed without sending or claiming anyone
        #[arg(long)]
        dry_run: bool,
    },
}

#[derive(Subcommand, Debug)]
pub enum BillingGrantCommand {
    /// Find who sent feedback: their user id, the Spaces they own, and any grant they already got
    Candidate {
        /// The email the feedback came from
        #[arg(long, conflicts_with_all = ["handle", "user"])]
        email: Option<String>,
        /// The xMatrix username named in a GitHub issue
        #[arg(long, conflicts_with = "user")]
        handle: Option<String>,
        /// A user id
        #[arg(long)]
        user: Option<String>,
    },
    /// Email a one-time Pro code to the recipient's registered address
    Issue {
        /// The recipient's xMatrix user id
        #[arg(long, conflicts_with = "email", required_unless_present = "email")]
        user: Option<String>,
        /// The recipient's registered email
        #[arg(long)]
        email: Option<String>,
        /// Replace a missing code and email the new one (invalidates the old code)
        #[arg(long)]
        resend: bool,
        /// Unique award reference, such as an issue URL or email Message-ID
        #[arg(long)]
        reference: String,
        /// Reason for this award, without personal data
        #[arg(long)]
        reason: String,
    },
}

#[derive(Subcommand, Debug)]
pub enum SpaceBillingCommand {
    /// Show billing for an explicitly selected Space
    Status {
        #[arg(long)]
        space: String,
        #[arg(long)]
        json: bool,
    },
}

#[cfg(test)]
mod tests {
    use super::*;
    use clap::CommandFactory;

    fn try_parse_cmd(cmd: &str) -> Result<Cli, clap::Error> {
        let iter: Box<dyn Iterator<Item = &str>> = if cmd.contains('|') {
            Box::new(cmd.split('|'))
        } else {
            Box::new(cmd.split_whitespace())
        };
        Cli::try_parse_from(std::iter::once("xmatrix").chain(iter))
    }

    fn parse_cmd(cmd: &str) -> Commands {
        try_parse_cmd(cmd)
            .unwrap_or_else(|e| panic!("expected `{cmd}` to parse: {e}"))
            .command
            .unwrap_or_else(|| panic!("expected `{cmd}` to yield a command"))
    }

    #[test]
    fn cli_grammar_accept_reject_and_retired_passthrough() {
        Cli::command().debug_assert();
        assert!(try_parse_cmd("machine|rename|Build box").is_ok());

        let (sha, nonce) = ("a".repeat(64), "n".repeat(32));
        let preflight = format!(
            "machine supervisor bridge-preflight --artifact-sha256 {sha} \
             --transaction-id tx-1 --transaction-nonce {nonce} --source-epoch 7 --fence"
        );
        let signed = "https://xmatrix.sh/api/xmatrix/channels/ch-1/attachments/att-1?token=abc";
        let fetch = format!("attachment fetch {signed}");

        for cmd in [
            "list",
            "login --machine-name Laptop",
            "login --connect 0123456789abcdef",
            "setup daemon --machine-name Laptop",
            "machine auto-assign off",
            "machine supervisor start-daemon",
            &preflight,
            "daemon",
            "daemon doctor --cleanup",
            "daemon sync-session",
            "request secrets --json",
            "secret delete api-dev-key --space space-1",
            &fetch,
            "billing space status --space space-1 --json",
            "billing open",
            "billing grant issue --reference issue-1 --reason report --user u",
            "billing grant issue --reference issue-1 --reason report --email u@example.org --resend",
            "channel worktree channel-1 off",
            "channel worktree channel-1 inherit",
            "channel unsubscribe channel-1 https://github.com/org/repo/pull/9",
            "channel unsubscribe channel-1 --id rel-42",
            "channel subscriptions channel-1 --json",
            "channel visibility channel-1 private",
            "channel visibility channel-1 public",
            "channel move channel-1 --space space-2",
            "channel move tree --proposal proposal --source-space source --ack outbound",
            "channel move tree --proposal proposal --source-space source --ack inbound",
            "channel metadata-history c --revision 0",
            "channel metadata-restore c --revision 0 --expected-revision 2",
            "page linked",
            "page linked --conversation channel-id",
            "page move page-1 --root --before page-2",
            "diagnose channel --message message --decision-evidence",
            "diagnose channel --message message --decision-evidence ref-1",
            "diagnose channel --receipt message:1 --json",
            "agent add codex --space space-1 --name reviewer --arg --full-auto --workspace /repo",
            "agent remove claude --space space-1",
            "block list c-1 --search roadmap",
            "block place c-2 b-1 --role pinned --after b-0 --heading-slug intro",
            "block move c-2 b-1 --under b-parent --role body",
            "block unplace c-2 b-1 --json",
            "block edit c-2 b-1 -m updated --expected-version 3",
            "block transfer-home b-1 c-target --confirm-exposure-widening --remove-from-old-home --role stream",
            "block events c-2 --block b-1 --limit 25",
        ] {
            assert!(try_parse_cmd(cmd).is_ok(), "expected `{cmd}` to parse");
        }

        let assert_err = |cmd: &str| {
            assert!(try_parse_cmd(cmd).is_err(), "expected `{cmd}` to fail");
        };
        for cmd in [
            "billing space status",
            "billing grant issue --reference issue-1 --reason report",
            "billing grant issue --reference issue-1 --reason report --user u --email u@example.org",
            "billing grant issue --reference issue-1 --reason report --user u --space s",
            "billing grant give --user u --space s",
            "workspace register --host Laptop",
            "workspace bind repo channel-1",
            "machine rename",
            "machine rotate --yes",
            "machine auto-assign",
            "machine auto-assign maybe",
            "secret delete api-dev-key",
            "channel worktree channel-1 maybe",
            "channel unsubscribe channel-1",
            "channel unsubscribe channel-1 space:flows --id rel-42",
            "channel move tree --ack both --proposal proposal --source-space source",
            "channel move tree --ack outbound",
            "channel move tree --proposal proposal",
            "channel move tree --space target --ack inbound --proposal proposal --source-space source",
            "channel move channel-1 --parent parent-1",
            "channel move channel-1 --root",
            "channel move channel-1",
            "channel metadata-history c --limit 101",
            "channel metadata-restore c --revision 0",
            "page move page-1 --before page-2 --after page-3",
            "diagnose channel --decision-evidence",
            "diagnose channel --message message --decision-evidence --run",
            "diagnose channel --limit 101",
            "diagnose id --run --message message",
            "diagnose channel --receipt message:1 --run",
            "diagnose channel --receipt message:1 --message source:1",
            "agent add codex",
            "block list c-1 --order position --search roadmap",
            "block place c-2 b-1 --after b-0 --under b-root",
            "block move c-2 b-1 --after b-0 --under b-parent",
            "block edit c-2 b-1 -m x --expected-version 0",
            "block events c-2 --limit 101",
        ] {
            assert_err(cmd);
        }

        let reject_prefix = |prefix: &str, suffixes: &[&str]| {
            for suffix in suffixes {
                assert_err(&format!("{prefix} {suffix}"));
            }
        };
        reject_prefix("billing ai usage --limit", &["0", "101", "-1"]);
        reject_prefix("billing ai", &["checkout", "trial", "cancel", "upgrade"]);
        reject_prefix(
            "login",
            &[
                "--email user@example.com",
                "--otp",
                "--code 123456",
                "--browser",
            ],
        );
        reject_prefix(
            "channel",
            &[
                "management-read channel-1 off",
                "send ch-1 hi",
                "edit-message ch-1 m-1 hi",
                "delete-message ch-1 m-1",
                "react ch-1 m-1 👍",
                "rename ch-1 new",
                "join ch-1 --name bot",
                "leave ch-1",
            ],
        );
        reject_prefix(
            "request",
            &[
                "secret-add k",
                "secret-access k",
                "sign-in claude",
                "settings secret:k",
            ],
        );
        reject_prefix("goal", &["set done", "clear"]);
        reject_prefix(
            "page",
            &[
                "link p-1",
                "unlink p-1",
                "resolve p-1 l-1",
                "rename p-1 title",
                "delete p-1",
            ],
        );
        for sub in [
            "create",
            "edit",
            "env",
            "requests",
            "approve",
            "reject",
            "registration",
        ] {
            assert_err(&format!("agent {sub} --space s"));
        }

        // Retired top-level commands fall through to the external passthrough.
        for cmd in ["management channels --space space-1", "send channel-1 hi"] {
            assert!(matches!(parse_cmd(cmd), Commands::External(_)));
        }
    }

    #[test]
    fn non_trivial_aliases_defaults_repeatables_and_enums_bind_cleanly() {
        assert!(matches!(
            parse_cmd("ls --json"),
            Commands::List { json: true }
        ));
        assert!(matches!(
            parse_cmd("secrets list --json"),
            Commands::Secret {
                command: SecretCommand::List {
                    space: None,
                    json: true
                }
            }
        ));
        assert!(matches!(
            parse_cmd("diagnose run:summon:example --json"),
            Commands::Diagnose {
                run: false,
                json: true,
                limit: 20,
                ..
            }
        ));
        assert!(matches!(
            parse_cmd("page edit page-1 --base 7 --stdin --remove-program daily --remove-program watch"),
            Commands::Page { command: PageCommand::Edit { remove_programs, .. } }
                if remove_programs == ["daily", "watch"]
        ));
        assert!(matches!(
            parse_cmd("block ls c-1 --space sp-1 --order sequence --limit 50 --json"),
            Commands::Block {
                command: BlockCommand::List {
                    container, space, order: Some(BlockListOrder::Sequence),
                    search: None, limit: Some(50), json: true,
                }
            } if container == "c-1" && space.as_deref() == Some("sp-1")
        ));
        let Commands::Secret {
            command:
                SecretCommand::Set {
                    secret_ref,
                    value: None,
                    value_stdin: true,
                    env_name,
                    description,
                    access: Some(SecretAccessArg::Auto),
                    space,
                },
        } = parse_cmd(
            "secret|set|api-dev-key|--env|PROVIDER_API_KEY|--description|Local model API experiments|--access|auto|--space|space-1|--value-stdin",
        )
        else {
            panic!("expected SecretCommand::Set");
        };
        assert_eq!(secret_ref, "api-dev-key");
        assert_eq!(env_name.as_deref(), Some("PROVIDER_API_KEY"));
        assert_eq!(description.as_deref(), Some("Local model API experiments"));
        assert_eq!(space.as_deref(), Some("space-1"));
    }
}

#[derive(Subcommand)]
pub enum MigrateCommand {
    /// Import a Slack export zip or expanded export directory
    Slack {
        /// Path to a Slack export .zip file or extracted export directory.
        /// Omit this to migrate the current Slack workspace via Web API.
        export_path: Option<PathBuf>,
        /// Slack bot or user token. Defaults to SLACK_BOT_TOKEN.
        #[arg(long, env = "SLACK_BOT_TOKEN")]
        slack_token: Option<String>,
        /// Name for the created xMatrix space
        #[arg(long)]
        space_name: Option<String>,
        /// Import archived Slack channels too
        #[arg(long)]
        include_archived: bool,
        /// Maximum messages to import per channel; 0 means all messages
        #[arg(long, default_value_t = 0)]
        max_messages_per_channel: usize,
        /// History retention mode: free imports recent Slack-style history, all imports full history
        #[arg(long, value_enum, default_value_t = MigrationHistoryMode::Free)]
        history: MigrationHistoryMode,
        /// Parse and summarize without writing to the Hub
        #[arg(long)]
        dry_run: bool,
    },
    /// Import a Notion workspace (Markdown & CSV export .zip/directory, or online Notion API)
    Notion {
        /// Path to a Notion Markdown & CSV export .zip file or extracted directory.
        /// Omit this to migrate from Notion API via --from-space or --notion-token.
        export_path: Option<PathBuf>,
        /// Notion integration token (or set NOTION_TOKEN) for online API migration.
        #[arg(long, env = "NOTION_TOKEN")]
        notion_token: Option<String>,
        /// Reuse the Notion connector already configured in this xMatrix Space.
        #[arg(long)]
        from_space: Option<String>,
        /// Target existing xMatrix Space ID to merge into. Omit to create a new Space.
        #[arg(long)]
        space: Option<String>,
        /// Name for the newly created xMatrix Space (used when --space is omitted).
        #[arg(long)]
        space_name: Option<String>,
        /// Stable idempotency key so retries after network interruption reuse the same new Space.
        #[arg(long)]
        import_key: Option<String>,
        /// Optional existing parent page ID when merging into an existing Space.
        #[arg(long)]
        parent_page: Option<String>,
        /// Optional wrapper root page title when merging into an existing Space.
        #[arg(long)]
        root_title: Option<String>,
        /// Mark imported pages restricted to your user only (recommended for private exports into shared Spaces).
        #[arg(long)]
        restricted: bool,
        /// Duplicate handling when re-importing pages into the same Space: skip or update.
        #[arg(long, value_enum, default_value_t = NotionDuplicatePolicy::Skip)]
        on_duplicate: NotionDuplicatePolicy,
        /// Parse/discover and summarize without writing to the Hub.
        #[arg(long)]
        dry_run: bool,
    },
}

#[derive(Clone, Debug, ValueEnum)]
pub enum NotionDuplicatePolicy {
    Skip,
    Update,
}

#[derive(Clone, Debug, ValueEnum)]
pub enum MigrationHistoryMode {
    Free,
    All,
}

#[derive(Subcommand)]
pub enum WorkspaceCommand {
    /// Register the current or specified directory for chat-launched tasks
    Register {
        /// Directory to register. Defaults to the current directory.
        #[arg(long)]
        path: Option<PathBuf>,
        /// Stable display name shown in chat and workspace lists.
        #[arg(long)]
        name: Option<String>,
    },
    /// List workspaces registered by the current user
    List,
    /// Unregister a workspace by absolute path or unambiguous display name
    Unregister { workspace: String },
}

#[derive(Subcommand)]
pub enum MachineCommand {
    /// Show this Machine's id, what it is derived from, and legacy ids awaiting adoption
    Identity,
    /// Run machine-level supervisor helpers
    Supervisor {
        #[command(subcommand)]
        command: MachineSupervisorCommand,
    },
    /// Rename this Machine; the name is how people and Agents address it
    Rename {
        /// New name, unique among your Machines (case-insensitive)
        name: String,
    },
    /// Let automatic assignment place work on this Machine, or keep it out:
    /// off, Agents start here only when someone names it (`machine:<name>`)
    AutoAssign { state: OnOff },
    /// List every git worktree on this Machine by who created it, and manage
    /// reclaim of the ones xMatrix did not create
    Worktrees {
        #[command(subcommand)]
        command: Option<MachineWorktreesCommand>,
    },
}

#[derive(Subcommand)]
pub enum MachineWorktreesCommand {
    /// List linked worktrees by origin (the default)
    List {
        /// Print JSON instead of a table
        #[arg(long)]
        json: bool,
    },
    /// Let the daemon reclaim idle worktrees xMatrix did not create (Claude
    /// Code, Codex, Cursor, hand-made). Off by default; xMatrix's own trees
    /// are always reclaimed
    AutoReclaim { state: OnOff },
    /// Reclaim idle worktrees xMatrix did not create now. Un-landed work is
    /// committed and pinned under refs/xmatrix/snapshot/foreign/ first
    Reclaim {
        /// Only trees of this origin (repeatable)
        #[arg(long, value_enum)]
        origin: Vec<ForeignWorktreeOrigin>,
        /// Only trees untouched for at least this many days
        #[arg(long, default_value_t = 7)]
        idle_days: u64,
        /// Show what would be reclaimed without changing anything
        #[arg(long)]
        dry_run: bool,
    },
}

#[derive(Copy, Clone, Debug, Eq, PartialEq, ValueEnum)]
pub enum ForeignWorktreeOrigin {
    ClaudeCode,
    Codex,
    Cursor,
    Manual,
}

#[derive(Copy, Clone, Debug, Eq, PartialEq, ValueEnum)]
pub enum OnOff {
    On,
    Off,
}

#[derive(Subcommand)]
pub enum MachineSupervisorCommand {
    /// Start the user daemon from this managed supervisor binary and exit
    StartDaemon,
    /// Verify or install the one-time empty-set Bridge migration fence
    BridgePreflight {
        #[arg(long)]
        artifact_sha256: String,
        #[arg(long)]
        transaction_id: String,
        #[arg(long)]
        transaction_nonce: String,
        #[arg(long)]
        source_epoch: Option<u64>,
        #[arg(long)]
        fence: bool,
    },
}

#[derive(Subcommand)]
pub enum DaemonCommand {
    /// Inspect local daemon broker state and tracked child runs
    Doctor {
        /// Remove registry rows for child PIDs that no longer exist
        #[arg(long)]
        cleanup: bool,
    },
    /// Reload the saved login into the running daemon without restarting agents
    SyncSession,
    /// Summarize per-harness wake metrics: first response time, first-turn
    /// input tokens and compactions of woken Runs versus cold starts
    WakeMetrics {
        /// Only this harness (claude_code, codex, grok, ...)
        #[arg(long)]
        harness: Option<String>,
        /// Print machine-readable JSON
        #[arg(long)]
        json: bool,
    },
}

#[derive(Subcommand)]
pub enum RequestCommand {
    /// List this Space's secrets and which ones this Agent may read now
    Secrets {
        /// Print machine-readable JSON.
        #[arg(long)]
        json: bool,
    },
}

#[derive(Subcommand)]
pub enum SecretCommand {
    /// List a Space's secrets; values are never printed. Inside an Agent Run,
    /// without --space: its Space's secrets and which it may read now.
    List {
        /// The Space whose secrets to list.
        #[arg(long)]
        space: Option<String>,
        /// Print machine-readable JSON.
        #[arg(long)]
        json: bool,
    },
    /// Save a secret in a Space (Space admins). Inside an Agent Run, without
    /// --space: save a credential it holds into its Space, or with only
    /// `--access ask` make a saved secret ask first (its owner is a Space admin).
    Set {
        /// Secret alias.
        secret_ref: String,
        /// Secret value. Prefer --value-stdin to avoid shell history.
        #[arg(long, conflicts_with = "value_stdin")]
        value: Option<String>,
        /// Read the secret value from stdin.
        #[arg(long, conflicts_with = "value")]
        value_stdin: bool,
        /// Environment variable name an Agent reads it as.
        #[arg(long = "env")]
        env_name: Option<String>,
        /// Description shown with the alias.
        #[arg(long)]
        description: Option<String>,
        /// How Agent Runs get it: auto, or ask a Space admin each time.
        #[arg(long, value_enum)]
        access: Option<SecretAccessArg>,
        /// The Space to save it in.
        #[arg(long)]
        space: Option<String>,
    },
    /// Delete a Space's secret (Space admins).
    Delete {
        /// Secret alias.
        secret_ref: String,
        /// The Space it belongs to.
        #[arg(long)]
        space: String,
    },
    /// Inside an Agent Run: run a command with secrets of its Space in its environment
    Exec {
        /// Secret to pass, as `<alias>` or `<alias>=<ENV_NAME>` (repeatable; every secret it may read now when omitted).
        /// One it may not read yet is asked for on a card in its Channel first.
        #[arg(long = "secret")]
        secrets: Vec<String>,
        /// The command and its arguments
        #[arg(num_args = 1.., required = true, allow_hyphen_values = true, trailing_var_arg = true)]
        command: Vec<String>,
    },
}

#[derive(Subcommand)]
pub enum ConnectorCliCommand {
    /// The apps connected to this Run's Channel and each action's command;
    /// act by writing one inside `⟦say⟧ … ⟦/say⟧`
    List,
}

#[derive(Subcommand)]
pub enum RepoCliCommand {
    /// Check out a worktree of a repository this Space connects and print its path
    ///
    /// An Agent Run starts in its xMatrix-managed working directory. When the
    /// work needs a repository's code, check it out here and `cd` into the
    /// printed path; it is this Run's own worktree on a detached fresh default
    /// branch. Asking again (also after this Instance restarts) returns the
    /// same worktree. `xmatrix space launch-targets` lists the Space's repositories.
    #[command(after_help = "Example:\n  cd \"$(xmatrix repo checkout LambdaLabsHQ/xmatrix)\"")]
    Checkout {
        /// The repository, as owner/repo.
        repository: String,
    },
}

#[derive(Subcommand)]
pub enum GoalCliCommand {
    /// Show the goal this run is currently working toward
    Status {
        /// Print machine-readable JSON.
        #[arg(long)]
        json: bool,
    },
}

#[derive(Subcommand)]
pub enum AgentCommand {
    /// List the Agents in a Space by Machine: which harnesses each Machine
    /// runs, whether it is online, ready and has provider quota left. Read it
    /// before naming `machine:<name>` or a harness in a summon
    #[command(alias = "ls")]
    List {
        /// Defaults to this Agent Run's Space
        #[arg(long)]
        space: Option<String>,
        /// Only this Machine, by name or id
        #[arg(long)]
        machine: Option<String>,
        /// Emit the Hub's registration records as JSON
        #[arg(long)]
        json: bool,
    },
    /// Add an Agent that runs a harness on this machine to a Space
    Add {
        /// Harness preset id, for example codex or claude
        harness: String,
        /// Space the Agent joins
        #[arg(long)]
        space: String,
        /// Display name. Defaults to the harness id.
        #[arg(long)]
        name: Option<String>,
        /// Runtime command. Defaults to the harness preset's runtime.
        #[arg(long)]
        runtime: Option<String>,
        /// Runtime argument. Repeat for multiple args.
        #[arg(long = "arg", allow_hyphen_values = true)]
        args: Vec<String>,
        /// Directory its Runs start in by default. It is registered as a Workspace
        /// on this machine first when it is not one yet.
        #[arg(long)]
        workspace: Option<PathBuf>,
        /// Confirm, as this machine's owner, what the Agent may do on it:
        /// `full` starts the harness with what xMatrix adds so it works without
        /// asking, which the command prints first; `ask` adds none of it and
        /// asks in the Channel each time the harness wants permission. Asked
        /// at a terminal when omitted
        #[arg(long, value_parser = ["full", "ask"])]
        access: Option<String>,
    },
    /// Show what a harness's Agents may do on this machine, or change it:
    /// `full` or `ask`. Its owner only; it applies to its next Runs in every Space
    Access {
        /// Harness id, for example codex or claude
        harness: String,
        /// The mode to change to. Omit to show the current one
        #[arg(value_parser = ["full", "ask"])]
        mode: Option<String>,
    },
    /// Show one Agent's Space configuration and access
    Show {
        /// Harness id of the Agent
        harness: String,
        #[arg(long)]
        space: String,
        /// Owner user id. Defaults to you.
        #[arg(long)]
        owner: Option<String>,
        /// Machine id. Defaults to this machine.
        #[arg(long)]
        machine: Option<String>,
        /// Include safe Space connector status and revision summaries
        #[arg(long)]
        connections: bool,
    },
    /// Say what a harness is for in a Space, in any words. Automatic routing
    /// reads it when it decides which Agent suits a piece of work. Without
    /// text, print the current description
    Describe {
        /// Harness id, for example codex or claude
        harness: String,
        /// The description: free text, up to 1000 characters. Empty clears it.
        text: Option<String>,
        /// Defaults to this Agent Run's Space
        #[arg(long)]
        space: Option<String>,
        /// Read the description from stdin
        #[arg(long, conflicts_with = "text")]
        stdin: bool,
    },
    /// Show or set the model an Agent runs in a Space when a launch names
    /// none. An Agent Run may set it for its owner's Agents in its own Space
    Model {
        /// Harness id of the Agent, for example antigravity or codex
        harness: String,
        /// The model id, as `xmatrix agent show` lists it in modelCatalog.
        /// Omit to show the current one
        model: Option<String>,
        /// Go back to the harness's own default model
        #[arg(long, conflicts_with = "model")]
        clear: bool,
        /// Defaults to this Agent Run's Space
        #[arg(long)]
        space: Option<String>,
        /// Owner user id. Defaults to you, or to this Agent Run's owner.
        #[arg(long)]
        owner: Option<String>,
        /// Machine id. Defaults to this machine.
        #[arg(long)]
        machine: Option<String>,
    },
    /// Remove an Agent from a Space
    #[command(alias = "rm")]
    Remove {
        /// Harness id of the Agent
        harness: String,
        #[arg(long)]
        space: String,
        /// Owner user id. Defaults to you.
        #[arg(long)]
        owner: Option<String>,
        /// Machine id. Defaults to this machine.
        #[arg(long)]
        machine: Option<String>,
    },
    /// Disable an Agent in a Space: its running work there stops and it takes
    /// no new work there until enabled. Its owner or a Space owner/admin
    Disable {
        /// Harness id of the Agent
        harness: String,
        #[arg(long)]
        space: String,
        /// Owner user id. Defaults to you.
        #[arg(long)]
        owner: Option<String>,
        /// Machine id. Defaults to this machine.
        #[arg(long)]
        machine: Option<String>,
    },
    /// Enable a disabled Agent in a Space again
    Enable {
        /// Harness id of the Agent
        harness: String,
        #[arg(long)]
        space: String,
        /// Owner user id. Defaults to you.
        #[arg(long)]
        owner: Option<String>,
        /// Machine id. Defaults to this machine.
        #[arg(long)]
        machine: Option<String>,
    },
    /// Discover known local agent installations and classic workspaces
    Discover {
        /// Limit discovery to one preset id, for example codex or claude.
        #[arg(long)]
        preset: Option<String>,
    },
}

#[derive(Subcommand)]
pub enum ChannelCommand {
    /// Create a channel; you are its first member
    Create {
        /// Space ID. An Agent Run creates in its own Space; a person names one.
        #[arg(long)]
        space: Option<String>,
        /// Channel mode: open or closed
        #[arg(long, default_value = "open")]
        mode: String,
        /// Channel topic shown with the channel. The Summary itself is maintained by xMatrix.
        #[arg(long = "topic", alias = "summary")]
        summary: Option<String>,
        /// Optional channel name. Without one, the conversation is named from
        /// its first message, and that message may start an Agent.
        channel_name: Vec<String>,
    },
    /// Subscribe a conversation to a pull request (its CI verdict, reviews,
    /// comments and merge) or to a GitHub Actions workflow run (its verdict
    /// when it completes): they arrive there as messages, so nothing polls
    /// GitHub
    Subscribe {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// The pull request's URL, https://github.com/<owner>/<repo>/pull/<n>,
        /// or the workflow run's, https://github.com/<owner>/<repo>/actions/runs/<id>
        #[arg(value_name = "URL")]
        pull_request: String,
        /// Then stay until what it subscribed to reports here: a workflow
        /// run's verdict, or a pull request's next CI verdict, review, comment
        /// or merge. It reads this conversation from the Hub and never GitHub,
        /// so run it with your harness's own wait (a background or long-running
        /// command) and your Instance shows as waiting on it. Exits non-zero
        /// when the run failed or the timeout passes
        #[arg(long)]
        wait: bool,
        /// How long --wait stays, in minutes
        #[arg(long, value_name = "MINUTES", default_value_t = 60, requires = "wait")]
        timeout: u64,
        /// Anchor the PR / workflow-run fact block directly under this work block ID
        #[arg(long, value_name = "BLOCK_ID", conflicts_with = "after")]
        under: Option<String>,
        /// Anchor the PR / workflow-run fact block immediately after this block ID
        #[arg(long, value_name = "BLOCK_ID", conflicts_with = "under")]
        after: Option<String>,
    },
    /// Unsubscribe a conversation from a pull request, workflow run, repository,
    /// Space feed, or connected app source
    Unsubscribe {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Target URL or source ref (e.g. `https://github.com/owner/repo/pull/42`,
        /// `owner/repo#42`, `space:flows`, `appstoreconnect:sh.xmatrix.app`); omit when using `--id`
        #[arg(value_name = "TARGET", required_unless_present = "id")]
        target: Option<String>,
        /// Remove a subscription directly by its relation ID (from `xmatrix channel subscriptions`)
        #[arg(long, value_name = "RELATION_ID", conflicts_with = "target")]
        id: Option<String>,
        /// Optional provider id when disambiguating a bare source name
        #[arg(long, value_name = "PROVIDER")]
        provider: Option<String>,
        /// Optional subscription kind: repository, issue, or workflow_run
        #[arg(long, value_name = "KIND")]
        kind: Option<String>,
    },
    /// List active subscriptions for a channel
    Subscriptions {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Output raw JSON
        #[arg(long)]
        json: bool,
    },
    /// Read immutable title / About revisions
    MetadataHistory {
        channel_id: String,
        #[arg(long)]
        before_revision: Option<u64>,
        #[arg(long, conflicts_with = "before_revision")]
        revision: Option<u64>,
        #[arg(long, default_value_t = 20, value_parser = clap::value_parser!(u32).range(1..=100))]
        limit: u32,
    },
    /// Restore a title / About by appending a new revision
    MetadataRestore {
        channel_id: String,
        #[arg(long)]
        revision: u64,
        #[arg(long)]
        expected_revision: u64,
    },
    /// Move a channel to another Space; human admins of both Spaces confirm it
    Move {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Destination Space ID; creates a proposal
        #[arg(long, required_unless_present = "ack", conflicts_with = "ack")]
        space: Option<String>,
        /// Existing proposal to acknowledge (human sessions only)
        #[arg(long, requires_all = ["ack", "source_space"])]
        proposal: Option<String>,
        /// Confirm exactly one role; never confirms both in one invocation
        #[arg(long, value_parser = ["outbound", "inbound"], requires_all = ["proposal", "source_space"])]
        ack: Option<String>,
        /// Source Space ID printed when the proposal was created
        #[arg(long, requires = "proposal")]
        source_space: Option<String>,
    },
    /// Change a channel between public and private visibility
    Visibility {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Desired channel visibility
        state: ChannelVisibilityState,
    },
    /// Enable or disable worktree isolation for a channel
    Worktree {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Desired worktree isolation state
        state: WorktreeState,
    },
    /// Show message history for a channel (pass --limit/--tail for only the newest N messages)
    #[command(alias = "messages")]
    History {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Show only the N most recent messages instead of paging the full channel
        #[arg(long, alias = "tail", value_parser = clap::value_parser!(u32).range(1..))]
        limit: Option<u32>,
        /// Sort order: chronological sequence (default) or document position
        #[arg(long, value_enum)]
        order: Option<ChannelHistoryOrder>,
    },
    /// Open a simple line-based channel chat with manual refresh
    Chat {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Number of recent messages to load on start and /history
        #[arg(long, default_value_t = 50)]
        limit: u32,
    },
    /// Read, patch, or place a working cursor in a channel as one continuous blockless document
    Doc {
        #[command(subcommand)]
        command: ChannelDocCommand,
    },
    /// Create, reply to, or resolve passage-anchored inline comments in a channel live document
    Comment {
        #[command(subcommand)]
        command: ChannelInlineCommentCommand,
    },
}

/// Shared CLI delivery options for initiating AI crystallization across Flow comments,
/// Page comments, and linked Page discussions.
#[derive(Debug, Clone, clap::Args)]
pub struct CrystallizeDeliveryArgs {
    /// Target resolver (`@agent:instance`, `@auto`, or `self` on inline comments)
    #[arg(long)]
    pub to: Option<String>,
    /// Optional guidance or focus note attached to the crystallization request
    #[arg(long = "message", short = 'm')]
    pub note: Option<String>,
    /// Summon a new Agent instance if needed (automatically enabled for `@auto` / unaddressed harness)
    #[arg(long)]
    pub launch: bool,
    /// Mark the crystallization trigger as waiting for a response
    #[arg(long)]
    pub wait: bool,
    /// Execution reference ID if this action finishes the turn
    #[arg(long = "final-for")]
    pub final_for: Option<String>,
    /// Print raw JSON response
    #[arg(long)]
    pub json: bool,
}

#[derive(Subcommand)]
pub enum ChannelInlineCommentCommand {
    /// Anchor a new inline comment on a quoted passage of a block
    Add {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Exact passage text to highlight and anchor the comment on
        #[arg(long)]
        quote: String,
        /// Target block messageId (optional when quote is unique across the channel)
        #[arg(long)]
        target: Option<String>,
        /// Optional preceding text for disambiguating repeated quotes
        #[arg(long)]
        before: Option<String>,
        /// Optional following text for disambiguating repeated quotes
        #[arg(long)]
        after: Option<String>,
        /// Comment body markdown
        #[arg(long = "message", short = 'm')]
        body: String,
        /// Summon newly mentioned Agents in the comment body
        #[arg(long)]
        launch: bool,
        /// Mark the comment as waiting for a response
        #[arg(long)]
        wait: bool,
        /// Execution reference ID if this comment is the final reply for the turn
        #[arg(long = "final-for")]
        final_for: Option<String>,
        /// Print raw JSON response
        #[arg(long)]
        json: bool,
    },
    /// Reply inside an existing inline comment thread
    Reply {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Comment root messageId (or any reply messageId in the thread)
        comment_id: String,
        /// Reply body markdown
        #[arg(long = "message", short = 'm')]
        body: String,
        /// Summon newly mentioned Agents in the reply body
        #[arg(long)]
        launch: bool,
        /// Mark the reply as waiting for a response
        #[arg(long)]
        wait: bool,
        /// Execution reference ID if this reply is the final reply for the turn
        #[arg(long = "final-for")]
        final_for: Option<String>,
        /// Print raw JSON response
        #[arg(long)]
        json: bool,
    },
    /// Resolve (or reopen) an inline comment thread
    Resolve {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Comment root messageId (or any reply messageId in the thread)
        comment_id: String,
        /// Reopen a resolved comment instead of resolving it
        #[arg(long)]
        reopen: bool,
        /// Optional closing note posted inside the comment thread before resolving
        #[arg(long = "message", short = 'm')]
        note: Option<String>,
        /// Execution reference ID if this action finishes the turn
        #[arg(long = "final-for")]
        final_for: Option<String>,
        /// Print raw JSON response
        #[arg(long)]
        json: bool,
    },
    /// Initiate AI crystallization on an open inline comment (sets `status: resolving` and triggers resolver)
    Crystallize {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Comment root messageId (or any reply messageId in the thread)
        comment_id: String,
        #[command(flatten)]
        delivery: CrystallizeDeliveryArgs,
    },
}

#[derive(Subcommand)]
pub enum ChannelDocCommand {
    /// Read the channel as continuous Markdown text (no messageId or #seq exposed)
    Read {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Maximum number of recent storage chunks in the window (default 80)
        #[arg(long, value_parser = clap::value_parser!(u32).range(1..=200))]
        limit: Option<u32>,
        /// Page backward strictly before a previously returned `beforePosition` (document order)
        #[arg(long)]
        before_position: Option<String>,
        /// Tie-breaker block ID paired with `--before-position` (`beforeMessageId`)
        #[arg(long)]
        before_message_id: Option<String>,
        /// Legacy sequence cursor (`beforeCursor`); prefer `--before-position` + `--before-message-id`
        #[arg(long, alias = "before-seq")]
        before_cursor: Option<u64>,
        /// Print the raw JSON document payload instead of Markdown text
        #[arg(long)]
        json: bool,
    },
    /// Patch a channel document by exact text quote or window-bound character range
    Patch {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Exact text snippet to replace (omit when using --range-start and --range-end)
        #[arg(long = "old")]
        old_text: Option<String>,
        /// Replacement text
        #[arg(long = "new")]
        new_text: String,
        /// Optional disambiguating text immediately before `--old`
        #[arg(long = "before")]
        before_context: Option<String>,
        /// Optional disambiguating text immediately after `--old`
        #[arg(long = "after")]
        after_context: Option<String>,
        /// UTF-16 anchor in the original read window (requires `--window-token`)
        #[arg(long)]
        range_start: Option<u64>,
        /// UTF-16 focus in the original read window, in either direction
        #[arg(long)]
        range_end: Option<u64>,
        /// Optional anchor block ID for block-anchored `replace_range`
        #[arg(long)]
        start_block: Option<String>,
        /// UTF-16 offset within `--start-block`
        #[arg(long)]
        start_char: Option<u64>,
        /// Optional focus block ID for block-anchored `replace_range`
        #[arg(long)]
        end_block: Option<String>,
        /// UTF-16 offset within `--end-block`
        #[arg(long)]
        end_char: Option<u64>,
        /// Exact `windowToken` JSON from the `channel doc read --json` window offsets were taken from
        #[arg(long)]
        window_token: Option<String>,
        /// Optional expected Flow `contentRevision` guard
        #[arg(long)]
        expected_revision: Option<u64>,
        /// Use the same operation ID only to retry the identical edit
        #[arg(long)]
        op_id: Option<String>,
        /// Legacy non-inline attachment IDs explicitly selected for deletion in this range transaction
        #[arg(long = "remove-attachment")]
        remove_attachments: Vec<String>,
        /// Append `--new` as a brand-new trailing block without touching the previous tail block
        #[arg(long)]
        append_at_tail: bool,
        /// Print the JSON patch receipt including its undo token
        #[arg(long)]
        json: bool,
    },
    /// Place a character-level working cursor or two-endpoint selection in the channel document
    Cursor {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Exact text quote to anchor the cursor on
        #[arg(long)]
        quote: Option<String>,
        /// Continuous document character start offset (UTF-16 code units; requires `--window-token`)
        #[arg(long)]
        offset: Option<u64>,
        /// Optional continuous document character end offset (UTF-16 code units; requires `--window-token`)
        #[arg(long)]
        end: Option<u64>,
        /// Optional anchor block ID for block-anchored two-endpoint selection
        #[arg(long)]
        start_block: Option<String>,
        /// UTF-16 offset within `--start-block`
        #[arg(long)]
        start_char: Option<u64>,
        /// Optional focus block ID for block-anchored two-endpoint selection
        #[arg(long)]
        end_block: Option<String>,
        /// UTF-16 offset within `--end-block`
        #[arg(long)]
        end_char: Option<u64>,
        /// Exact `windowToken` JSON from the `channel doc read --json` window `--offset` was read from
        #[arg(long)]
        window_token: Option<String>,
        /// Cursor verb: reading | editing | writing
        #[arg(long, alias = "state")]
        verb: Option<String>,
        /// Optional short single-line activity label
        #[arg(long, alias = "label")]
        object: Option<String>,
        /// Print the JSON cursor acknowledgement
        #[arg(long)]
        json: bool,
    },
    /// Undo (or redo) a unified document transaction using its returned `undo` token JSON
    Undo {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Undo token or full patch or undo receipt as JSON. Use - to read it from stdin
        #[arg(long = "undo")]
        undo_json: String,
        /// Optional explicit idempotency operation ID (defaults to a fresh UUID)
        #[arg(long)]
        op_id: Option<String>,
        /// Print raw JSON transaction undo receipt
        #[arg(long)]
        json: bool,
    },
    /// Manage character-range document comments stored outside the message stream
    Comment {
        #[command(subcommand)]
        command: ChannelDocCommentCommand,
    },
    /// Show the live Markdown heading-tree outline projected from the channel document
    Outline {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Maximum number of recent storage chunks in the window (default 80)
        #[arg(long, value_parser = clap::value_parser!(u32).range(1..=200))]
        limit: Option<u32>,
        /// Print raw JSON outline array
        #[arg(long)]
        json: bool,
    },
}

#[derive(Subcommand)]
pub enum ChannelDocCommentCommand {
    /// List open (or all) character-range document comments
    List {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Include resolved comments
        #[arg(long)]
        all: bool,
        /// Print raw JSON
        #[arg(long)]
        json: bool,
    },
    /// Attach a character-range comment to a passage without adding a message row
    Add {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Exact passage quote to anchor the comment on
        #[arg(long)]
        quote: Option<String>,
        /// Optional continuous document UTF-16 start offset
        #[arg(long)]
        start: Option<u64>,
        /// Optional continuous document UTF-16 end offset
        #[arg(long)]
        end: Option<u64>,
        /// Optional anchor block ID for two-endpoint cross-chunk comments
        #[arg(long)]
        start_block: Option<String>,
        /// UTF-16 offset within `--start-block`
        #[arg(long)]
        start_char: Option<u64>,
        /// Optional focus block ID for two-endpoint cross-chunk comments
        #[arg(long)]
        end_block: Option<String>,
        /// UTF-16 offset within `--end-block`
        #[arg(long)]
        end_char: Option<u64>,
        /// Exact `windowToken` JSON from the `channel doc read --json` window `--start`/`--end` were read from
        #[arg(long)]
        window_token: Option<String>,
        /// Optional JSON array of cross-source (Flow + embedded Memory Page) spans for dual-reader comments
        #[arg(long)]
        source_spans_json: Option<String>,
        /// Comment body text
        #[arg(long)]
        body: String,
        /// Print raw JSON
        #[arg(long)]
        json: bool,
    },
    /// Reply to an existing document comment
    Reply {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Comment ID
        comment_id: String,
        /// Reply body text
        #[arg(long)]
        body: String,
        /// Print raw JSON
        #[arg(long)]
        json: bool,
    },
    /// Resolve an open document comment
    Resolve {
        /// Channel ID or xmatrix.page channel URL
        channel_id: String,
        /// Comment ID
        comment_id: String,
        /// Print raw JSON
        #[arg(long)]
        json: bool,
    },
}

#[derive(Copy, Clone, Debug, Eq, PartialEq, ValueEnum)]
pub enum ChannelHistoryOrder {
    Sequence,
    Position,
}

#[derive(Copy, Clone, Debug, Eq, PartialEq, ValueEnum)]
pub enum ChannelVisibilityState {
    Public,
    Private,
}

#[derive(Copy, Clone, Debug, Eq, PartialEq, ValueEnum)]
pub enum WorktreeState {
    On,
    Off,
    Inherit,
}

#[derive(Subcommand)]
pub enum AttachmentCommand {
    /// Download a signed channel image URL to a local file on demand
    Fetch {
        /// Signed attachment URL from an xMatrix channel image reference
        url: String,
        /// Optional output file path. Defaults to a temp-file cache.
        #[arg(short, long)]
        output: Option<PathBuf>,
    },
}

#[derive(Subcommand)]
pub enum SpaceCommand {
    /// Read the repositories and registered directories an Agent can be launched with in a Space.
    /// Machines and the harnesses each runs are in `xmatrix agent list`
    LaunchTargets {
        /// Space ID. Defaults to the Space of this Run's conversation.
        space_id: Option<String>,
    },
    /// Create a team space
    Create {
        /// Team space name
        #[arg(required = true)]
        name: Vec<String>,
    },
    /// Rename a team space
    Rename {
        /// Space ID
        space_id: String,
        /// New name
        #[arg(required = true)]
        name: Vec<String>,
    },
    /// Delete a team space; its owner can restore it for 7 days
    Delete {
        /// Space ID
        space_id: String,
    },
    /// Restore a team space you deleted before it is purged
    Restore {
        /// Space ID
        space_id: String,
    },
    /// List the team spaces you deleted that can still be restored
    Deletions,
    /// Add or update a team space member
    AddMember {
        /// Space ID
        space_id: String,
        /// Member user ID
        user_id: String,
        /// Member role: admin, member, or viewer
        #[arg(long, default_value = "member")]
        role: String,
        /// Member email
        #[arg(long)]
        email: Option<String>,
        /// Member display name
        #[arg(long)]
        name: Option<String>,
    },
    /// Remove a team space member
    RemoveMember {
        /// Space ID
        space_id: String,
        /// Member user ID
        user_id: String,
    },
}

#[derive(Subcommand)]
pub enum AnnotationCommand {
    /// Create an annotation on a channel target
    Create {
        /// Channel ID
        channel_id: String,
        /// Namespace (e.g. xmem.canonical.v1, xmem.candidate.v1, or any agent-defined)
        #[arg(long)]
        namespace: String,
        /// Target kind: channel | message | message_range
        #[arg(long, default_value = "channel")]
        target_kind: String,
        /// Message ID (required when --target-kind=message)
        #[arg(long)]
        message_id: Option<String>,
        /// Start sequence (required when --target-kind=message_range)
        #[arg(long)]
        start_sequence: Option<i64>,
        /// End sequence (required when --target-kind=message_range)
        #[arg(long)]
        end_sequence: Option<i64>,
        /// Inline JSON payload (mutually exclusive with --payload-file / -)
        #[arg(long = "payload", short = 'p')]
        payload: Option<String>,
        /// Path to a JSON payload file
        #[arg(long = "payload-file", short = 'f')]
        payload_file: Option<PathBuf>,
        /// Read JSON payload from stdin
        #[arg(long = "payload-stdin")]
        payload_stdin: bool,
    },
    /// List annotations on a channel
    #[command(alias = "ls")]
    List {
        /// Channel ID
        channel_id: String,
        /// Filter by namespace
        #[arg(long)]
        namespace: Option<String>,
        /// Filter by target kind
        #[arg(long)]
        target_kind: Option<String>,
        /// Filter by target message id (implies target_kind=message)
        #[arg(long)]
        message_id: Option<String>,
        /// Only return annotations created strictly after this ISO timestamp
        #[arg(long)]
        after_created_at: Option<String>,
        /// Output raw JSON instead of pretty table
        #[arg(long)]
        json: bool,
    },
    /// Delete an annotation by id
    Delete {
        /// Channel ID
        channel_id: String,
        /// Annotation ID
        annotation_id: String,
    },
}

#[derive(Subcommand)]
pub enum AccessCommand {
    /// (Agent Run) Ask this Run's owner to let it read a Channel in another
    /// Space: read-only, for this Run only, for at most 24 hours
    Request {
        /// Channel ID or its exact-id link (`.../channels/<name>--<id>`)
        channel_id: String,
        /// Ask for the Channel's whole Space instead of the Channel and its threads
        #[arg(long = "whole-space")]
        whole_space: bool,
        /// Why the Run needs to read it; shown to the owner
        #[arg(long)]
        reason: Option<String>,
        /// Return after asking instead of waiting for the owner's decision
        #[arg(long = "no-wait")]
        no_wait: bool,
        /// Seconds to wait for the decision
        #[arg(long, default_value_t = 600)]
        timeout: u64,
    },
    /// Show a grant's state
    Status {
        /// Grant reference `<space-id>/<grant-id>`
        grant: String,
    },
    /// (Owner) Approve a pending grant
    Approve {
        /// Grant reference `<space-id>/<grant-id>`
        grant: String,
        /// Narrow a whole-Space request to the Channel it named
        #[arg(long = "channel-only")]
        channel_only: bool,
    },
    /// (Owner) Deny a pending grant
    Deny {
        /// Grant reference `<space-id>/<grant-id>`
        grant: String,
    },
    /// (Owner) End an approved grant now
    Revoke {
        /// Grant reference `<space-id>/<grant-id>`
        grant: String,
    },
}

#[derive(Subcommand)]
pub enum PageCommand {
    /// Upload an image or video and print Markdown to insert with page edit or live writing
    Upload {
        /// Page that will hold the file
        page: String,
        /// Local PNG, JPEG, GIF, WebP, AVIF, MP4, WebM or MOV file (up to 625 GiB)
        file: PathBuf,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
    },
    /// Read the pages linked to this conversation, on demand
    Linked {
        /// Conversation ID (defaults to this Run's conversation)
        #[arg(long)]
        conversation: Option<String>,
    },
    /// Show the page tree you can read
    #[command(alias = "ls")]
    Tree {
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Under each page, the one line saying how it stands
        #[arg(long)]
        summaries: bool,
    },
    /// Find the pages and sections whose text holds every word of a query
    Search {
        /// Words to find; several words may be apart, and the pages holding them as typed come first
        query: Vec<String>,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
    },
    /// Print a page as markdown with its revision header
    Read {
        /// Page ID
        page: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Read an older revision
        #[arg(long)]
        revision: Option<u64>,
        /// Print only what changed since a revision you read: its revisions and a diff
        #[arg(long, conflicts_with = "revision")]
        since: Option<u64>,
        /// Heading slug you are reading (recorded as a link from this conversation)
        #[arg(long)]
        block: Option<String>,
        /// Print the page's headings with the size of each section, not its text
        #[arg(long, conflicts_with_all = ["since", "section"])]
        outline: bool,
        /// Print one section only: a heading slug from --outline or `page search`, deeper headings included
        #[arg(long, conflicts_with_all = ["since", "block"])]
        section: Option<String>,
        /// Do not record a link from this conversation
        #[arg(long = "no-link")]
        no_link: bool,
    },
    /// Replace a page's markdown, based on the revision you read
    Edit {
        /// Page ID
        page: String,
        /// The revision your edit is based on (from `xmatrix page read`)
        #[arg(long = "base")]
        base: u64,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// New markdown
        #[arg(long = "message", short = 'm')]
        body: Option<String>,
        /// Read markdown from a file: the page's text, or all of what `xmatrix page read` printed (its header is left out)
        #[arg(long, short = 'f')]
        file: Option<PathBuf>,
        /// Read markdown from stdin
        #[arg(long = "stdin")]
        stdin: bool,
        /// Heading slugs this edit changes (repeatable)
        #[arg(long = "block")]
        blocks: Vec<String>,
        /// Rewrite one section only: the markdown is that section, heading included, and the rest of the page stays
        #[arg(long)]
        section: Option<String>,
        /// Conversation this edit comes from (defaults to this Run's conversation)
        #[arg(long)]
        conversation: Option<String>,
        /// Running Norn program block names this edit intentionally removes and stops (repeatable)
        #[arg(long = "remove-program")]
        remove_programs: Vec<String>,
    },
    /// Write a page's one-line summary for the revision you read
    Summary {
        /// Page ID
        page: String,
        /// The revision the summary describes (from `xmatrix page read`); it must still be the page's head
        #[arg(long = "base")]
        base: u64,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// The summary: one line, at most 240 characters, saying how the page stands
        #[arg(long = "message", short = 'm')]
        body: Option<String>,
        /// Read the summary from stdin
        #[arg(long = "stdin")]
        stdin: bool,
    },
    /// Create a page (below another page with --under)
    Create {
        /// Title
        title: String,
        /// Page ID to create it under (a root page when omitted)
        #[arg(long = "under")]
        parent: Option<String>,
        /// Sibling page ID to place it after
        #[arg(long)]
        after: Option<String>,
        /// Only people given access can read it
        #[arg(long)]
        restricted: bool,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Initial markdown (defaults to the title as a heading)
        #[arg(long = "message", short = 'm')]
        body: Option<String>,
        /// Read initial markdown from a file
        #[arg(long, short = 'f')]
        file: Option<PathBuf>,
        /// Read initial markdown from stdin
        #[arg(long = "stdin")]
        stdin: bool,
    },
    /// Move a page under another page, or to the root with --root
    Move {
        /// Page ID
        page: String,
        /// Page ID to move it under
        #[arg(long = "under", conflicts_with = "root")]
        parent: Option<String>,
        /// Move it to the root of the tree
        #[arg(long)]
        root: bool,
        /// Sibling page ID to place it after
        #[arg(long, conflicts_with = "before")]
        after: Option<String>,
        /// Sibling page ID to place it before (put a page first: --before <the first sibling>)
        #[arg(long)]
        before: Option<String>,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
    },
    /// List a page's revisions
    History {
        /// Page ID
        page: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
    },
    /// Record your pre-review verdict on the pull request this review conversation is about
    PreReview {
        /// pass, or changes when the pull request needs changes first
        #[arg(long, value_parser = ["pass", "changes"])]
        verdict: String,
        /// One line on why, shown on the pull request's check
        #[arg(long = "message", short = 'm')]
        summary: String,
    },
    /// Draft the Space's move to pages, for a Space owner or admin to review and apply
    Migration {
        #[command(subcommand)]
        command: PageMigrationCommand,
    },
    /// List, add, reply to, crystallize, or resolve passage-anchored inline comments on a Memory Page
    Comment {
        #[command(subcommand)]
        command: PageCommentCommand,
    },
    /// Initiate AI crystallization for an open linked Page discussion (`linkId`)
    Crystallize {
        /// Page discussion link ID
        link_id: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        #[command(flatten)]
        delivery: CrystallizeDeliveryArgs,
    },
}

#[derive(Subcommand)]
pub enum PageCommentCommand {
    /// List open (or all) inline comments on a Page
    List {
        /// Page ID
        page: String,
        /// Include resolved comments
        #[arg(long)]
        all: bool,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Print raw JSON response
        #[arg(long)]
        json: bool,
    },
    /// Anchor a new inline comment on a quoted passage of a Page
    Add {
        /// Page ID
        page: String,
        /// Exact passage text to highlight and anchor the comment on
        #[arg(long)]
        quote: String,
        /// Heading slug (`blockId`) containing the passage (auto-resolved when quote is unique)
        #[arg(long)]
        block: Option<String>,
        /// Optional preceding text for disambiguating repeated quotes
        #[arg(long)]
        before: Option<String>,
        /// Optional following text for disambiguating repeated quotes
        #[arg(long)]
        after: Option<String>,
        /// Comment body text
        #[arg(long = "message", short = 'm')]
        body: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Print raw JSON response
        #[arg(long)]
        json: bool,
    },
    /// Reply to an existing inline comment on a Page
    Reply {
        /// Page ID
        page: String,
        /// Comment ID
        comment_id: String,
        /// Reply body text
        #[arg(long = "message", short = 'm')]
        body: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Print raw JSON response
        #[arg(long)]
        json: bool,
    },
    /// Resolve (or reopen) an inline comment on a Page
    Resolve {
        /// Page ID
        page: String,
        /// Comment ID
        comment_id: String,
        /// Reopen a resolved comment instead of resolving it
        #[arg(long)]
        reopen: bool,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Print raw JSON response
        #[arg(long)]
        json: bool,
    },
    /// Initiate AI crystallization on an open inline comment on a Page
    Crystallize {
        /// Page ID
        page: String,
        /// Comment ID
        comment_id: String,
        /// Target Channel ID to dispatch the crystallization request into (optional)
        #[arg(long)]
        channel: Option<String>,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        #[command(flatten)]
        delivery: CrystallizeDeliveryArgs,
    },
}

#[derive(Subcommand)]
pub enum PageMigrationCommand {
    /// Show the Space's move to pages: its state, version and drafted page tree
    Show {
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Print the whole migration, bodies included, as JSON
        #[arg(long)]
        json: bool,
    },
    /// Submit a drafted page tree: JSON `{"pages": [{"key", "parentKey", "title", "body", "sources"}]}`
    Submit {
        /// The draft JSON file
        #[arg(long, short = 'f')]
        input: PathBuf,
        /// The draft version this replaces (from `xmatrix page migration show`; 0 when there is none)
        #[arg(long, default_value_t = 0)]
        replaces: u64,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
    },
    /// Publish the drafted page tree (Space owners and admins, and their Agents)
    Apply {
        /// The draft version to publish (from `xmatrix page migration show`)
        #[arg(long)]
        version: u64,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
    },
}

#[derive(Copy, Clone, Debug, Eq, PartialEq, ValueEnum)]
pub enum BlockListOrder {
    /// Fractional container layout order (default)
    Position,
    /// Placement insertion order (`local_sequence`)
    Sequence,
}

impl BlockListOrder {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Position => "position",
            Self::Sequence => "sequence",
        }
    }
}

#[derive(Copy, Clone, Debug, Eq, PartialEq, ValueEnum)]
pub enum BlockRole {
    Body,
    Stream,
    Pinned,
}

impl BlockRole {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Body => "body",
            Self::Stream => "stream",
            Self::Pinned => "pinned",
        }
    }
}

#[derive(Subcommand, Debug)]
pub enum BlockCommand {
    /// List or search unified blocks placed in a container (Channel or Page)
    #[command(alias = "ls")]
    List {
        /// Container ID (Channel ID or Page ID)
        container: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Order blocks by fractional `position` (default) or `sequence`
        #[arg(long, value_enum, conflicts_with = "search")]
        order: Option<BlockListOrder>,
        /// Filter blocks whose content holds every word of this query
        #[arg(long)]
        search: Option<String>,
        /// Maximum number of blocks to return (1-500)
        #[arg(long, value_parser = clap::value_parser!(u32).range(1..=500))]
        limit: Option<u32>,
        /// Print the raw JSON payload returned by the Hub
        #[arg(long)]
        json: bool,
    },
    /// Read a single block through a container where it is placed
    Read {
        /// Container ID (Channel ID or Page ID)
        container: String,
        /// Block ID
        block: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Print the raw JSON payload returned by the Hub
        #[arg(long)]
        json: bool,
    },
    /// Place an existing block into a target container without copying its content
    Place {
        /// Target container ID (Channel ID or Page ID)
        container: String,
        /// Block ID to place
        block: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Placement role inside the target container
        #[arg(long, value_enum)]
        role: Option<BlockRole>,
        /// Sibling block ID to place immediately after
        #[arg(long, conflicts_with = "under")]
        after: Option<String>,
        /// Parent block ID to place under
        #[arg(long, conflicts_with = "after")]
        under: Option<String>,
        /// Optional heading slug for page-section placements
        #[arg(long = "heading-slug")]
        heading_slug: Option<String>,
        /// Print the raw JSON payload returned by the Hub
        #[arg(long)]
        json: bool,
    },
    /// Reposition a block inside a container (requires write access on that container only)
    Move {
        /// Container ID (Channel ID or Page ID)
        container: String,
        /// Block ID to reposition
        block: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Sibling block ID to move immediately after
        #[arg(long, conflicts_with = "under")]
        after: Option<String>,
        /// Parent block ID to move under
        #[arg(long, conflicts_with = "after")]
        under: Option<String>,
        /// Optional new placement role inside this container
        #[arg(long, value_enum)]
        role: Option<BlockRole>,
        /// Print the raw JSON payload returned by the Hub
        #[arg(long)]
        json: bool,
    },
    /// Remove a non-home block placement from a container (the block remains in its home container)
    Unplace {
        /// Container ID (Channel ID or Page ID)
        container: String,
        /// Block ID to unplace
        block: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Print the raw JSON payload returned by the Hub
        #[arg(long)]
        json: bool,
    },
    /// Edit a placed block's content (checked against the block's home container write policy)
    Edit {
        /// Container ID through which the block is addressed
        container: String,
        /// Block ID to edit
        block: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// New block body text
        #[arg(long = "message", short = 'm')]
        body: Option<String>,
        /// Read new block body text from a file
        #[arg(long, short = 'f')]
        file: Option<PathBuf>,
        /// Read new block body text from stdin
        #[arg(long = "stdin")]
        stdin: bool,
        /// Expected entity version for optimistic concurrency control
        #[arg(long = "expected-version", value_parser = clap::value_parser!(u64).range(1..))]
        expected_version: Option<u64>,
        /// Print the raw JSON payload returned by the Hub
        #[arg(long)]
        json: bool,
    },
    /// Transfer a block's permission and lifecycle home to another container
    TransferHome {
        /// Block ID whose home container is being transferred
        block: String,
        /// Destination container ID (Channel ID or Page ID)
        target_container: String,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Explicitly confirm when the target container widens exposure (requires old-home human admin)
        #[arg(long = "confirm-exposure-widening")]
        confirm_exposure_widening: bool,
        /// Remove the placement from the old home container instead of keeping a cross-container view there
        #[arg(long = "remove-from-old-home")]
        remove_from_old_home: bool,
        /// Placement role in the new home container
        #[arg(long, value_enum)]
        role: Option<BlockRole>,
        /// Sibling block ID in the target container to place after
        #[arg(long, conflicts_with = "under")]
        after: Option<String>,
        /// Parent block ID in the target container to place under
        #[arg(long, conflicts_with = "after")]
        under: Option<String>,
        /// Print the raw JSON payload returned by the Hub
        #[arg(long)]
        json: bool,
    },
    /// Inspect the placement/move/unplace/transfer-home audit log of a container
    Events {
        /// Container ID (Channel ID or Page ID)
        container: String,
        /// Optional block ID filter
        #[arg(long)]
        block: Option<String>,
        /// Space ID (defaults to this Run's conversation's Space)
        #[arg(long)]
        space: Option<String>,
        /// Maximum number of events to return (1-100)
        #[arg(long, value_parser = clap::value_parser!(u32).range(1..=100))]
        limit: Option<u32>,
        /// Print the raw JSON payload returned by the Hub
        #[arg(long)]
        json: bool,
    },
}
