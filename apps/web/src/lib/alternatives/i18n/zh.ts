import type { AlternativeLocaleCopy, AlternativeSlug } from "../types";
import { scAlternativesCopyZhJson } from "#mbt/site_content_models";

export const alternativesCopyZh: Readonly<Record<AlternativeSlug, AlternativeLocaleCopy>> = JSON.parse(scAlternativesCopyZhJson()) as Readonly<Record<AlternativeSlug, AlternativeLocaleCopy>>;
