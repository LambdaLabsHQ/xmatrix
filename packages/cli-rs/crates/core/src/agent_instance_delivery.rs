//! Which Hub deliveries this connection acknowledges and drops before any
//! runtime sees them: its own echoes, the summon that spawned it, orientation,
//! and catch-up its first prompt already carried. Orientation is not lost with
//! the turn it must not start: it is kept here for the run's next one.

use std::collections::{BTreeMap, HashMap, VecDeque};
use std::sync::{Mutex, OnceLock};

use crate::protocol::{
    AgentInstanceJoinEditWatermark, AgentInstanceServerMessage, CHANNEL_ACTIVITY_PROVENANCE,
    ChannelMessage, SerializedAgent, channel_page_co_write, cross_channel_reply_source,
    is_work_activity,
};

/// Who this connection is as a channel author.
///
/// Both halves are needed to recognise this connection's own echo. The identity
/// is the Agent profile, which every live Instance of one Agent shares, so
/// matching on it alone makes two Instances of the same Agent deaf to each
/// other — each reads the other's message as its own echo and drops it. The
/// Instance is what makes an echo *mine*.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct RegisteredAuthor {
    identity_id: String,
    instance_id: String,
}

impl RegisteredAuthor {
    pub(crate) fn is_instance(&self, instance_id: &str) -> bool {
        self.instance_id == instance_id
    }
}

/// The author registration assigned, when it assigned one.
///
/// `None` when registration named no Instance. That connection has nothing in
/// the channel that could echo back: the hub refuses an Agent append that
/// cannot name its exact live Instance, so it cannot have authored the message
/// being delivered.
pub(crate) fn registered_author_from(agent: &SerializedAgent) -> Option<RegisteredAuthor> {
    let instance_id = agent
        .instance_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())?;
    Some(RegisteredAuthor {
        identity_id: agent.id.clone(),
        instance_id: instance_id.to_string(),
    })
}

/// Who caused a channel delivery: the latest collaborative editor when the
/// message was edited in place, otherwise its original author.
fn effective_delivery_actor(message: &ChannelMessage) -> &crate::protocol::MessageSender {
    message.edited_by.as_ref().unwrap_or(&message.from)
}

/// The hub fans every committed channel message back to all live sockets on
/// the channel, including the sender's own, and flags any delivery to a busy
/// instance with `interrupt_requested`. Without this shared filter an agent
/// that runs `xmatrix send` mid-turn receives its own echo and cancels its own
/// active turn. Every runtime consumes deliveries through this connection, so
/// the echo is acknowledged and dropped here instead of per-runtime guards.
/// History replay is not filtered: an instance's own messages remain valid
/// replayed context and never carry an interrupt.
///
/// Scoped to the Instance, not the Agent. Two live Instances of one Agent are
/// separate participants that must hear each other; matching the profile id
/// alone silently dropped every message they sent one another, which is how two
/// of them spent an afternoon writing the same change twice.
///
/// Collaborative in-place edits preserve the original `from` author and record
/// the editor in `edited_by`. A human or peer editing this Instance's own block
/// must wake this Instance rather than be dropped as an echo, while this
/// Instance editing someone else's block still counts as its own echo.
fn live_channel_delivery_is_own_echo(
    server_msg: &AgentInstanceServerMessage,
    registered_author: Option<&RegisteredAuthor>,
) -> bool {
    let Some(author) = registered_author else {
        return false;
    };
    matches!(
        server_msg,
        AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
            if {
                let actor = effective_delivery_actor(message);
                actor.kind == "agent"
                    && actor
                        .identity_id
                        .as_deref()
                        .is_some_and(|identity| sender_identity_is(identity, &author.identity_id))
                    && actor.instance_id.as_deref() == Some(author.instance_id.as_str())
            }
    )
}

/// A reply to a cross-Channel link comes back into the link's Channel under the
/// link owner's name, so its sender never names the Instance that wrote it; the
/// relay names that Instance in its metadata instead. An Instance answering its
/// own link already knows its answer: live, it would interrupt the running
/// turn, and replayed as connect-time catch-up (after a restart) it would start
/// a turn about itself. Unlike an ordinary own message, the relay is not
/// context either, so both frames drop it.
///
/// Matched on the Instance id alone: the relay's Agent id is the sender
/// snapshot's, which for a registration-backed Run need not equal the id
/// registration confirmed here.
fn delivery_is_own_cross_channel_reply(
    server_msg: &AgentInstanceServerMessage,
    registered_author: Option<&RegisteredAuthor>,
) -> bool {
    let Some(author) = registered_author else {
        return false;
    };
    let message = match server_msg {
        AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
        | AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } => message,
        _ => return false,
    };
    cross_channel_reply_source(message.metadata.as_ref())
        .and_then(|relay| relay.replier_instance_id)
        .as_deref()
        == Some(author.instance_id.as_str())
}

/// The hub's product sender presentation stamps an Agent's `identity_id` as
/// `agent:<agent id>` whenever the id is not already `agent:`-prefixed — which
/// a Channel-summoned Instance's id never is — while registration confirms the
/// bare id. Both spellings name the same Agent.
fn sender_identity_is(sender_identity: &str, agent_id: &str) -> bool {
    sender_identity == agent_id
        || sender_identity
            .strip_prefix("agent:")
            .is_some_and(|bare| bare == agent_id)
}

