import assert from "node:assert/strict";
import test from "node:test";
import {
  channel_edit_focus_prevent_scroll,
  channel_edit_image_layout_mode,
  channel_edit_inline_code_ref_promoted,
  channel_edit_media_frame_mode,
  channel_edit_media_parity_delta,
  channel_edit_media_surface_state,
  channel_edit_row_chrome_delta,
  channel_edit_row_slot_visible,
  channel_edit_seed_from_display,
  channel_edit_seed_plan,
  channel_edit_stream_surface_mode,
  channel_edit_surface_mode,
  channel_edit_tail_height_delta,
  channel_edit_tail_slot_open,
  css_cascade_priority,
  css_edit_override_beats_prosemirror,
} from "../../core-mbt/generated/core.js";

/**
 * Exhaustive model checker for Channel Read-to-Edit Layout Parity invariants
 * (Z3-proved in `packages/core-mbt/mbt/channel_edit_layout.mbt`).
 */

const BOOLS = [false, true];

test("exhaustive surface handoff matrix: zero collapsed loading state", () => {
  for (const editRequested of BOOLS) {
    for (const editorChunkReady of BOOLS) {
      const mode = channel_edit_surface_mode(editRequested, editorChunkReady);
      assert.ok(mode === 0 || mode === 1);
      assert.equal(mode, editRequested && editorChunkReady ? 1 : 0);
    }
  }
});

test("exhaustive stream-aware surface & seed plan matrices: streaming blocks stay Read and persisted overlays stay clean", () => {
  for (const editRequested of BOOLS) {
    for (const chunkReady of BOOLS) {
      for (const isWritingNew of BOOLS) {
        for (const isStreamActive of BOOLS) {
          for (const isSmoothDraining of BOOLS) {
            for (const wasEditing of BOOLS) {
              const mode = channel_edit_stream_surface_mode(
                editRequested,
                chunkReady,
                isWritingNew,
                isStreamActive,
                isSmoothDraining,
                wasEditing,
              );
              const blockedByStream = isWritingNew || ((isStreamActive || isSmoothDraining) && !wasEditing);
              assert.equal(mode, editRequested && chunkReady && !blockedByStream ? 1 : 0);
            }
          }
        }
      }
    }
  }

  for (const isWritingNew of BOOLS) {
    for (const isStreamActive of BOOLS) {
      for (const isSmoothDraining of BOOLS) {
        for (const hasPersistedOverlay of BOOLS) {
          for (const hasRemoteDraft of BOOLS) {
            for (const differs of BOOLS) {
              const plan = channel_edit_seed_plan(
                isWritingNew,
                isStreamActive,
                isSmoothDraining,
                hasPersistedOverlay,
                hasRemoteDraft,
                differs,
              );
              const expected = isWritingNew || isStreamActive || isSmoothDraining
                ? 0
                : hasPersistedOverlay && differs
                  ? 2
                  : hasRemoteDraft && differs
                    ? 3
                    : 1;
              assert.equal(plan, expected);
            }
          }
        }
      }
    }
  }
});

test("exhaustive row sibling chrome conservation: read and edit visibility always equal", () => {
  for (let slotKind = 0; slotKind <= 5; slotKind++) {
    for (const hasCardBody of BOOLS) {
      for (const slotEligible of BOOLS) {
        const readVis = channel_edit_row_slot_visible(slotKind, false, hasCardBody, slotEligible);
        const editVis = channel_edit_row_slot_visible(slotKind, true, hasCardBody, slotEligible);
        assert.equal(editVis, readVis, `slotKind=${slotKind} diverged between read and edit`);
        if (slotKind === 5) {
          assert.equal(editVis, hasCardBody && slotEligible);
        } else {
          assert.equal(editVis, slotEligible);
        }
      }
    }
  }
  for (const hasCardBody of BOOLS) {
    for (const e0 of BOOLS) {
      for (const e1 of BOOLS) {
        for (const e2 of BOOLS) {
          for (const e3 of BOOLS) {
            for (const e4 of BOOLS) {
              for (const e5 of BOOLS) {
                assert.equal(
                  channel_edit_row_chrome_delta(hasCardBody, e0, 21, e1, 28, e2, 24, e3, 32, e4, 28, e5, 30),
                  0,
                );
              }
            }
          }
        }
      }
    }
  }
});

