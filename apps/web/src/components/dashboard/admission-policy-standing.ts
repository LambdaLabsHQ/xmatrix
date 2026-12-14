import type { SettingDescriptor } from "@xmatrix/protocol";
import { settingsCardCopy, type SettingsCardCopy } from "./settings-card-copy";

/** The Space's adopted admission policy as the Hub reads it for this viewer; its text only for one who may adopt. */
export interface AdmissionPolicyView {
  policy?: { pageId: string; pagePublicId?: string | null; libraryName: string; sourceText: string; adoptedAt: string };
  canAdopt: boolean;
  /** Where the adopted library stands on its Page now. */
  setting?: SettingDescriptor;
}

/** What the row says about the adopted text against its Page, and whether the Page's text can replace it. */
export function admissionPolicyStanding(view: AdmissionPolicyView, copy: SettingsCardCopy = settingsCardCopy("en")): { word: string; note?: string; adoptable?: string } {
  const { setting } = view;
  if (!setting || setting.satisfied) return { word: copy.inEffect };
  if (setting.state === "invalid") {
    return { word: copy.inEffect, note: copy.brokenOnPageNote(setting.problem ?? "") };
  }
  return { word: copy.editedOnPage, note: copy.editedOnPageNote,
    ...(view.canAdopt && setting.canWrite && setting.value ? { adoptable: setting.value } : {}) };
}
