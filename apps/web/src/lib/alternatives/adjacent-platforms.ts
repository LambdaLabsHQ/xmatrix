import type { AlternativeEntry } from "./types";
import { scAdjacentPlatformsJson } from "#mbt/site_content_models";

export const adjacentPlatformEntries: Readonly<AlternativeEntry[]> = JSON.parse(scAdjacentPlatformsJson()) as Readonly<AlternativeEntry[]>;