/// Channel message that summoned this run, when the daemon spawned it.
///
/// The summoning message reaches the instance as its initial prompt instead of
/// through live delivery, so nothing acknowledges it. The hub keeps the agent's
/// channel cursor parked below that message, and every reconnect catch-up — plus
/// every later instance of the same agent — replays it and its whole backlog as
/// new work. Acknowledging it once on arrival lets the cursor move past it.
pub(crate) fn spawn_initial_message_id() -> Option<String> {
    crate::run_env::var("XMATRIX_INITIAL_MESSAGE_ID")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

/// The summoning message, when it is still served to the run it spawned.
///
/// A summon commits before the instance it spawns exists, so it can never
/// arrive as a live `ChannelMessageReceived`: the only frame that ever carries
/// it is the connect-time `ChannelHistoryReplay` catch-up. Matching live
/// delivery alone therefore never fired for the case this guard exists for, and
/// the instance re-received its own summon as a fresh task.
///
/// A hub that parks the summoned agent's cursor never replays it at all; this
/// stays as the client-side half of that invariant, for hubs that do not.
fn delivery_is_spawn_summon_echo(
    server_msg: &AgentInstanceServerMessage,
    initial_message_id: Option<&str>,
) -> bool {
    let Some(initial_message_id) = initial_message_id else {
        return false;
    };
    match server_msg {
        // A live in-place edit of the summoning message after spawn is new work,
        // not an echo of the original summon prompt.
        AgentInstanceServerMessage::ChannelMessageReceived { message, .. } => {
            message.message_id == initial_message_id && message.edited_at.is_none()
        }
        AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } => {
            message.message_id == initial_message_id
        }
        _ => false,
    }
}

/// Orientation the hub is serving rather than work it is assigning.
///
/// A fresh join's history window and the hub's own system facts about the
/// channel are both context: the instance should know them, and it should not
/// act on them. They are still acknowledged so the cursor advances and they are
/// never served again — only the turn is skipped, and
/// [`keep_context_for_next_turn`] holds them for the turn that does run.
///
/// An absent intent means work. A hub that predates the field must keep having
/// its deliveries executed rather than silently dropped, so this can only ever
/// remove spurious turns, never real ones.
fn delivery_is_context_only(server_msg: &AgentInstanceServerMessage) -> bool {
    let intent = match server_msg {
        AgentInstanceServerMessage::ChannelMessageReceived {
            delivery_intent, ..
        }
        | AgentInstanceServerMessage::ChannelHistoryReplay {
            delivery_intent, ..
        } => delivery_intent.as_deref(),
        _ => None,
    };
    intent == Some("context")
}

/// Whether this connection acknowledges a delivery and drops it, so that no
/// runtime ever sees it.
///
/// This is a cross-layer contract, not a classification: everything that
/// survives here is work, and a runtime may cancel whatever turn is currently
/// running to take it (see `event_requests_active_turn_interrupt`). Orientation
/// therefore has to be separated from work *here* — a runtime cannot recover
/// the distinction later, because catch-up frames carry no interrupt flag to
/// weigh.
///
/// Named and tested as one decision on purpose. Assembling the same three
/// predicates inline at the call site left the combination unnamed and
/// unverified, so reordering the reader could quietly let orientation through
/// as an interrupting task. Bypassing this now takes deleting the call.
pub(crate) fn delivery_is_acknowledged_and_dropped(
    server_msg: &AgentInstanceServerMessage,
    registered_author: Option<&RegisteredAuthor>,
    spawn_initial_message_id: Option<&str>,
) -> bool {
    // These Hub-authored controls start no harness turn, but the run loop must
    // consume them to join/leave the page. This includes context replay at startup.
    if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
    | AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } = server_msg
        && channel_page_co_write(message).is_some()
    {
        return false;
    }
    live_channel_delivery_is_own_echo(server_msg, registered_author)
        || delivery_is_own_cross_channel_reply(server_msg, registered_author)
        || delivery_is_spawn_summon_echo(server_msg, spawn_initial_message_id)
        || delivery_is_context_only(server_msg)
        || delivery_was_carried_by_prompt(server_msg, PROMPT_CARRIED_HISTORY.get())
}

/// How much orientation one channel holds for the next turn. A run that stays
/// idle through more than this reads the channel itself; the newest is what
/// tells it how things stand.
const CONTEXT_FOR_NEXT_TURN_MAX: usize = 20;
const CONTEXT_HIGH_WATER_MAX_PER_CHANNEL: usize = 512;

#[derive(Default)]
struct ContextHighWater {
    /// Per `message_id`: `(highest_observed_entity_version, tombstoned)`.
    entries: HashMap<String, (Option<u64>, bool)>,
    order: VecDeque<String>,
}

impl ContextHighWater {
    fn accepts_and_record(&mut self, message_id: &str, version: Option<u64>, tombstoned: bool) -> bool {
        if let Some((old_ver, old_tomb)) = self.entries.get_mut(message_id) {
            if *old_tomb && !tombstoned {
                return false;
            }
            let accepts = match (*old_ver, version) {
                (Some(old), Some(new)) => new > old || (new == old && tombstoned && !*old_tomb),
                (Some(_), None) => tombstoned && !*old_tomb,
                (None, Some(_)) => true,
                (None, None) => tombstoned || !*old_tomb,
            };
            if !accepts {
                return false;
            }
            if let Some(new) = version {
                *old_ver = Some(old_ver.map_or(new, |old| old.max(new)));
            }
            if tombstoned {
                *old_tomb = true;
            }
            return true;
        }
        self.entries.insert(message_id.to_string(), (version, tombstoned));
        self.order.push_back(message_id.to_string());
        while self.order.len() > CONTEXT_HIGH_WATER_MAX_PER_CHANNEL {
            if let Some(evicted) = self.order.pop_front() {
                self.entries.remove(&evicted);
            }
        }
        true
    }
}