test("exhaustive tail slot preservation matrix: inline block edit leaves tail height unchanged", () => {
  for (const eligible of BOOLS) {
    for (const hasDraftState of BOOLS) {
      for (const hasPersisted of BOOLS) {
        for (const emptyDesktop of BOOLS) {
          for (const insertActive of BOOLS) {
            const readOpen = channel_edit_tail_slot_open(eligible, hasDraftState, hasPersisted, emptyDesktop, false, insertActive);
            const editOpen = channel_edit_tail_slot_open(eligible, hasDraftState, hasPersisted, emptyDesktop, true, insertActive);
            assert.equal(editOpen, readOpen);
            assert.equal(
              channel_edit_tail_height_delta(eligible, hasDraftState, hasPersisted, emptyDesktop, insertActive, 58),
              0,
            );
          }
        }
      }
    }
  }
});

test("exhaustive focus scroll, image layout, inline code refs, mentions, display seed, and CSS cascade", () => {
  for (const isEdit of BOOLS) {
    for (const hasCoords of BOOLS) {
      assert.equal(channel_edit_focus_prevent_scroll(isEdit, hasCoords), isEdit || hasCoords);
    }
  }
  assert.equal(channel_edit_image_layout_mode(false), 0);
  assert.equal(channel_edit_image_layout_mode(true), 1);
  for (const isLone of BOOLS) {
    for (const isReq of BOOLS) {
      for (const inside of BOOLS) {
        assert.equal(channel_edit_inline_code_ref_promoted(isLone, isReq, inside), isLone && !isReq && !inside);
      }
    }
  }
  for (const hasLive of BOOLS) {
    for (const differs of BOOLS) {
      assert.equal(channel_edit_seed_from_display(hasLive, differs), hasLive && differs);
    }
  }
  // CSS Cascade Level 5 ordering checks
  assert.ok(css_cascade_priority(4, false, 101, 1) > css_cascade_priority(3, false, 300, 999));
  assert.ok(css_cascade_priority(3, true, 100, 1) > css_cascade_priority(4, true, 999, 999));
  for (const pmSpec of [0, 10, 100, 101]) {
    for (const ovSpec of [300, 301, 310, 400]) {
      assert.equal(css_edit_override_beats_prosemirror(pmSpec, 500, ovSpec, 10), true);
    }
  }
});

test("exhaustive inline media frame & presentation parity: Read and Edit never diverge", () => {
  for (const isAttachment of BOOLS) {
    for (const isVideo of BOOLS) {
      const readFrame = channel_edit_media_frame_mode(false, isAttachment, isVideo);
      const editFrame = channel_edit_media_frame_mode(true, isAttachment, isVideo);
      assert.equal(editFrame, readFrame, `frame mode diverged for isAttachment=${isAttachment}, isVideo=${isVideo}`);
      assert.equal(readFrame, !isAttachment ? 0 : isVideo ? 2 : 1);

      for (const hasUrl of BOOLS) {
        for (const loadFailed of BOOLS) {
          const readState = channel_edit_media_surface_state(false, isAttachment, isVideo, hasUrl, loadFailed);
          const editState = channel_edit_media_surface_state(true, isAttachment, isVideo, hasUrl, loadFailed);
          assert.equal(
            editState,
            readState,
            `surface state diverged for isAttachment=${isAttachment}, isVideo=${isVideo}, hasUrl=${hasUrl}, loadFailed=${loadFailed}`,
          );
          if (isAttachment) {
            assert.notEqual(editState, 4, "attachments must never fall back to raw filename label");
          }
          assert.equal(channel_edit_media_parity_delta(isAttachment, isVideo, hasUrl, loadFailed), 0);
        }
      }
    }
  }
});
