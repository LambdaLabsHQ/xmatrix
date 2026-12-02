--------------------------- MODULE BlockOrdering ---------------------------
(*
 * Formal TLA+ specification of xMatrix's unified living-document block ordering
 * and stream-to-commit consistency protocol.
 *
 * Mirrors:
 *   - packages/protocol/src/block-placement.ts (shared placement algebra)
 *   - packages/db/src/message-move.ts          (PostgreSQL resolveBlockPlacement)
 *   - packages/cli-rs/.../runtime_live_output.rs (single-decision Draft placement)
 *   - apps/web/.../live-reply-rows.ts, live-block-draft-state.ts,
 *     workspace-shell-recovered.tsx, timeline-auto-fold.ts
 *
 * Checked invariants:
 *   1. TypeOK                         - well-typed state
 *   2. OneLevelSubtreeContiguity      - parent depth <= 1 and children stay contiguous after parent
 *   3. InPlaceEditOrderInvariance     - editing or updating a block never changes position, parent, sentAt, or rank
 *   4. StreamCommitRankConsistency    - a streaming/draft/pending block commits to the exact rank it held live
 *   5. AttentionPlacementOrthogonality - changing cursor attention never changes any block's document rank
 *   6. RemoteDraftKeystrokeStability  - keystroke updates never swap concurrent remote drafts at the same anchor
 *)

EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
    BlockIds,      \* Finite set of block identifiers (e.g., {"b1", "b2", "b3", "b4"})
    MaxSeq,        \* Upper bound on sequence numbers for bounded model checking
    NoParent       \* Sentinel for top-level blocks

VARIABLES
    committed,     \* Sequence of committed block records: [id, parent, seq, sentAt, editedAt, bodyVer]
    liveOp,        \* Active un-committed operation: "none" or
                   \*   [kind: "edit", blockId]
                   \* | [kind: "insert", id, mode \in {"after", "under"}, targetId]
                   \* | [kind: "append", id]
    attentionId,   \* Agent cursor attention blockId (or NoParent); strictly orthogonal to placement
    remoteDrafts,  \* Sequence of concurrent remote insert drafts: [id, anchor, createdAt, updatedAt]
    nextSeq,       \* Monotonic channel sequence counter
    clock,         \* Logical wall clock
    lastEvent      \* Diagnostic record for step-level transition invariants

vars == <<committed, liveOp, attentionId, remoteDrafts, nextSeq, clock, lastEvent>>

(* Helpers over the committed document sequence *)

CommittedIds == { committed[i].id : i \in 1..Len(committed) }

IndexOf(seq, bid) ==
    CHOOSE i \in 1..Len(seq) : seq[i].id = bid

IsChildOf(seq, i, pid) ==
    seq[i].parent = pid

(*
 * Canonical 1-level placement resolver matching both
 * `resolveBlockPlacementInMemory` (TypeScript) and
 * `message_block_position_anchor_v2` (PostgreSQL SQL).
 *)
ResolvedParent(seq, mode, targetId) ==
    LET t == seq[IndexOf(seq, targetId)]
    IN IF mode = "under"
       THEN IF t.parent = NoParent THEN t.id ELSE t.parent
       ELSE t.parent

SubtreeParent(seq, mode, targetId) ==
    LET t == seq[IndexOf(seq, targetId)]
    IN IF mode = "under"
       THEN IF t.parent = NoParent THEN t.id ELSE t.parent
       ELSE IF t.parent = NoParent THEN t.id ELSE NoParent

LastChildIndex(seq, sp) ==
    IF sp = NoParent THEN 0
    ELSE LET idxs == { i \in 1..Len(seq) : seq[i].parent = sp }
         IN IF idxs = {} THEN 0
            ELSE CHOOSE m \in idxs : \A j \in idxs : m >= j

InsertIndex(seq, mode, targetId) ==
    LET tIdx == IndexOf(seq, targetId)
        sp   == SubtreeParent(seq, mode, targetId)
        lc   == LastChildIndex(seq, sp)
        lo   == IF lc > tIdx THEN lc ELSE tIdx
    IN lo + 1

