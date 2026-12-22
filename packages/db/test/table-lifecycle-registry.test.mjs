import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { buildSchemaFromMigrations } from "../../../scripts/check-db-sql-schema.mjs";
import {
  CHANNEL_MOVE_CLASSIFIED_TABLES,
  CHANNEL_MOVE_FACT_STEPS,
  CHANNEL_PURGE_EXCLUDED_TABLES,
  CHANNEL_PURGE_STEPS,
  CONVERSATION_LINKED_PAGE_TABLES,
  PAGE_REMOVE_DIRECT_TABLES,
  PAGE_REMOVE_EXCLUDED_TABLES,
  SPACE_PURGE_EXCLUDED_TABLES,
  SPACE_PURGE_STEPS,
} from "../dist/table-lifecycle-registry.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const migrationsDir = path.join(repoRoot, "packages/db/migrations");

test("declarative PG table lifecycle registry covers every live migrated table across Space, Channel, Move, and Page scopes", () => {
  const schema = buildSchemaFromMigrations(migrationsDir);
  const tablesWith = (...requiredCols) =>
    [...schema.entries()]
      .filter(([, cols]) => cols && requiredCols.every((col) => cols.has(col)))
      .map(([name]) => name)
      .sort();

  // 1. Every table referenced in the registry exists in the live migrated schema.
  const allRegistryTables = [
    ...SPACE_PURGE_STEPS.map((s) => s.table),
    ...Object.keys(SPACE_PURGE_EXCLUDED_TABLES),
    ...CHANNEL_PURGE_STEPS.map((s) => s.table),
    ...Object.keys(CHANNEL_PURGE_EXCLUDED_TABLES),
    ...CHANNEL_MOVE_FACT_STEPS.map(([, table]) => `data.${table}`),
    ...CONVERSATION_LINKED_PAGE_TABLES,
    ...Object.keys(CHANNEL_MOVE_CLASSIFIED_TABLES),
    ...PAGE_REMOVE_DIRECT_TABLES,
    ...Object.keys(PAGE_REMOVE_EXCLUDED_TABLES),
  ];
  const unknownTables = allRegistryTables.filter((t) => !schema.has(t));
  assert.deepEqual(unknownTables, [], "Lifecycle registry references dropped or unknown tables");

  // 2. Space purge completeness: every table with space_id is purged or explicitly excluded.
  const spaceAccounted = new Set([
    ...SPACE_PURGE_STEPS.map((s) => s.table),
    ...Object.keys(SPACE_PURGE_EXCLUDED_TABLES),
  ]);
  const missingSpace = tablesWith("space_id").filter((t) => !spaceAccounted.has(t));
  assert.deepEqual(missingSpace, [], "Tables with space_id missing from SPACE_PURGE_STEPS / SPACE_PURGE_EXCLUDED_TABLES");

  // 3. Channel purge completeness: every table with channel_id / conversation_id / source_channel_id / container_id / doc_id.
  const channelAccounted = new Set([
    ...CHANNEL_PURGE_STEPS.map((s) => s.table),
    ...Object.keys(CHANNEL_PURGE_EXCLUDED_TABLES),
  ]);
  for (const col of ["channel_id", "conversation_id", "source_channel_id", "container_id", "doc_id"]) {
    const missing = tablesWith(col).filter((t) => !channelAccounted.has(t));
    assert.deepEqual(missing, [], `Tables with ${col} missing from CHANNEL_PURGE_STEPS / CHANNEL_PURGE_EXCLUDED_TABLES`);
  }

  // 4. Cross-Space Channel move completeness: every table with (space_id, channel_id) + every conversation_id table.
  const moveAccounted = new Set([
    ...CHANNEL_MOVE_FACT_STEPS.map(([, table]) => `data.${table}`),
    ...Object.keys(CHANNEL_MOVE_CLASSIFIED_TABLES),
  ]);
  const missingMove = tablesWith("space_id", "channel_id").filter((t) => !moveAccounted.has(t));
  assert.deepEqual(missingMove, [], "Tables with (space_id, channel_id) missing from CHANNEL_MOVE_FACT_STEPS / CHANNEL_MOVE_CLASSIFIED_TABLES");

  const conversationDetachSet = new Set(CONVERSATION_LINKED_PAGE_TABLES);
  const missingConversationDetach = tablesWith("conversation_id").filter((t) => !conversationDetachSet.has(t));
  assert.deepEqual(missingConversationDetach, [], "Tables with conversation_id missing from CONVERSATION_LINKED_PAGE_TABLES");

  // 5. Page removal completeness: every table with page_id is removed directly or explicitly excluded.
  const pageAccounted = new Set([
    ...PAGE_REMOVE_DIRECT_TABLES,
    ...Object.keys(PAGE_REMOVE_EXCLUDED_TABLES),
  ]);
  const missingPage = tablesWith("page_id").filter((t) => !pageAccounted.has(t));
  assert.deepEqual(missingPage, [], "Tables with page_id missing from PAGE_REMOVE_DIRECT_TABLES / PAGE_REMOVE_EXCLUDED_TABLES");
});