#[derive(Default)]
struct DeliveredEditWakeLru {
    versions: HashMap<(String, String), u64>,
    order: VecDeque<(String, String)>,
}

impl DeliveredEditWakeLru {
    fn accept(&mut self, key: (String, String), version: u64) -> bool {
        if self.versions.get(&key).is_some_and(|&prev| version <= prev) {
            return false;
        }
        if self.versions.insert(key.clone(), version).is_some() {
            self.order.retain(|existing| existing != &key);
        }
        self.order.push_back(key);
        while self.order.len() > DELIVERED_EDIT_WAKE_MAX {
            if let Some(evicted) = self.order.pop_front() {
                self.versions.remove(&evicted);
            }
        }
        true
    }
}

static CONTEXT_FOR_NEXT_TURN: OnceLock<Mutex<HashMap<String, VecDeque<ChannelMessage>>>> =
    OnceLock::new();
static CONTEXT_HIGH_WATER: OnceLock<Mutex<HashMap<String, ContextHighWater>>> = OnceLock::new();
static CONTEXT_EVICTED_COUNT: OnceLock<Mutex<HashMap<String, usize>>> = OnceLock::new();
static DELIVERED_EDIT_WAKE_VERSIONS: OnceLock<Mutex<DeliveredEditWakeLru>> = OnceLock::new();

const DELIVERED_EDIT_WAKE_MAX: usize = 256;

/// Returns `true` when `server_msg` is a duplicate edited `ChannelMessageReceived`
/// whose `(channel_id, message_id, wake_version)` was already accepted for
/// execution (for example across a live/join-catchup overlap, a silent save
/// following an already-handled wake, or a WebSocket reconnect).
/// Records newer versions so subsequent duplicates are suppressed.
pub(crate) fn accept_or_deduplicate_edit_wake(
    server_msg: &AgentInstanceServerMessage,
) -> bool {
    let AgentInstanceServerMessage::ChannelMessageReceived {
        message,
        wake_entity_version,
        ..
    } = server_msg
    else {
        return true;
    };
    if message.edited_at.is_none() {
        return true;
    }
    let Some(version) = wake_entity_version
        .filter(|&v| v >= 1)
        .or_else(|| message.entity_version.filter(|&v| v >= 1))
    else {
        return true;
    };
    let Ok(mut seen) = DELIVERED_EDIT_WAKE_VERSIONS
        .get_or_init(Default::default)
        .lock()
    else {
        return true;
    };
    let key = (message.channel_id.clone(), message.message_id.clone());
    seen.accept(key, version)
}

/// Whether a dropped delivery is orientation this run has not been shown.
///
/// `waterline` is the newest sequence this process accepted in the channel. A
/// replay at or below it was already served; a replay before any waterline is
/// the join window of a run that resumed its own session, which lived through
/// those messages. A peer's activity entries narrate its tool calls and a
/// thread's root copy repeats its parent, so neither says how the channel
/// stands.
fn context_is_new_to_this_run<'a>(
    server_msg: &'a AgentInstanceServerMessage,
    registered_author: Option<&RegisteredAuthor>,
    spawn_initial_message_id: Option<&str>,
    carried: Option<&PromptCarriedHistory>,
    waterline: Option<u64>,
) -> Option<&'a ChannelMessage> {
    let (message, live) = match server_msg {
        AgentInstanceServerMessage::ChannelMessageReceived { message, .. } => (message, true),
        AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } => (message, false),
        _ => return None,
    };
    let actor = effective_delivery_actor(message);
    let own = registered_author
        .is_some_and(|author| actor.instance_id.as_deref() == Some(author.instance_id.as_str()));
    let new = match (message.sequence, waterline) {
        (Some(sequence), Some(waterline)) => sequence > waterline,
        _ => live,
    };
    (delivery_is_context_only(server_msg)
        && new
        && !own
        && !delivery_is_own_cross_channel_reply(server_msg, registered_author)
        && !delivery_is_spawn_summon_echo(server_msg, spawn_initial_message_id)
        && !delivery_was_carried_by_prompt(server_msg, carried)
        && !message.message_id.starts_with("thread-root:")
        && message
            .metadata
            .as_ref()
            .and_then(|metadata| metadata.get("xmatrixProvenance")?.as_str())
            != Some(CHANNEL_ACTIVITY_PROVENANCE))
    .then_some(message)
}

/// Keep a dropped context delivery for the run's next turn.
///
/// The Hub marks a delivery context so that it starts no turn: a stop, reborn
/// or handoff it carries out itself, a model switch, a summon addressed to
/// another Agent, its own notices. Dropping it outright left every live peer
/// unaware that an Instance beside it had been stopped or replaced. The next
/// turn's input carries what is kept here ([`take_context_for_next_turn`]).
pub(crate) fn keep_context_for_next_turn(
    server_msg: &AgentInstanceServerMessage,
    registered_author: Option<&RegisteredAuthor>,
    spawn_initial_message_id: Option<&str>,
    waterline: Option<u64>,
) {
    let Some(message) = context_is_new_to_this_run(
        server_msg,
        registered_author,
        spawn_initial_message_id,
        PROMPT_CARRIED_HISTORY.get(),
        waterline,
    ) else {
        return;
    };
    push_context_entry(&message.channel_id, message, false);
}

