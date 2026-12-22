import type { AlternativeEntry } from "./types";
import { scDirectCompetitorsJson } from "#mbt/site_content_models";

export const directCompetitorEntries: Readonly<AlternativeEntry[]> = JSON.parse(scDirectCompetitorsJson()) as Readonly<AlternativeEntry[]>;
