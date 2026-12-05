import contract from "./channel-control-contract.json" with { type: "json" };

/**
 * Single cross-language contract for Channel control boundaries, retired
 * imperative chat rules, and marked `⟦doc …⟧` control verbs. Embedded by Rust
 * (`packages/cli-rs`) and verified against TypeScript, Hub persistence, and
 * Agent runtime prompts in CI.
 */
export const CHANNEL_CONTROL_CONTRACT = Object.freeze(contract);