/// Keep a live block mutation (`channel_message_updated`: edit, move, recall, or
/// delete) for the run's next turn so the Agent's input diff stream reflects
/// in-place changes by stable `message_id` without starting a spurious turn.
pub(crate) fn keep_updated_block_for_next_turn(
    channel_id: &str,
    message: &ChannelMessage,
    registered_author: Option<&RegisteredAuthor>,
) {
    if message.message_id.starts_with("thread-root:") || is_work_activity(message.metadata.as_ref())
    {
        return;
    }
    let is_tombstone = message.recalled_at.is_some() || message.deleted_at.is_some();
    if !is_tombstone && message.edited_at.is_none() && message.moved_at.is_none() {
        return;
    }
    // Own in-place edits and block moves are already confirmed via receipts.
    if !is_tombstone
        && registered_author.is_some_and(|author| {
            let actor = if crate::protocol::latest_mutation_is_move(message) {
                message.moved_by.as_ref()
            } else {
                message.edited_by.as_ref().or(Some(&message.from))
            };
            actor
                .and_then(|sender| sender.instance_id.as_deref())
                == Some(author.instance_id.as_str())
        })
    {
        return;
    }
    push_context_entry(channel_id, message, true);
}

fn push_context_entry(channel_id: &str, message: &ChannelMessage, replace_existing: bool) {
    let incoming_tombstone = message.recalled_at.is_some() || message.deleted_at.is_some();
    if let Ok(mut high_water) = CONTEXT_HIGH_WATER.get_or_init(Default::default).lock() {
        let tracker = high_water.entry(channel_id.to_string()).or_default();
        if !tracker.accepts_and_record(&message.message_id, message.entity_version, incoming_tombstone) {
            return;
        }
    }
    let Ok(mut kept) = CONTEXT_FOR_NEXT_TURN.get_or_init(Default::default).lock() else {
        return;
    };
    let channel = kept.entry(channel_id.to_string()).or_default();
    if let Some(existing) = channel
        .iter_mut()
        .find(|held| held.message_id == message.message_id)
    {
        if replace_existing {
            *existing = message.clone();
        }
        return;
    }
    if channel.len() == CONTEXT_FOR_NEXT_TURN_MAX {
        channel.pop_front();
        if let Ok(mut evicted) = CONTEXT_EVICTED_COUNT.get_or_init(Default::default).lock() {
            *evicted.entry(channel_id.to_string()).or_default() += 1;
        }
    }
    channel.push_back(message.clone());
}

/// The context `channel_id` saw since this run's last turn there, oldest first.
/// Taking it empties it: each message is shown to the run once.
pub fn take_context_for_next_turn(channel_id: &str) -> Vec<ChannelMessage> {
    CONTEXT_FOR_NEXT_TURN
        .get()
        .and_then(|kept| kept.lock().ok()?.remove(channel_id))
        .map(Vec::from)
        .unwrap_or_default()
}

/// How many context/block-diff entries for `channel_id` were evicted due to
/// queue overflow since the last turn, resetting the counter.
pub fn take_context_evicted_count(channel_id: &str) -> usize {
    CONTEXT_EVICTED_COUNT
        .get()
        .and_then(|evicted| evicted.lock().ok()?.remove(channel_id))
        .unwrap_or(0)
}

/// The newest channel message this run's first prompt already carried,
/// together with optional launch-snapshot edit watermarks so `join_channel`
/// catches up any block edited in place between the snapshot and join.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct PromptCarriedHistory {
    pub channel_id: String,
    pub through_sequence: u64,
    pub content_revision: Option<u64>,
    pub snapshot_at: Option<String>,
    pub snapshot_from_sequence: Option<u64>,
    pub edited_versions: Option<BTreeMap<String, u64>>,
}

/// The edit-catchup watermark for `channel_id` from the launch snapshot, when
/// the Hub supplied one. Omitted for older Hubs so `inlineJoinChannel` stays
/// strictly backward-compatible.
pub(crate) fn join_edit_watermark(
    channel_id: &str,
    carried: Option<&PromptCarriedHistory>,
) -> AgentInstanceJoinEditWatermark {
    let Some(carried) = carried.filter(|carried| carried.channel_id == channel_id) else {
        return AgentInstanceJoinEditWatermark::default();
    };
    AgentInstanceJoinEditWatermark {
        after_content_revision: carried.content_revision,
        edited_after: carried.snapshot_at.clone(),
        snapshot_from_sequence: carried.snapshot_from_sequence,
        edited_versions: carried
            .edited_versions
            .clone()
            .filter(|versions| !versions.is_empty()),
        edit_catchup_cursor: None,
    }
}

pub(crate) static PROMPT_CARRIED_HISTORY: OnceLock<PromptCarriedHistory> = OnceLock::new();

/// Record the channel history read into the first prompt, before joining.
///
/// A run woken with join limit 0 reads the channel itself, then joins; the hub
/// still serves connect-time catch-up from the agent's durable cursor, which a
/// previous instance of the same agent may have left far behind. Without this,
/// that backlog arrives a second time as fresh tasks — a stopped instance's
/// `/kill all` or summon, hours old, re-executed by its successor.
pub fn record_prompt_carried_history(channel_id: &str, through_sequence: u64) {
    record_prompt_carried_history_snapshot(PromptCarriedHistory {
        channel_id: channel_id.to_string(),
        through_sequence,
        ..Default::default()
    });
}

