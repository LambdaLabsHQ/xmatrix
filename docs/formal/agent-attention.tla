--------------------------- MODULE agent-attention ---------------------------
(***************************************************************************)
(* Formal safety specification for xMatrix Single-Attention Model.         *)
(*                                                                         *)
(* Models an Agent Instance across concurrent signals:                     *)
(*   1. Active streaming reply (`activeReply`)                             *)
(*   2. Settling reply awaiting commit (`settlingReply`, <= 10s window)    *)
(*   3. Working presence (`workingPresence`: verb + target block)          *)
(*   4. Live / persisted in-progress work rows (`workRows`, 0..2+)         *)
(*   5. Online parked state (`online`, `lastCommittedProse`)               *)
(*   6. Yjs awareness clients (`yjsClients`, 0..2 across reconnect)        *)
(*                                                                         *)
(* Mirrors:                                                                *)
(*   - `apps/web/src/components/dashboard/agent-attention-model.ts`        *)
(*   - `packages/hub/src/runtime-transport/live-output-watches.ts`         *)
(*   - `apps/web/src/components/pages/page-cursor-dom.ts`                  *)
(***************************************************************************)
EXTENDS Integers, FiniteSets

CONSTANTS
  Instances,     \* Set of Agent Instance IDs
  ProseBlocks,   \* Set of committed/streaming prose block IDs
  WorkRows,      \* Set of ephemeral/persisted live-work row IDs
  YjsClientIds   \* Set of Yjs awareness client IDs

NONE == "NONE"
AllBlocks == ProseBlocks \cup WorkRows

Verbs == {"idle", "reading", "thinking", "tool", "writing", "editing", "waiting"}
ActiveVerbs == Verbs \ {"idle"}

VARIABLES
  activeReply,        \* [Instances -> ProseBlocks \cup {NONE}]
  settlingReply,      \* [Instances -> ProseBlocks \cup {NONE}]
  wpVerb,             \* [Instances -> Verbs]
  wpBlock,            \* [Instances -> AllBlocks \cup {NONE}]
  workRows,           \* [Instances -> SUBSET WorkRows]
  online,             \* [Instances -> BOOLEAN]
  lastProse,          \* [Instances -> ProseBlocks \cup {NONE}]
  yjsClients          \* [Instances -> SUBSET YjsClientIds]

vars == <<activeReply, settlingReply, wpVerb, wpBlock, workRows, online, lastProse, yjsClients>>

(***************************************************************************)
(* Canonical Single-Attention Projection (`projectChannelAttention`)       *)
(***************************************************************************)

ChooseWorkRow(S) == CHOOSE w \in S : TRUE
ChooseYjsClient(S) == CHOOSE c \in S : \A o \in S : c >= o

