import type { AlternativeLocaleCopy, AlternativeSlug } from "../types";
import { scAlternativesCopyJaJson } from "#mbt/site_content_models";

export const alternativesCopyJa: Readonly<Record<AlternativeSlug, AlternativeLocaleCopy>> = JSON.parse(scAlternativesCopyJaJson()) as Readonly<Record<AlternativeSlug, AlternativeLocaleCopy>>;