/// Record the channel history read into the first prompt together with the
/// Hub's edit-catchup snapshot watermark (`contentRevision`, `snapshotAt`,
/// `snapshotFromSequence`, `editedVersions`).
pub fn record_prompt_carried_history_snapshot(carried: PromptCarriedHistory) {
    if let Some(versions) = carried.edited_versions.as_ref()
        && let Ok(mut seen) = DELIVERED_EDIT_WAKE_VERSIONS
            .get_or_init(Default::default)
            .lock()
    {
        for (message_id, &version) in versions {
            if version < 1 {
                continue;
            }
            let key = (carried.channel_id.clone(), message_id.clone());
            seen.accept(key, version);
        }
    }
    let _ = PROMPT_CARRIED_HISTORY.set(carried);
}

/// The join floor this run can vouch for in `channel_id`: the newest message
/// its first prompt carried. Another channel's read says nothing here.
pub(crate) fn join_after_sequence(
    channel_id: &str,
    carried: Option<&PromptCarriedHistory>,
) -> Option<u64> {
    carried
        .filter(|carried| carried.channel_id == channel_id)
        .map(|carried| carried.through_sequence)
}

/// Catch-up the first prompt already showed this run as read-only history.
///
/// Only replay frames qualify: a live delivery is new by construction, even
/// when its sequence is not. A replay frame carrying a newer `entity_version`
/// than the prompt snapshot saw for that block is also new work.
fn delivery_was_carried_by_prompt(
    server_msg: &AgentInstanceServerMessage,
    carried: Option<&PromptCarriedHistory>,
) -> bool {
    let (Some(carried), AgentInstanceServerMessage::ChannelHistoryReplay { message, .. }) =
        (carried, server_msg)
    else {
        return false;
    };
    if message.channel_id != carried.channel_id {
        return false;
    }
    let Some(sequence) = message.sequence else {
        return false;
    };
    if sequence > carried.through_sequence {
        return false;
    }
    if message.edited_at.is_some()
        && let Some(current_version) = message.entity_version
        && let Some(from_seq) = carried.snapshot_from_sequence
        && sequence >= from_seq
    {
        let seen_version = carried
            .edited_versions
            .as_ref()
            .and_then(|versions| versions.get(&message.message_id).copied())
            .unwrap_or(1);
        if current_version > seen_version {
            return false;
        }
    }
    true
}

#[cfg(test)]
pub(crate) mod tests {
    use std::collections::BTreeMap;

    use crate::protocol::{AgentInstanceServerMessage as Srv, ChannelMessage, MessageSender};
    use crate::test_support::{SplitMix64, channel_msg, received_msg, replay_msg, test_agent};

    use super::*;

    fn opt(s: &str) -> Option<&str> {
        (!s.is_empty()).then_some(s)
    }

    fn author(id: &str, inst: &str) -> RegisteredAuthor {
        RegisteredAuthor {
            identity_id: id.into(),
            instance_id: inst.into(),
        }
    }

    fn with_inst(mut msg: ChannelMessage, inst: Option<&str>) -> ChannelMessage {
        msg.from.instance_id = inst.map(str::to_string);
        msg
    }

    fn edited(
        mut base: ChannelMessage,
        version: u64,
        by: Option<(&str, &str, Option<&str>)>,
    ) -> ChannelMessage {
        base.entity_version = Some(version);
        base.edited_at = Some("2026-12-03T14:36:17Z".into());
        base.edited_by = by.map(|(kind, id, inst)| MessageSender {
            identity_id: Some(id.into()),
            kind: kind.into(),
            label: id.into(),
            user_id: String::new(),
            email: String::new(),
            agent_name: (kind == "agent").then(|| "antigravity".into()),
            instance_id: inst.map(str::to_string),
            ..channel_msg("x", None, kind, None, "").from
        });
        base
    }

    fn frame(msg: ChannelMessage, live: bool, intent: Option<&str>) -> Srv {
        if live {
            received_msg(msg, intent)
        } else {
            replay_msg(msg, intent)
        }
    }

    fn ctx_frame(id: &str, ch: &str, seq: u64, body: &str, live: bool) -> Srv {
        let mut msg = channel_msg(id, Some(seq), "user", Some("user:1"), body);
        msg.channel_id = ch.into();
        frame(msg, live, Some("context"))
    }

