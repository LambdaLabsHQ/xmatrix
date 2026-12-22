import type { AlternativeLocaleCopy, AlternativeSlug } from "../types";
import { scAlternativesCopyZhTwJson } from "#mbt/site_content_models";

export const alternativesCopyZhTw: Readonly<Record<AlternativeSlug, AlternativeLocaleCopy>> = JSON.parse(scAlternativesCopyZhTwJson()) as Readonly<Record<AlternativeSlug, AlternativeLocaleCopy>>;
