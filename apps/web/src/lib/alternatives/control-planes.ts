import type { AlternativeEntry } from "./types";
import { scControlPlanesJson } from "#mbt/site_content_models";

export const controlPlaneEntries: Readonly<AlternativeEntry[]> = JSON.parse(scControlPlanesJson()) as Readonly<AlternativeEntry[]>;