    #[test]
    fn own_echo_collaborative_edits_relays_and_summons() {
        let me = author("agent:1", "instance-1");
        let pref = author("chan-1:1", "chan-1:1");
        let regs = [None, Some(&me), Some(&pref)];
        for (idx, (kind, id, inst, rk, live, want)) in [
            ("agent", "agent:1", "instance-1", 1, true, true),
            ("agent", "agent:2", "instance-1", 1, true, false),
            ("user", "agent:1", "instance-1", 1, true, false),
            ("agent", "", "instance-1", 1, true, false),
            ("agent", "agent:1", "instance-1", 0, true, false),
            ("agent", "agent:1", "instance-2", 1, true, false),
            ("agent", "agent:1", "", 1, true, false),
            ("agent", "agent:chan-1:1", "chan-1:1", 2, true, true),
            ("agent", "agent:chan-1:2", "chan-1:1", 2, true, false),
            ("agent", "agent:chan-1:1", "chan-1:2", 2, true, false),
            ("agent", "agent:1", "instance-1", 1, false, false),
        ]
        .into_iter()
        .enumerate()
        {
            let reg = regs[rk];
            let msg = with_inst(channel_msg("m1", Some(3), kind, opt(id), "hi"), opt(inst));
            let f = frame(msg, live, None);
            assert_eq!(live_channel_delivery_is_own_echo(&f, reg), want, "c{idx}");
            assert_eq!(
                delivery_is_acknowledged_and_dropped(&f, reg, None),
                want,
                "d{idx}"
            );
        }

        let mut agent = test_agent("instance-1");
        assert_eq!(registered_author_from(&agent), Some(me.clone()));
        for invalid in [Some("   ".into()), None] {
            agent.instance_id = invalid;
            assert_eq!(registered_author_from(&agent), None);
        }

        let cme = author("chan-1:4", "chan-1:4");
        let own = with_inst(
            channel_msg("m1", Some(3), "agent", Some("agent:chan-1:4"), "x"),
            Some("chan-1:4"),
        );
        let hum = channel_msg("m2", Some(4), "user", Some("user:daniel"), "x");
        for (base, ver, by, want) in [
            (own.clone(), 2, ("user", "user:daniel", None), false),
            (own, 3, ("agent", "agent:chan-1:2", Some("chan-1:2")), false),
            (hum, 2, ("agent", "agent:chan-1:4", Some("chan-1:4")), true),
        ] {
            let f = received_msg(edited(base, ver, Some(by)), None);
            assert_eq!(live_channel_delivery_is_own_echo(&f, Some(&cme)), want);
            assert_eq!(
                delivery_is_acknowledged_and_dropped(&f, Some(&cme), None),
                want
            );
        }

        let rme = author("registration-agent-7", "chan-1:6");
        let relay = |inst: &str, kind: &str, live: bool| {
            let mut m = channel_msg("link-reply:r-1", Some(9), "user", Some("user:o"), "hi");
            m.metadata = Some(serde_json::json!({
                "xmatrixProvenance": "cross_channel_reply",
                "crossChannelReply": {
                    "sourceChannelId": "ch-2", "sourceMessageId": "r-1", "linkMessageId": "l-1",
                    "replierKind": kind, "replierAgentId": inst, "replierInstanceId": inst,
                },
            }));
            frame(m, live, None)
        };
        for (inst, kind, live, has_reg, want) in [
            ("chan-1:6", "agent", true, true, true),
            ("chan-1:6", "agent", false, true, true),
            ("chan-1:7", "agent", true, true, false),
            ("chan-1:6", "user", true, true, false),
            ("chan-1:6", "agent", true, false, false),
        ] {
            let reg = has_reg.then_some(&rme);
            let f = relay(inst, kind, live);
            assert_eq!(delivery_is_own_cross_channel_reply(&f, reg), want);
            assert_eq!(delivery_is_acknowledged_and_dropped(&f, reg, None), want);
        }

        let sum = channel_msg("msg-1", Some(3), "user", Some("user:1"), "@agent fix");
        let oth = channel_msg("msg-2", Some(4), "user", Some("user:1"), "next");
        for (f, sid, want) in [
            (received_msg(sum.clone(), None), Some("msg-1"), true),
            (replay_msg(sum.clone(), None), Some("msg-1"), true),
            (received_msg(sum.clone(), None), None, false),
            (received_msg(oth, None), Some("msg-1"), false),
            (
                received_msg(edited(sum, 2, None), None),
                Some("msg-1"),
                false,
            ),
        ] {
            assert_eq!(delivery_is_spawn_summon_echo(&f, sid), want);
            assert_eq!(
                delivery_is_acknowledged_and_dropped(&f, Some(&me), sid),
                want
            );
        }
    }

    #[test]
    fn prompt_carried_history_watermarks_and_edit_wake_dedup() {
        let hist = |ch: &str| PromptCarriedHistory {
            channel_id: ch.into(),
            through_sequence: 23,
            ..Default::default()
        };
        let (c1, c2) = (hist("ch-1"), hist("ch-2"));
        assert_eq!(join_after_sequence("ch-1", Some(&c1)), Some(23));
        assert_eq!(join_after_sequence("ch-2", Some(&c1)), None);
        assert_eq!(join_after_sequence("ch-1", None), None);

        for (seq, live, h, want) in [
            (17, false, Some(&c1), true),
            (23, false, Some(&c1), true),
            (24, false, Some(&c1), false),
            (17, false, None, false),
            (17, false, Some(&c2), false),
            (17, true, Some(&c1), false),
        ] {
            let msg = channel_msg("msg-17", Some(seq), "user", Some("user:1"), "/kill");
            assert_eq!(
                delivery_was_carried_by_prompt(&frame(msg, live, None), h),
                want
            );
        }

        let snap = PromptCarriedHistory {
            channel_id: "ch-1".into(),
            through_sequence: 2,
            content_revision: Some(2),
            snapshot_at: Some("2026-12-14T15:00:35.100Z".into()),
            snapshot_from_sequence: Some(1),
            edited_versions: Some(BTreeMap::from([("msg-2".into(), 2)])),
        };
        let m1 = edited(
            channel_msg("msg-1", Some(1), "user", Some("u1"), "n"),
            2,
            None,
        );
        let m2 = edited(
            channel_msg("msg-2", Some(2), "user", Some("u1"), "o"),
            2,
            None,
        );
        assert!(!delivery_was_carried_by_prompt(
            &replay_msg(m1, None),
            Some(&snap)
        ));
        assert!(delivery_was_carried_by_prompt(
            &replay_msg(m2, None),
            Some(&snap)
        ));

        let wm = join_edit_watermark("ch-1", Some(&snap));
        assert_eq!(wm.after_content_revision, Some(2));
        assert_eq!(wm.edited_after.as_deref(), Some("2026-12-14T15:00:35.100Z"));
        assert_eq!(wm.snapshot_from_sequence, Some(1));
        assert_eq!(
            wm.edited_versions.as_ref().and_then(|v| v.get("msg-2")),
            Some(&2)
        );
        assert_eq!(join_edit_watermark("ch-2", Some(&snap)), Default::default());

        let wake = |ch: &str, id: &str, ver: u64, wv: Option<u64>| {
            let mut m = edited(channel_msg(id, Some(1), "user", Some("u1"), "e"), ver, None);
            m.channel_id = ch.into();
            let mut f = received_msg(m, None);
            if let Srv::ChannelMessageReceived {
                wake_entity_version,
                ..
            } = &mut f
            {
                *wake_entity_version = wv;
            }
            f
        };
        for (ver, wv, want) in [
            (2, None, true),
            (2, None, false),
            (3, None, true),
            (4, Some(3), false),
            (5, None, true),
        ] {
            let f = wake("ch-dedup", "m-dedup", ver, wv);
            assert_eq!(accept_or_deduplicate_edit_wake(&f), want);
        }

        record_prompt_carried_history_snapshot(PromptCarriedHistory {
            channel_id: "ch-seed".into(),
            through_sequence: 2,
            edited_versions: Some(BTreeMap::from([("m-seed".into(), 2)])),
            ..Default::default()
        });
        assert!(!accept_or_deduplicate_edit_wake(&wake(
            "ch-seed", "m-seed", 2, None
        )));
        assert!(accept_or_deduplicate_edit_wake(&wake(
            "ch-seed", "m-seed", 3, None
        )));
    }