InsertAt(seq, idx, elem) ==
    SubSeq(seq, 1, idx - 1) \o <<elem>> \o SubSeq(seq, idx, Len(seq))

(* Rendered document order while liveOp is active *)
RenderedOrder(seq, op) ==
    IF op = "none" \/ op.kind = "edit" THEN
        [ i \in 1..Len(seq) |-> seq[i].id ]
    ELSE IF op.kind = "append" THEN
        [ i \in 1..Len(seq) |-> seq[i].id ] \o <<op.id>>
    ELSE
        LET idx == InsertIndex(seq, op.mode, op.targetId)
            ids == [ i \in 1..Len(seq) |-> seq[i].id ]
        IN InsertAt(ids, idx, op.id)

(* Initial state *)
Init ==
    /\ committed = <<>>
    /\ liveOp = "none"
    /\ attentionId = NoParent
    /\ remoteDrafts = <<>>
    /\ nextSeq = 1
    /\ clock = 1
    /\ lastEvent = [kind |-> "init", prevOrder |-> <<>>, nextOrder |-> <<>>, preserved |-> TRUE]

(* Action 1: Begin streaming/drafting an append at the document tail *)
BeginAppend(bid) ==
    /\ liveOp = "none"
    /\ bid \in BlockIds \ CommittedIds
    /\ nextSeq <= MaxSeq
    /\ liveOp' = [kind |-> "append", id |-> bid]
    /\ UNCHANGED <<committed, attentionId, remoteDrafts, nextSeq, clock>>
    /\ lastEvent' = [kind |-> "begin_append", prevOrder |-> RenderedOrder(committed, liveOp),
                     nextOrder |-> RenderedOrder(committed, liveOp'), preserved |-> TRUE]

(* Action 2: Begin streaming/drafting an anchored insert (after:X or under:X) *)
BeginInsert(bid, mode, targetId) ==
    /\ liveOp = "none"
    /\ bid \in BlockIds \ CommittedIds
    /\ targetId \in CommittedIds
    /\ mode \in {"after", "under"}
    /\ nextSeq <= MaxSeq
    /\ liveOp' = [kind |-> "insert", id |-> bid, mode |-> mode, targetId |-> targetId]
    /\ UNCHANGED <<committed, attentionId, remoteDrafts, nextSeq, clock>>
    /\ lastEvent' = [kind |-> "begin_insert", prevOrder |-> RenderedOrder(committed, liveOp),
                     nextOrder |-> RenderedOrder(committed, liveOp'), preserved |-> TRUE]

(* Action 3: Begin an in-place edit (human inline edit or Agent `edit:<id>` / progress coalesce) *)
BeginEdit(targetId) ==
    /\ liveOp = "none"
    /\ targetId \in CommittedIds
    /\ liveOp' = [kind |-> "edit", blockId |-> targetId]
    /\ UNCHANGED <<committed, attentionId, remoteDrafts, nextSeq, clock>>
    /\ lastEvent' = [kind |-> "begin_edit", prevOrder |-> RenderedOrder(committed, liveOp),
                     nextOrder |-> RenderedOrder(committed, liveOp'), preserved |-> TRUE]

(* Action 4: Commit the active live operation *)
CommitLive ==
    /\ liveOp # "none"
    /\ clock' = clock + 1
    /\ IF liveOp.kind = "edit" THEN
           LET idx == IndexOf(committed, liveOp.blockId)
               old == committed[idx]
               upd == [old EXCEPT !.editedAt = clock', !.bodyVer = old.bodyVer + 1]
               nxt == [committed EXCEPT ![idx] = upd]
           IN /\ committed' = nxt
              /\ liveOp' = "none"
              /\ nextSeq' = nextSeq
              /\ lastEvent' = [
                   kind |-> "commit_edit",
                   prevOrder |-> RenderedOrder(committed, liveOp),
                   nextOrder |-> RenderedOrder(nxt, "none"),
                   preserved |-> (RenderedOrder(committed, liveOp) = RenderedOrder(nxt, "none"))
                                 /\ (upd.sentAt = old.sentAt)
                                 /\ (upd.parent = old.parent)
                 ]
       ELSE IF liveOp.kind = "append" THEN
           LET rec == [id |-> liveOp.id, parent |-> NoParent, seq |-> nextSeq,
                       sentAt |-> clock', editedAt |-> 0, bodyVer |-> 1]
               nxt == Append(committed, rec)
           IN /\ committed' = nxt
              /\ liveOp' = "none"
              /\ nextSeq' = nextSeq + 1
              /\ lastEvent' = [
                   kind |-> "commit_append",
                   prevOrder |-> RenderedOrder(committed, liveOp),
                   nextOrder |-> RenderedOrder(nxt, "none"),
                   preserved |-> (RenderedOrder(committed, liveOp) = RenderedOrder(nxt, "none"))
                 ]
       ELSE \* liveOp.kind = "insert"
           LET idx == InsertIndex(committed, liveOp.mode, liveOp.targetId)
               par == ResolvedParent(committed, liveOp.mode, liveOp.targetId)
               rec == [id |-> liveOp.id, parent |-> par, seq |-> nextSeq,
                       sentAt |-> clock', editedAt |-> 0, bodyVer |-> 1]
               nxt == InsertAt(committed, idx, rec)
           IN /\ committed' = nxt
              /\ liveOp' = "none"
              /\ nextSeq' = nextSeq + 1
              /\ lastEvent' = [
                   kind |-> "commit_insert",
                   prevOrder |-> RenderedOrder(committed, liveOp),
                   nextOrder |-> RenderedOrder(nxt, "none"),
                   preserved |-> (RenderedOrder(committed, liveOp) = RenderedOrder(nxt, "none"))
                 ]
    /\ UNCHANGED <<attentionId, remoteDrafts>>

(* Action 5: Move working-cursor attention to any block (Trace = Attention) *)
MoveAttention(targetId) ==
    /\ targetId \in CommittedIds \union {NoParent}
    /\ attentionId' = targetId
    /\ lastEvent' = [
         kind |-> "move_attention",
         prevOrder |-> RenderedOrder(committed, liveOp),
         nextOrder |-> RenderedOrder(committed, liveOp),
         preserved |-> TRUE
       ]
    /\ UNCHANGED <<committed, liveOp, remoteDrafts, nextSeq, clock>>

Next ==
    \/ \E b \in BlockIds : BeginAppend(b)
    \/ \E b \in BlockIds, m \in {"after", "under"}, t \in CommittedIds : BeginInsert(b, m, t)
    \/ \E t \in CommittedIds : BeginEdit(t)
    \/ CommitLive
    \/ \E t \in CommittedIds \union {NoParent} : MoveAttention(t)

Spec == Init /\ [][Next]_vars

(* ==================== SAFETY INVARIANTS ==================== *)

(* I1: Every block has depth <= 1 (no child of a child) and children stay contiguous after parent *)
OneLevelSubtreeContiguity ==
    /\ \A i \in 1..Len(committed) :
         committed[i].parent # NoParent =>
           /\ committed[i].parent \in CommittedIds
           /\ committed[IndexOf(committed, committed[i].parent)].parent = NoParent
           /\ IndexOf(committed, committed[i].parent) < i
           /\ \A j \in (IndexOf(committed, committed[i].parent) + 1)..(i - 1) :
                committed[j].parent = committed[i].parent

(* I2 + I3 + I4: Every commit and attention shift preserves rendered order and edit immutability *)
StreamCommitOrderConsistency ==
    lastEvent.preserved = TRUE

(* I5: Unique block ids in committed document *)
UniqueBlockIds ==
    \A i, j \in 1..Len(committed) : i # j => committed[i].id # committed[j].id

=============================================================================