ResolvedSlot(i) ==
  IF activeReply[i] # NONE THEN
    [mode |-> "writing", block |-> activeReply[i], standalone |-> NONE]
  ELSE IF wpVerb[i] \in ActiveVerbs /\ wpBlock[i] \in ProseBlocks THEN
    [mode |-> "active", block |-> wpBlock[i], standalone |-> NONE]
  ELSE IF (workRows[i] # {} \/ wpVerb[i] \in ActiveVerbs) /\ lastProse[i] # NONE THEN
    [mode |-> "folded-work", block |-> lastProse[i], standalone |-> NONE]
  ELSE IF workRows[i] # {} THEN
    LET w == ChooseWorkRow(workRows[i]) IN
    [mode |-> "standalone-work", block |-> w, standalone |-> w]
  ELSE IF settlingReply[i] # NONE THEN
    [mode |-> "settling", block |-> settlingReply[i], standalone |-> NONE]
  ELSE IF wpVerb[i] = "idle" /\ wpBlock[i] \in ProseBlocks THEN
    [mode |-> "resting", block |-> wpBlock[i], standalone |-> NONE]
  ELSE IF online[i] /\ lastProse[i] # NONE THEN
    [mode |-> "parked", block |-> lastProse[i], standalone |-> NONE]
  ELSE
    [mode |-> "none", block |-> NONE, standalone |-> NONE]

\* Rendered blocks carrying a cursor for instance i in the Channel timeline
RenderedBlocksFor(i) ==
  LET slot == ResolvedSlot(i) IN
  IF slot.mode = "none" THEN {} ELSE {slot.block}

\* Standalone work rows kept visible in the timeline for instance i
VisibleStandaloneWorkFor(i) ==
  LET slot == ResolvedSlot(i) IN
  IF slot.standalone = NONE THEN {} ELSE {slot.standalone}

\* Visible Yjs awareness clients after `isPrimaryAgentAwarenessClient`
VisibleYjsClientsFor(i) ==
  IF yjsClients[i] = {} THEN {} ELSE {ChooseYjsClient(yjsClients[i])}

(***************************************************************************)
(* Initial State & Transitions                                             *)
(***************************************************************************)

Init ==
  /\ activeReply = [i \in Instances |-> NONE]
  /\ settlingReply = [i \in Instances |-> NONE]
  /\ wpVerb = [i \in Instances |-> "idle"]
  /\ wpBlock = [i \in Instances |-> NONE]
  /\ workRows = [i \in Instances |-> {}]
  /\ online = [i \in Instances |-> TRUE]
  /\ lastProse = [i \in Instances |-> NONE]
  /\ yjsClients = [i \in Instances |-> {}]

StartActiveReply(i, b) ==
  /\ activeReply' = [activeReply EXCEPT ![i] = b]
  /\ UNCHANGED <<settlingReply, wpVerb, wpBlock, workRows, online, lastProse, yjsClients>>

FinishReplyToSettling(i) ==
  /\ activeReply[i] # NONE
  /\ settlingReply' = [settlingReply EXCEPT ![i] = activeReply[i]]
  /\ activeReply' = [activeReply EXCEPT ![i] = NONE]
  /\ UNCHANGED <<wpVerb, wpBlock, workRows, online, lastProse, yjsClients>>

CommitSettlingReply(i) ==
  /\ settlingReply[i] # NONE
  /\ lastProse' = [lastProse EXCEPT ![i] = settlingReply[i]]
  /\ settlingReply' = [settlingReply EXCEPT ![i] = NONE]
  /\ UNCHANGED <<activeReply, wpVerb, wpBlock, workRows, online, yjsClients>>

UpdateWorkingPresence(i, v, b) ==
  /\ wpVerb' = [wpVerb EXCEPT ![i] = v]
  /\ wpBlock' = [wpBlock EXCEPT ![i] = b]
  /\ UNCHANGED <<activeReply, settlingReply, workRows, online, lastProse, yjsClients>>

AddWorkRow(i, w) ==
  /\ workRows' = [workRows EXCEPT ![i] = workRows[i] \cup {w}]
  /\ UNCHANGED <<activeReply, settlingReply, wpVerb, wpBlock, online, lastProse, yjsClients>>

ClearWorkRows(i) ==
  /\ workRows' = [workRows EXCEPT ![i] = {}]
  /\ UNCHANGED <<activeReply, settlingReply, wpVerb, wpBlock, online, lastProse, yjsClients>>

ToggleOnline(i) ==
  /\ online' = [online EXCEPT ![i] = ~online[i]]
  /\ UNCHANGED <<activeReply, settlingReply, wpVerb, wpBlock, workRows, lastProse, yjsClients>>

AddYjsClient(i, c) ==
  /\ yjsClients' = [yjsClients EXCEPT ![i] = yjsClients[i] \cup {c}]
  /\ UNCHANGED <<activeReply, settlingReply, wpVerb, wpBlock, workRows, online, lastProse>>

RemoveYjsClient(i, c) ==
  /\ yjsClients' = [yjsClients EXCEPT ![i] = yjsClients[i] \ {c}]
  /\ UNCHANGED <<activeReply, settlingReply, wpVerb, wpBlock, workRows, online, lastProse>>

Next ==
  \E i \in Instances :
    \/ \E b \in ProseBlocks : StartActiveReply(i, b)
    \/ FinishReplyToSettling(i)
    \/ CommitSettlingReply(i)
    \/ \E v \in Verbs, b \in AllBlocks \cup {NONE} : UpdateWorkingPresence(i, v, b)
    \/ \E w \in WorkRows : AddWorkRow(i, w)
    \/ ClearWorkRows(i)
    \/ ToggleOnline(i)
    \/ \E c \in YjsClientIds : AddYjsClient(i, c)
    \/ \E c \in YjsClientIds : RemoveYjsClient(i, c)

Spec == Init /\ [][Next]_vars

(***************************************************************************)
(* Safety Invariants                                                       *)
(***************************************************************************)

\* I1: Every Agent Instance renders AT MOST ONE cursor across the entire Channel.
AtMostOneChannelCursorPerInstance ==
  \A i \in Instances : Cardinality(RenderedBlocksFor(i)) <= 1

\* I2: Every Agent Instance keeps AT MOST ONE standalone work row visible,
\*     and NEVER alongside a prose block cursor.
StandaloneWorkExclusive ==
  \A i \in Instances :
    /\ Cardinality(VisibleStandaloneWorkFor(i)) <= 1
    /\ VisibleStandaloneWorkFor(i) # {} => ResolvedSlot(i).block \in WorkRows

\* I3: An actively streaming reply ALWAYS wins over stale working_presence or settling.
ActiveReplyAlwaysWins ==
  \A i \in Instances :
    activeReply[i] # NONE =>
      /\ ResolvedSlot(i).mode = "writing"
      /\ ResolvedSlot(i).block = activeReply[i]

\* I4: A settling reply NEVER shadows active working_presence or active work.
SettlingNeverShadowsActive ==
  \A i \in Instances :
    (activeReply[i] = NONE /\ wpVerb[i] \in ActiveVerbs /\ wpBlock[i] \in ProseBlocks) =>
      ResolvedSlot(i).mode = "active"

\* I5: Every Agent Instance renders AT MOST ONE Yjs awareness caret even across reconnects.
AtMostOneYjsCursorPerInstance ==
  \A i \in Instances : Cardinality(VisibleYjsClientsFor(i)) <= 1

=============================================================================