    #[test]
    fn context_routing_queue_bounds_and_freshness_filters() {
        let peer = channel_msg("msg-1", Some(4), "agent", Some("agent:2"), "peer");
        let me = author("agent:1", "instance-1");
        for (live, intent, want) in [
            (false, Some("context"), true),
            (true, Some("context"), true),
            (false, Some("work"), false),
            (false, None, false),
        ] {
            let f = frame(peer.clone(), live, intent);
            assert_eq!(delivery_is_context_only(&f), want);
            assert_eq!(
                delivery_is_acknowledged_and_dropped(&f, Some(&me), None),
                want
            );
        }

        for (live, active, kind, want_drop) in [
            (false, false, "system", false),
            (false, true, "system", false),
            (true, false, "system", false),
            (true, true, "system", false),
            (false, true, "user", true),
            (true, true, "user", true),
        ] {
            let mut m = channel_msg("page-ctrl", Some(7), kind, Some("user:1"), "Co-write");
            m.channel_id = "ch-page".into();
            m.metadata = Some(serde_json::json!({
                "xmatrixProvenance": "system_fact", "xmatrixSystemNotice": true,
                "xmatrixPageCoWrite": { "version": 1, "spaceId": "s", "pageId": "p", "active": active }
            }));
            let f = frame(m, live, Some("context"));
            assert_eq!(
                delivery_is_acknowledged_and_dropped(&f, None, None),
                want_drop
            );
        }

        let ch = "ch-context-stop";
        let _ = take_context_for_next_turn(ch);
        let live_stop = ctx_frame("stop-1", ch, 7, "@codex:2:stop out of scope", true);
        let rep_stop = ctx_frame("stop-1", ch, 7, "@codex:2:stop out of scope", false);
        assert!(delivery_is_acknowledged_and_dropped(&live_stop, None, None));
        keep_context_for_next_turn(&live_stop, None, None, Some(6));
        keep_context_for_next_turn(&rep_stop, None, None, Some(6));
        let kept = take_context_for_next_turn(ch);
        assert_eq!(kept.len(), 1);
        assert_eq!(kept[0].body, "@codex:2:stop out of scope");
        assert!(take_context_for_next_turn(ch).is_empty());

        let bounded = "ch-context-bound";
        let _ = take_context_for_next_turn(bounded);
        for seq in 1..=25 {
            let f = ctx_frame(&format!("notice-{seq}"), bounded, seq, "n", true);
            keep_context_for_next_turn(&f, None, None, None);
        }
        let kept = take_context_for_next_turn(bounded);
        assert_eq!(kept.len(), 20);
        assert_eq!(
            (kept[0].message_id.as_str(), kept[19].message_id.as_str()),
            ("notice-6", "notice-25")
        );

        let reg = registered_author_from(&test_agent("instance-1")).unwrap();
        let is_new = |f: &Srv, wl| {
            context_is_new_to_this_run(f, Some(&reg), Some("summon-1"), None, wl).is_some()
        };
        let stop = |live| ctx_frame("stop-1", "ch-1", 7, "@codex:2:stop", live);
        for (live, wl, want) in [
            (true, Some(6), true),
            (true, None, true),
            (false, Some(6), true),
            (false, Some(7), false),
            (false, None, false),
        ] {
            assert_eq!(is_new(&stop(live), wl), want);
        }
        let non_ctx = received_msg(channel_msg("m", Some(1), "user", Some("u1"), "hi"), None);
        assert!(!is_new(&non_ctx, None));

        for edit in [
            (|m: &mut ChannelMessage| m.from.instance_id = Some("instance-1".into()))
                as fn(&mut ChannelMessage),
            |m| m.message_id = "summon-1".into(),
            |m| m.message_id = "thread-root:stop-1".into(),
            |m| {
                m.metadata = Some(serde_json::json!({
                    "xmatrixProvenance": "activity",
                    "xmatrixActivity": { "kind": "pull_request", "repository": "a/b", "number": 1, "url": "https://github.com/a/b/pull/1" },
                }));
            },
        ] {
            let mut f = stop(true);
            if let Srv::ChannelMessageReceived { message, .. } = &mut f {
                edit(message);
            }
            assert!(!is_new(&f, None));
        }

        let hist = PromptCarriedHistory {
            channel_id: "ch-1".into(),
            through_sequence: 7,
            ..Default::default()
        };
        assert!(
            context_is_new_to_this_run(&stop(false), Some(&reg), None, Some(&hist), Some(3))
                .is_none()
        );
    }

