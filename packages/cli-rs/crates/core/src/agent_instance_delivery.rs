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
    use crate::agent_instance_connection::tests::trace_test_agent;
    use crate::protocol::{AgentInstanceServerMessage, ChannelMessage, MessageSender};

    use super::{
        PromptCarriedHistory, RegisteredAuthor, context_is_new_to_this_run,
        delivery_is_acknowledged_and_dropped, delivery_is_context_only,
        delivery_is_own_cross_channel_reply, delivery_is_spawn_summon_echo,
        delivery_was_carried_by_prompt, join_after_sequence, keep_context_for_next_turn,
        live_channel_delivery_is_own_echo, registered_author_from, take_context_for_next_turn,
    };

    fn live_channel_message_from(
        kind: &str,
        identity_id: Option<&str>,
    ) -> AgentInstanceServerMessage {
        live_channel_message_from_instance(kind, identity_id, Some("instance-1"))
    }

    /// Which Instance authored a test message. Agent senders always name one;
    /// `None` is the pre-rule history shape.
    fn sent_by_instance(message: ChannelMessage, instance_id: Option<&str>) -> ChannelMessage {
        ChannelMessage {
            from: MessageSender {
                instance_id: instance_id.map(str::to_string),
                ..message.from
            },
            ..message
        }
    }

    fn live_channel_message_from_instance(
        kind: &str,
        identity_id: Option<&str>,
        instance_id: Option<&str>,
    ) -> AgentInstanceServerMessage {
        AgentInstanceServerMessage::ChannelMessageReceived {
            message: sent_by_instance(
                test_channel_message(
                    "msg-1",
                    Some(3),
                    kind,
                    identity_id,
                    "hello",
                    "2026-08-04T00:00:00Z",
                ),
                instance_id,
            ),
            client_message_id: None,
            ack_required: Some(true),
            interrupt_requested: Some(true),
            steer_allowed: None,
            delivery_intent: None,
            prompt: None,
            wake_entity_version: None,
        }
    }

    /// One replay frame built in one place, so an intent test cannot drift
    /// from the frame declaration it is supposed to be exercising.
    pub(crate) fn replay_frame(
        message: ChannelMessage,
        delivery_intent: Option<&str>,
    ) -> AgentInstanceServerMessage {
        AgentInstanceServerMessage::ChannelHistoryReplay {
            message,
            ack_required: Some(true),
            delivery_intent: delivery_intent.map(str::to_string),
            prompt: None,
            interrupt_requested: None,
            steer_allowed: None,
        }
    }

    /// One message built in one place, so a frame test cannot drift from the
    /// declaration it is supposed to be exercising.
    pub(crate) fn test_channel_message(
        message_id: &str,
        sequence: Option<u64>,
        kind: &str,
        identity_id: Option<&str>,
        body: &str,
        sent_at: &str,
    ) -> ChannelMessage {
        crate::channel_fixtures::message(
            message_id,
            "ch-1",
            sequence,
            crate::channel_fixtures::sender(
                identity_id,
                kind,
                "sender",
                "user-1",
                "sender@example.com",
            ),
            body,
            sent_at,
        )
    }

    fn registered_author(identity_id: &str, instance_id: &str) -> RegisteredAuthor {
        RegisteredAuthor {
            identity_id: identity_id.into(),
            instance_id: instance_id.into(),
        }
    }

    #[test]
    fn own_live_echo_is_detected_only_for_the_registered_agent_instance() {
        let me = registered_author("agent:1", "instance-1");
        let own = live_channel_message_from("agent", Some("agent:1"));
        assert!(live_channel_delivery_is_own_echo(&own, Some(&me)));
        // A different agent, a human sender, and a sender without an identity
        // are all real deliveries.
        let peer = live_channel_message_from("agent", Some("agent:2"));
        assert!(!live_channel_delivery_is_own_echo(&peer, Some(&me)));
        let human = live_channel_message_from("user", Some("agent:1"));
        assert!(!live_channel_delivery_is_own_echo(&human, Some(&me)));
        let anonymous = live_channel_message_from("agent", None);
        assert!(!live_channel_delivery_is_own_echo(&anonymous, Some(&me)));
        // Before registration confirms an author nothing is filtered.
        assert!(!live_channel_delivery_is_own_echo(&own, None));
    }

    #[test]
    fn collaborative_edit_of_own_block_by_human_or_peer_is_not_own_echo() {
        let me = registered_author("chan-1:4", "chan-1:4");
        let mut human_edited =
            live_channel_message_from_instance("agent", Some("agent:chan-1:4"), Some("chan-1:4"));
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } =
            &mut human_edited
        {
            message.entity_version = Some(2);
            message.edited_at = Some("2026-12-03T14:36:17Z".into());
            message.edited_by = Some(MessageSender {
                identity_id: Some("user:daniel".into()),
                kind: "user".into(),
                label: "Daniel".into(),
                user_id: "daniel".into(),
                email: "daniel@example.com".into(),
                agent_name: None,
                instance_id: None,
                ..message.from.clone()
            });
        }
        assert!(!live_channel_delivery_is_own_echo(&human_edited, Some(&me)));
        assert!(!delivery_is_acknowledged_and_dropped(
            &human_edited,
            Some(&me),
            None
        ));

        let mut peer_edited =
            live_channel_message_from_instance("agent", Some("agent:chan-1:4"), Some("chan-1:4"));
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } = &mut peer_edited
        {
            message.entity_version = Some(3);
            message.edited_at = Some("2026-12-03T14:37:00Z".into());
            message.edited_by = Some(MessageSender {
                identity_id: Some("agent:chan-1:2".into()),
                kind: "agent".into(),
                label: "antigravity:2".into(),
                user_id: String::new(),
                email: String::new(),
                agent_name: Some("antigravity".into()),
                instance_id: Some("chan-1:2".into()),
                ..message.from.clone()
            });
        }
        assert!(!live_channel_delivery_is_own_echo(&peer_edited, Some(&me)));

        // Conversely, this instance editing a human's block is still its own echo.
        let mut own_edit_of_human = live_channel_message_from("user", Some("user:daniel"));
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } =
            &mut own_edit_of_human
        {
            message.entity_version = Some(2);
            message.edited_at = Some("2026-12-03T14:38:00Z".into());
            message.edited_by = Some(MessageSender {
                identity_id: Some("agent:chan-1:4".into()),
                kind: "agent".into(),
                label: "antigravity:4".into(),
                user_id: String::new(),
                email: String::new(),
                agent_name: Some("antigravity".into()),
                instance_id: Some("chan-1:4".into()),
                ..message.from.clone()
            });
        }
        assert!(live_channel_delivery_is_own_echo(
            &own_edit_of_human,
            Some(&me)
        ));
    }

    /// Production, 2026-09-30: `claude:6` replied to its own link in a thread
    /// and the relay into its birth Channel came back to it, first live
    /// (interrupting its turn), then as catch-up after a restart. Its
    /// registration-confirmed id need not equal the relay's Agent id.
    #[test]
    fn a_relayed_reply_to_its_own_link_is_dropped_live_and_on_catch_up() {
        let me = registered_author("registration-agent-7", "chan-1:6");
        let relay_message = |instance: &str, kind: &str| {
            let mut message = test_channel_message(
                "link-reply:r-1",
                Some(9),
                "user",
                Some("user:owner-1"),
                "hi",
                "2026-09-30T20:26:42Z",
            );
            message.metadata = Some(serde_json::json!({
                "xmatrixProvenance": "cross_channel_reply",
                "crossChannelReply": {
                    "sourceChannelId": "chan-2", "sourceMessageId": "r-1", "linkMessageId": "l-1",
                    "replierKind": kind, "replierAgentId": instance, "replierInstanceId": instance,
                },
            }));
            message
        };
        let live =
            |instance: &str, kind: &str| AgentInstanceServerMessage::ChannelMessageReceived {
                message: relay_message(instance, kind),
                client_message_id: None,
                ack_required: Some(true),
                interrupt_requested: Some(true),
                steer_allowed: None,
                delivery_intent: None,
                prompt: None,
                wake_entity_version: None,
            };
        assert!(delivery_is_acknowledged_and_dropped(
            &live("chan-1:6", "agent"),
            Some(&me),
            None
        ));
        assert!(delivery_is_acknowledged_and_dropped(
            &replay_frame(relay_message("chan-1:6", "agent"), None),
            Some(&me),
            None
        ));
        // Another Instance's reply, or a person's, is work for this Instance.
        assert!(!delivery_is_own_cross_channel_reply(
            &live("chan-1:7", "agent"),
            Some(&me)
        ));
        assert!(!delivery_is_own_cross_channel_reply(
            &live("chan-1:6", "user"),
            Some(&me)
        ));
        assert!(!delivery_is_own_cross_channel_reply(
            &live("chan-1:6", "agent"),
            None
        ));
    }

    /// The regression this filter existed to cause: one Agent, two live
    /// Instances. They share the profile identity and are separate
    /// participants, so each must hear the other rather than read it as itself.
    #[test]
    fn a_sibling_instance_of_the_same_agent_is_a_real_delivery() {
        let me = registered_author("agent:1", "instance-1");
        let sibling =
            live_channel_message_from_instance("agent", Some("agent:1"), Some("instance-2"));
        assert!(!live_channel_delivery_is_own_echo(&sibling, Some(&me)));
        assert!(!delivery_is_acknowledged_and_dropped(
            &sibling,
            Some(&me),
            None
        ));
        // And the instance's own echo is still suppressed, which is the whole
        // reason the filter exists: it must not cancel its own active turn.
        let mine = live_channel_message_from_instance("agent", Some("agent:1"), Some("instance-1"));
        assert!(delivery_is_acknowledged_and_dropped(&mine, Some(&me), None));
    }

    /// A Channel-summoned Instance registers as `<channel>:<N>`, and the hub
    /// presents its messages as `agent:<channel>:<N>`. That is still its echo.
    #[test]
    fn own_echo_is_detected_through_the_agent_prefixed_presentation() {
        let me = registered_author("chan-1:1", "chan-1:1");
        let own =
            live_channel_message_from_instance("agent", Some("agent:chan-1:1"), Some("chan-1:1"));
        assert!(live_channel_delivery_is_own_echo(&own, Some(&me)));
        let other_agent =
            live_channel_message_from_instance("agent", Some("agent:chan-1:2"), Some("chan-1:1"));
        assert!(!live_channel_delivery_is_own_echo(&other_agent, Some(&me)));
        let sibling =
            live_channel_message_from_instance("agent", Some("agent:chan-1:1"), Some("chan-1:2"));
        assert!(!live_channel_delivery_is_own_echo(&sibling, Some(&me)));
    }

    /// An Agent message that names no Instance is not this Instance's echo. The
    /// hub refuses to commit one, so this is a message from before that rule —
    /// history, not something to suppress.
    #[test]
    fn an_agent_message_without_an_instance_is_never_my_echo() {
        let me = registered_author("agent:1", "instance-1");
        let legacy = live_channel_message_from_instance("agent", Some("agent:1"), None);
        assert!(!live_channel_delivery_is_own_echo(&legacy, Some(&me)));
    }

    #[test]
    fn an_author_is_registered_only_with_its_instance() {
        let mut agent = trace_test_agent("instance-1");
        assert_eq!(
            registered_author_from(&agent),
            Some(registered_author("agent:1", "instance-1"))
        );
        agent.instance_id = Some("   ".into());
        assert_eq!(registered_author_from(&agent), None);
        agent.instance_id = None;
        assert_eq!(registered_author_from(&agent), None);
    }

    #[test]
    fn the_summoning_message_is_filtered_only_for_the_spawned_run() {
        let summon = live_channel_message_from("user", Some("user:1"));
        // The daemon spawned this run from msg-1, whose text is already the
        // initial prompt: acknowledge and drop it instead of replaying the task.
        assert!(delivery_is_spawn_summon_echo(&summon, Some("msg-1")));
        // Every later message in the same channel is real work.
        let mut follow_up = live_channel_message_from("user", Some("user:1"));
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } = &mut follow_up {
            message.message_id = "msg-2".into();
        }
        assert!(!delivery_is_spawn_summon_echo(&follow_up, Some("msg-1")));
        // Interactive runs carry no spawn message and filter nothing.
        assert!(!delivery_is_spawn_summon_echo(&summon, None));
        // A live post-spawn edit to the summoning message is new work, not an echo.
        let mut edited_summon = live_channel_message_from("user", Some("user:1"));
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } =
            &mut edited_summon
        {
            message.entity_version = Some(2);
            message.edited_at = Some("2026-12-03T14:36:17Z".into());
        }
        assert!(!delivery_is_spawn_summon_echo(
            &edited_summon,
            Some("msg-1")
        ));
    }

    /// The frame the guard has to catch. A summon commits before the instance
    /// it spawns connects, so it only ever arrives as connect-time catch-up;
    /// matching live delivery alone left the run re-executing its own summon.
    #[test]
    fn the_summon_replayed_as_catch_up_history_is_filtered_too() {
        let replayed_summon = replay_frame(
            test_channel_message(
                "msg-1",
                Some(3),
                "user",
                Some("user:1"),
                "@agent:new fix the thing",
                "2026-08-04T00:00:00Z",
            ),
            None,
        );
        assert!(delivery_is_spawn_summon_echo(
            &replayed_summon,
            Some("msg-1")
        ));
    }

    /// Channel 9806a6a6: the first prompt carried #1-#1405, yet the join
    /// offered no floor, so the hub caught up from a predecessor's cursor at
    /// #1385 and an old `/kill all`, a stop and two summons came back as work.
    #[test]
    fn the_join_offers_the_first_prompt_read_as_its_catch_up_floor() {
        let carried = PromptCarriedHistory {
            channel_id: "ch-1".into(),
            through_sequence: 1405,
            ..Default::default()
        };
        assert_eq!(join_after_sequence("ch-1", Some(&carried)), Some(1405));
        assert_eq!(join_after_sequence("ch-2", Some(&carried)), None);
        assert_eq!(join_after_sequence("ch-1", None), None);
    }

    #[test]
    fn catch_up_the_first_prompt_already_carried_is_not_work() {
        let carried = PromptCarriedHistory {
            channel_id: "ch-1".into(),
            through_sequence: 23,
            ..Default::default()
        };
        let replay = |sequence| {
            replay_frame(
                test_channel_message(
                    "msg-17",
                    Some(sequence),
                    "user",
                    Some("user:1"),
                    "/kill all",
                    "2026-08-04T00:00:00Z",
                ),
                None,
            )
        };
        assert!(delivery_was_carried_by_prompt(&replay(17), Some(&carried)));
        assert!(delivery_was_carried_by_prompt(&replay(23), Some(&carried)));
        // Anything after the read is new work, as is every run without a read.
        assert!(!delivery_was_carried_by_prompt(&replay(24), Some(&carried)));
        assert!(!delivery_was_carried_by_prompt(&replay(17), None));
        // Another channel's sequences say nothing about this read.
        let other = PromptCarriedHistory {
            channel_id: "ch-2".into(),
            through_sequence: 23,
            ..Default::default()
        };
        assert!(!delivery_was_carried_by_prompt(&replay(17), Some(&other)));
        // Live delivery is never backlog.
        let mut live = live_channel_message_from("user", Some("user:1"));
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } = &mut live {
            message.sequence = Some(17);
        }
        assert!(!delivery_was_carried_by_prompt(&live, Some(&carried)));

        // A replay frame for an in-place edited block whose entity_version advanced
        // past the launch snapshot is new work, never dropped as prompt-carried.
        let mut edited_versions = std::collections::BTreeMap::new();
        edited_versions.insert("msg-2".into(), 2);
        let carried_with_snapshot = PromptCarriedHistory {
            channel_id: "ch-1".into(),
            through_sequence: 2,
            content_revision: Some(2),
            snapshot_at: Some("2026-12-14T15:00:35.100Z".into()),
            snapshot_from_sequence: Some(1),
            edited_versions: Some(edited_versions),
        };
        let mut edited_m1 = test_channel_message(
            "msg-1",
            Some(1),
            "user",
            Some("user:1"),
            "OpenNext 是什么？",
            "2026-12-14T15:00:33.007Z",
        );
        edited_m1.entity_version = Some(2);
        edited_m1.edited_at = Some("2026-12-14T15:00:36.112Z".into());
        assert!(!delivery_was_carried_by_prompt(
            &replay_frame(edited_m1, None),
            Some(&carried_with_snapshot)
        ));
        // An edited block still at the exact version already shown in the prompt stays carried.
        let mut unchanged_m2 = test_channel_message(
            "msg-2",
            Some(2),
            "user",
            Some("user:1"),
            "already seen",
            "2026-12-14T15:00:34.000Z",
        );
        unchanged_m2.entity_version = Some(2);
        unchanged_m2.edited_at = Some("2026-12-14T15:00:34.500Z".into());
        assert!(delivery_was_carried_by_prompt(
            &replay_frame(unchanged_m2, None),
            Some(&carried_with_snapshot)
        ));

        let watermark = super::join_edit_watermark("ch-1", Some(&carried_with_snapshot));
        assert_eq!(watermark.after_content_revision, Some(2));
        assert_eq!(
            watermark.edited_after.as_deref(),
            Some("2026-12-14T15:00:35.100Z")
        );
        assert_eq!(watermark.snapshot_from_sequence, Some(1));
        assert_eq!(
            watermark.edited_versions.as_ref().and_then(|v| v.get("msg-2")),
            Some(&2)
        );
        assert_eq!(
            super::join_edit_watermark("ch-2", Some(&carried_with_snapshot)),
            crate::protocol::AgentInstanceJoinEditWatermark::default()
        );

        // Duplicate edited ChannelMessageReceived (live + join-catchup overlap or reconnect)
        // is suppressed for the same or older entity_version, while a newer version wakes.
        let mut live_edit = live_channel_message_from("user", Some("user:1"));
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } = &mut live_edit {
            message.channel_id = "ch-dedup".into();
            message.message_id = "m-dedup".into();
            message.entity_version = Some(2);
            message.edited_at = Some("2026-12-14T15:00:36.112Z".into());
        }
        assert!(super::accept_or_deduplicate_edit_wake(&live_edit));
        assert!(!super::accept_or_deduplicate_edit_wake(&live_edit));
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } = &mut live_edit {
            message.entity_version = Some(3);
            message.edited_at = Some("2026-12-14T15:00:40.000Z".into());
        }
        assert!(super::accept_or_deduplicate_edit_wake(&live_edit));

        // A silent save v4 after already-woken v3 carries wake_entity_version=Some(3)
        // and must be deduplicated, whereas a subsequent waking v5 must pass through.
        if let AgentInstanceServerMessage::ChannelMessageReceived {
            message,
            wake_entity_version,
            ..
        } = &mut live_edit
        {
            message.entity_version = Some(4);
            *wake_entity_version = Some(3);
        }
        assert!(!super::accept_or_deduplicate_edit_wake(&live_edit));
        if let AgentInstanceServerMessage::ChannelMessageReceived {
            message,
            wake_entity_version,
            ..
        } = &mut live_edit
        {
            message.entity_version = Some(5);
            *wake_entity_version = None;
        }
        assert!(super::accept_or_deduplicate_edit_wake(&live_edit));

        // Recording a launch snapshot seeds already-seen edited_versions so a quick
        // reconnect within the clock-skew window cannot re-wake on an old version.
        super::record_prompt_carried_history_snapshot(PromptCarriedHistory {
            channel_id: "ch-seed".into(),
            through_sequence: 2,
            edited_versions: Some(std::collections::BTreeMap::from([("m-seed".into(), 2)])),
            ..Default::default()
        });
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } = &mut live_edit {
            message.channel_id = "ch-seed".into();
            message.message_id = "m-seed".into();
            message.entity_version = Some(2);
        }
        assert!(!super::accept_or_deduplicate_edit_wake(&live_edit));
        if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } = &mut live_edit {
            message.entity_version = Some(3);
        }
        assert!(super::accept_or_deduplicate_edit_wake(&live_edit));
    }

    /// Orientation is acknowledged and skipped; work is executed. The hub is
    /// what knows which is which, so an unlabelled delivery stays work — a hub
    /// that predates the field must not have its backlog silently dropped.
    #[test]
    fn context_deliveries_are_recognized_and_an_unlabelled_one_stays_work() {
        let notice = test_channel_message(
            "system:msg-1:9f2a",
            Some(4),
            "user",
            Some("user:1"),
            "xMatrix queued @agent for repo.",
            "2026-08-04T00:00:01Z",
        );
        assert!(delivery_is_context_only(&replay_frame(
            notice.clone(),
            Some("context")
        )));
        assert!(!delivery_is_context_only(&replay_frame(
            notice.clone(),
            Some("work")
        )));
        assert!(!delivery_is_context_only(&replay_frame(notice, None)));

        // The join window arrives as context too, and a live message the hub
        // marks as a system fact is context even though it is not a replay.
        let live_notice = AgentInstanceServerMessage::ChannelMessageReceived {
            message: test_channel_message(
                "system:msg-2:1b7c",
                Some(5),
                "user",
                Some("user:1"),
                "xMatrix could not start @other.",
                "2026-08-04T00:00:02Z",
            ),
            client_message_id: None,
            ack_required: Some(true),
            interrupt_requested: Some(true),
            steer_allowed: None,
            delivery_intent: Some("context".into()),
            prompt: None,
            wake_entity_version: None,
        };
        assert!(delivery_is_context_only(&live_notice));
    }

    /// Co-writing controls are consumed by the run loop without a harness turn.
    /// Dropping them as orientation leaves the real Agent disconnected from its page.
    #[test]
    fn page_co_write_controls_reach_the_runtime_on_live_and_replayed_context() {
        for live in [false, true] {
            for active in [false, true] {
                let mut frame =
                    context_frame("page-control", "ch-page", 7, "Co-writing page live.", live);
                let message = match &mut frame {
                    AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
                    | AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } => message,
                    _ => unreachable!(),
                };
                message.from.kind = "system".into();
                message.metadata = Some(serde_json::json!({
                    "xmatrixProvenance": "system_fact", "xmatrixSystemNotice": true,
                    "xmatrixPageCoWrite": { "version": 1, "spaceId": "space-qa", "pageId": "page-qa", "active": active }
                }));
                assert!(
                    !delivery_is_acknowledged_and_dropped(&frame, None, None),
                    "the run loop must receive the Hub's start/stop instruction"
                );
                let message = match &mut frame {
                    AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
                    | AgentInstanceServerMessage::ChannelHistoryReplay { message, .. } => message,
                    _ => unreachable!(),
                };
                message.from.kind = "user".into();
                assert!(
                    delivery_is_acknowledged_and_dropped(&frame, None, None),
                    "a person's lookalike metadata remains ordinary context"
                );
            }
        }
    }

    fn context_frame(
        message_id: &str,
        channel_id: &str,
        sequence: u64,
        body: &str,
        live: bool,
    ) -> AgentInstanceServerMessage {
        let mut message = test_channel_message(
            message_id,
            Some(sequence),
            "user",
            Some("user:1"),
            body,
            "2026-10-10T18:28:24Z",
        );
        message.channel_id = channel_id.into();
        if !live {
            return replay_frame(message, Some("context"));
        }
        AgentInstanceServerMessage::ChannelMessageReceived {
            message,
            client_message_id: None,
            ack_required: Some(true),
            interrupt_requested: None,
            steer_allowed: None,
            delivery_intent: Some("context".into()),
            prompt: None,
            wake_entity_version: None,
        }
    }

    /// A stop is context so that no peer spends a turn answering it. Dropping
    /// it outright left every live peer unaware the Instance was gone.
    #[test]
    fn a_stop_delivered_as_context_reaches_the_peers_next_turn_once() {
        let channel = "ch-context-stop";
        let stop = context_frame("stop-1", channel, 7, "@codex:2:stop out of scope", true);
        assert!(delivery_is_acknowledged_and_dropped(&stop, None, None));
        keep_context_for_next_turn(&stop, None, None, Some(6));
        // A reconnect serves it again; it is still one fact.
        keep_context_for_next_turn(
            &context_frame("stop-1", channel, 7, "@codex:2:stop out of scope", false),
            None,
            None,
            Some(6),
        );

        let kept = take_context_for_next_turn(channel);
        assert_eq!(kept.len(), 1);
        assert_eq!(kept[0].body, "@codex:2:stop out of scope");
        assert!(take_context_for_next_turn(channel).is_empty());
    }

    #[test]
    fn only_the_newest_context_is_held_for_an_idle_run() {
        let channel = "ch-context-bound";
        for sequence in 1..=25 {
            let frame = context_frame(&format!("notice-{sequence}"), channel, sequence, "n", true);
            keep_context_for_next_turn(&frame, None, None, None);
        }
        let kept = take_context_for_next_turn(channel);
        assert_eq!(kept.len(), 20);
        assert_eq!(kept[0].message_id, "notice-6");
        assert_eq!(kept[19].message_id, "notice-25");
    }

    #[test]
    fn context_this_run_already_has_is_not_kept() {
        let me = registered_author_from(&trace_test_agent("instance-1")).expect("instance author");
        let new = |frame: &AgentInstanceServerMessage, waterline| {
            context_is_new_to_this_run(frame, Some(&me), Some("summon-1"), None, waterline)
                .is_some()
        };
        let stop = |live| context_frame("stop-1", "ch-1", 7, "@codex:2:stop", live);
        assert!(new(&stop(true), Some(6)));
        assert!(new(&stop(true), None));
        // Catch-up after a reconnect is new above the waterline only, and the
        // join window of a resumed session is not new at all.
        assert!(new(&stop(false), Some(6)));
        assert!(!new(&stop(false), Some(7)));
        assert!(!new(&stop(false), None));
        // Work is delivered as a turn, not kept beside one.
        let work = live_channel_message_from("user", Some("user:1"));
        assert!(!new(&work, None));

        let with = |edit: fn(&mut ChannelMessage)| {
            let mut frame = stop(true);
            if let AgentInstanceServerMessage::ChannelMessageReceived { message, .. } = &mut frame {
                edit(message);
            }
            frame
        };
        assert!(!new(
            &with(|message| message.from.instance_id = Some("instance-1".into())),
            None
        ));
        assert!(!new(
            &with(|message| message.message_id = "summon-1".into()),
            None
        ));
        assert!(!new(
            &with(|message| message.message_id = "thread-root:stop-1".into()),
            None
        ));
        assert!(!new(
            &with(|message| {
                message.metadata = Some(serde_json::json!({
                    "xmatrixProvenance": "activity",
                    "xmatrixActivity": {
                        "kind": "pull_request", "repository": "LambdaLabsHQ/xmatrix",
                        "number": 3043,
                        "url": "https://github.com/LambdaLabsHQ/xmatrix/pull/3043",
                    },
                }));
            }),
            None
        ));
        let carried = PromptCarriedHistory {
            channel_id: "ch-1".into(),
            through_sequence: 7,
            ..Default::default()
        };
        assert!(
            context_is_new_to_this_run(&stop(false), Some(&me), None, Some(&carried), Some(3))
                .is_none()
        );
    }

    /// The runtime interrupts a running turn for any delivery that gets past
    /// this connection, so what this drops is the whole guard against a join
    /// window cancelling real work. Pinned here because the runtime has no way
    /// to tell the difference: catch-up carries no interrupt flag to weigh.
    #[test]
    fn only_orientation_is_dropped_before_the_runtime_sees_a_delivery() {
        let peer = test_channel_message(
            "msg-1",
            Some(1),
            "agent",
            Some("agent:2"),
            "peer work",
            "2026-08-17T00:00:01Z",
        );

        // Catch-up work reaches the runtime, which is what makes it
        // interruptible rather than something that waits out the turn.
        assert!(!delivery_is_acknowledged_and_dropped(
            &replay_frame(peer.clone(), None),
            Some(&registered_author("agent:1", "instance-1")),
            None,
        ));
        assert!(!delivery_is_acknowledged_and_dropped(
            &replay_frame(peer.clone(), Some("work")),
            Some(&registered_author("agent:1", "instance-1")),
            None,
        ));

        // Orientation never does.
        assert!(delivery_is_acknowledged_and_dropped(
            &replay_frame(peer, Some("context")),
            Some(&registered_author("agent:1", "instance-1")),
            None,
        ));

        // This instance's own message is dropped from live delivery but kept in
        // replay, where it is legitimate context rather than work. The runtime
        // is what must not interrupt on it, since only the runtime knows a turn
        // is running; see `event_requests_active_turn_interrupt`.
        let own = sent_by_instance(
            test_channel_message(
                "msg-2",
                Some(2),
                "agent",
                Some("agent:1"),
                "my own send",
                "2026-08-17T00:00:02Z",
            ),
            Some("instance-1"),
        );
        assert!(!delivery_is_acknowledged_and_dropped(
            &replay_frame(own.clone(), None),
            Some(&registered_author("agent:1", "instance-1")),
            None,
        ));
        assert!(delivery_is_acknowledged_and_dropped(
            &AgentInstanceServerMessage::ChannelMessageReceived {
                message: own,
                client_message_id: None,
                ack_required: Some(true),
                interrupt_requested: Some(true),
                steer_allowed: None,
                delivery_intent: None,
                prompt: None,
                wake_entity_version: None,
            },
            Some(&registered_author("agent:1", "instance-1")),
            None,
        ));

        // Nor the summoning message, already delivered as the initial prompt.
        let summon = test_channel_message(
            "msg-3",
            Some(3),
            "user",
            Some("user:1"),
            "@agent do the thing",
            "2026-08-17T00:00:03Z",
        );
        assert!(delivery_is_acknowledged_and_dropped(
            &replay_frame(summon, None),
            Some(&registered_author("agent:1", "instance-1")),
            Some("msg-3"),
        ));
    }

    #[test]
    fn own_history_replay_is_not_treated_as_an_echo() {
        let replay = replay_frame(
            test_channel_message(
                "msg-2",
                Some(4),
                "agent",
                Some("agent:1"),
                "replayed",
                "2026-08-04T00:00:00Z",
            ),
            None,
        );
        assert!(!live_channel_delivery_is_own_echo(
            &replay,
            Some(&registered_author("agent:1", "instance-1"))
        ));
    }

    #[test]
    fn block_updates_coalesce_by_message_id_and_skip_own_edits() {
        let channel = "channel-block-diffs";
        let _ = super::take_context_for_next_turn(channel);
        let me = registered_author("agent:1", "instance-1");

        let mut v2 = test_channel_message(
            "block-1",
            Some(10),
            "user",
            Some("user:1"),
            "second revision",
            "2026-08-17T00:00:10Z",
        );
        v2.channel_id = channel.into();
        v2.entity_version = Some(2);
        v2.edited_at = Some("2026-08-17T00:01:00Z".into());
        super::keep_updated_block_for_next_turn(channel, &v2, Some(&me));

        // A stale older version must not overwrite v2.
        let mut stale = v2.clone();
        stale.entity_version = Some(1);
        stale.body = "older revision".into();
        super::keep_updated_block_for_next_turn(channel, &stale, Some(&me));

        // A newer edit to the same block id replaces v2 in place.
        let mut v3 = v2.clone();
        v3.entity_version = Some(3);
        v3.body = "third revision".into();
        super::keep_updated_block_for_next_turn(channel, &v3, Some(&me));

        // Own in-place edit is skipped (already confirmed via marked-reply receipt).
        let mut own_edit = sent_by_instance(
            test_channel_message(
                "block-own",
                Some(11),
                "agent",
                Some("agent:1"),
                "my edited status",
                "2026-08-17T00:02:00Z",
            ),
            Some("instance-1"),
        );
        own_edit.channel_id = channel.into();
        own_edit.entity_version = Some(2);
        own_edit.edited_at = Some("2026-08-17T00:02:10Z".into());
        super::keep_updated_block_for_next_turn(channel, &own_edit, Some(&me));

        // A tombstone for a block is kept even if it was originally ours.
        let mut deleted = own_edit.clone();
        deleted.message_id = "block-del".into();
        deleted.body = String::new();
        deleted.edited_at = None;
        deleted.deleted_at = Some("2026-08-17T00:03:00Z".into());
        super::keep_updated_block_for_next_turn(channel, &deleted, Some(&me));

        let kept = super::take_context_for_next_turn(channel);
        assert_eq!(kept.len(), 2);
        assert_eq!(kept[0].message_id, "block-1");
        assert_eq!(kept[0].body, "third revision");
        assert_eq!(kept[0].entity_version, Some(3));
        assert_eq!(kept[1].message_id, "block-del");
        assert!(kept[1].deleted_at.is_some());

        // Block move from another actor is kept with its new placement; own move is filtered.
        let mut peer_move = test_channel_message(
            "block-moved",
            Some(9),
            "user",
            Some("user:1"),
            "crystallized note",
            "2026-08-17T00:04:00Z",
        );
        peer_move.channel_id = channel.into();
        peer_move.entity_version = Some(2);
        peer_move.moved_at = Some("2026-08-17T00:04:10Z".into());
        peer_move.after_message_id = Some("block-1".into());
        peer_move.moved_by = Some(MessageSender {
            instance_id: Some("instance-other".into()),
            ..peer_move.from.clone()
        });
        super::keep_updated_block_for_next_turn(channel, &peer_move, Some(&me));

        let mut own_move = peer_move.clone();
        own_move.message_id = "block-moved-by-me".into();
        own_move.moved_by = Some(MessageSender {
            instance_id: Some("instance-1".into()),
            ..own_move.from.clone()
        });
        super::keep_updated_block_for_next_turn(channel, &own_move, Some(&me));

        let moved_kept = super::take_context_for_next_turn(channel);
        assert_eq!(moved_kept.len(), 1);
        assert_eq!(moved_kept[0].message_id, "block-moved");
        assert_eq!(moved_kept[0].after_message_id.as_deref(), Some("block-1"));
    }

    #[test]
    fn context_queue_overflow_tracks_and_resets_evicted_count() {
        let channel = "channel-eviction-tracking";
        let _ = super::take_context_for_next_turn(channel);
        let _ = super::take_context_evicted_count(channel);
        for index in 0..(super::CONTEXT_FOR_NEXT_TURN_MAX + 3) {
            let mut msg = test_channel_message(
                &format!("evict-{index}"),
                Some(index as u64 + 1),
                "user",
                Some("user:1"),
                "edit",
                "2026-08-17T00:05:00Z",
            );
            msg.channel_id = channel.into();
            msg.edited_at = Some("2026-08-17T00:05:01Z".into());
            super::keep_updated_block_for_next_turn(channel, &msg, None);
        }
        assert_eq!(super::take_context_evicted_count(channel), 3);
        assert_eq!(super::take_context_evicted_count(channel), 0);
        let kept = super::take_context_for_next_turn(channel);
        assert_eq!(kept.len(), super::CONTEXT_FOR_NEXT_TURN_MAX);
    }

    #[test]
    fn context_entry_enforces_monotonic_entity_version_and_tombstone_permanence() {
        let channel = "channel-monotonic-context";
        let _ = super::take_context_for_next_turn(channel);

        let mut v3 = test_channel_message("blk-mono", Some(1), "user", Some("user:1"), "body v3", "2026-08-17T00:06:00Z");
        v3.channel_id = channel.into();
        v3.entity_version = Some(3);
        super::keep_updated_block_for_next_turn(channel, &v3, None);

        // Versionless frame and same-version/older-version frames must NOT overwrite v3.
        let mut versionless = v3.clone();
        versionless.entity_version = None;
        versionless.body = "stale versionless".into();
        super::keep_updated_block_for_next_turn(channel, &versionless, None);

        let mut v2 = v3.clone();
        v2.entity_version = Some(2);
        v2.body = "stale v2".into();
        super::keep_updated_block_for_next_turn(channel, &v2, None);

        let mut same_v3 = v3.clone();
        same_v3.body = "same v3 overwrite".into();
        super::keep_updated_block_for_next_turn(channel, &same_v3, None);

        // Recall tombstone at v4 dominates v3 and is terminal.
        let mut recalled = v3.clone();
        recalled.entity_version = Some(4);
        recalled.body = "".into();
        recalled.recalled_at = Some("2026-08-17T00:06:05Z".into());
        super::keep_updated_block_for_next_turn(channel, &recalled, None);

        // A non-tombstone frame (even with higher version v5) must NEVER resurrect a tombstone.
        let mut resurrected = v3.clone();
        resurrected.entity_version = Some(5);
        resurrected.body = "zombie v5".into();
        resurrected.recalled_at = None;
        super::keep_updated_block_for_next_turn(channel, &resurrected, None);

        let kept = super::take_context_for_next_turn(channel);
        assert_eq!(kept.len(), 1);
        assert_eq!(kept[0].entity_version, Some(4));
        assert!(kept[0].recalled_at.is_some());
    }
}