    #[test]
    fn updated_blocks_coalesce_skip_own_moves_track_evictions_and_keep_tombstones() {
        let ch = "channel-block-diffs";
        let _ = take_context_for_next_turn(ch);
        let me = author("agent:1", "instance-1");
        let blk = |id: &str, seq, ver: Option<u64>, body: &str| {
            let mut m = channel_msg(id, Some(seq), "user", Some("user:1"), body);
            m.channel_id = ch.into();
            m.entity_version = ver;
            m.edited_at = Some("2026-08-17T00:01:00Z".into());
            m
        };

        keep_updated_block_for_next_turn(ch, &blk("block-1", 10, Some(2), "v2"), Some(&me));
        keep_updated_block_for_next_turn(ch, &blk("block-1", 10, Some(1), "stale"), Some(&me));
        keep_updated_block_for_next_turn(ch, &blk("block-1", 10, Some(3), "v3"), Some(&me));

        let mut own = with_inst(blk("block-own", 11, Some(2), "mine"), Some("instance-1"));
        own.from.kind = "agent".into();
        own.from.identity_id = Some("agent:1".into());
        keep_updated_block_for_next_turn(ch, &own, Some(&me));

        let mut del = own;
        del.message_id = "block-del".into();
        del.body.clear();
        del.edited_at = None;
        del.deleted_at = Some("2026-08-17T00:03:00Z".into());
        keep_updated_block_for_next_turn(ch, &del, Some(&me));

        let kept = take_context_for_next_turn(ch);
        assert_eq!(kept.len(), 2);
        assert_eq!(
            (kept[0].message_id.as_str(), kept[0].body.as_str()),
            ("block-1", "v3")
        );
        assert_eq!(kept[0].entity_version, Some(3));
        assert_eq!(kept[1].message_id, "block-del");
        assert!(kept[1].deleted_at.is_some());

        let mut mv = blk("block-moved", 9, Some(2), "note");
        mv.moved_at = Some("2026-08-17T00:04:10Z".into());
        mv.after_message_id = Some("block-1".into());
        mv.moved_by = Some(MessageSender {
            instance_id: Some("other".into()),
            ..mv.from.clone()
        });
        keep_updated_block_for_next_turn(ch, &mv, Some(&me));

        mv.message_id = "block-moved-by-me".into();
        mv.moved_by.as_mut().unwrap().instance_id = Some("instance-1".into());
        keep_updated_block_for_next_turn(ch, &mv, Some(&me));

        let moved = take_context_for_next_turn(ch);
        assert_eq!(moved.len(), 1);
        assert_eq!(moved[0].message_id, "block-moved");
        assert_eq!(moved[0].after_message_id.as_deref(), Some("block-1"));

        let ev_ch = "channel-eviction-tracking";
        let _ = take_context_for_next_turn(ev_ch);
        let _ = take_context_evicted_count(ev_ch);
        for i in 0..(CONTEXT_FOR_NEXT_TURN_MAX + 3) {
            let mut m = blk(&format!("evict-{i}"), i as u64 + 1, Some(2), "edit");
            m.channel_id = ev_ch.into();
            keep_updated_block_for_next_turn(ev_ch, &m, None);
        }
        assert_eq!(take_context_evicted_count(ev_ch), 3);
        assert_eq!(take_context_evicted_count(ev_ch), 0);
        assert_eq!(
            take_context_for_next_turn(ev_ch).len(),
            CONTEXT_FOR_NEXT_TURN_MAX
        );

        // Seeded property check: entity_version is monotonic and tombstones never resurrect.
        let mono = "channel-monotonic-context";
        let _ = take_context_for_next_turn(mono);
        let mut rng = SplitMix64::new(0x5eed_d311_e001);
        let (mut expected_ver, mut tombstoned) = (None::<u64>, false);
        for step in 0..40 {
            let ver = (step % 7 != 0).then(|| (rng.range(12) + 1) as u64);
            let mut m = blk("blk-mono", 1, ver, &format!("body-{step}"));
            m.channel_id = mono.into();
            if !tombstoned && step == 20 {
                m.entity_version = Some(expected_ver.unwrap_or(0) + 1);
                m.body.clear();
                m.recalled_at = Some("2026-08-17T00:06:05Z".into());
                expected_ver = m.entity_version;
                tombstoned = true;
            } else if !tombstoned
                && let Some(v) = ver
                && expected_ver.is_none_or(|cur| v > cur)
            {
                expected_ver = Some(v);
            }
            keep_updated_block_for_next_turn(mono, &m, None);
        }
        let kept = take_context_for_next_turn(mono);
        assert_eq!(kept.len(), 1);
        assert_eq!(kept[0].entity_version, expected_ver);
        assert!(kept[0].recalled_at.is_some());
    }
}
