import type { SettingDescriptor } from "@xmatrix/protocol";

/** The Space's adopted admission policy as the Hub reads it for this viewer; its text only for one who may adopt. */
export interface AdmissionPolicyView {
  policy?: { pageId: string; libraryName: string; sourceText: string; adoptedAt: string };
  canAdopt: boolean;
  /** Where the adopted library stands on its Page now. */
  setting?: SettingDescriptor;
}

/** What the row says about the adopted text against its Page, and whether the Page's text can replace it. */
export function admissionPolicyStanding(view: AdmissionPolicyView): { word: string; note?: string; adoptable?: string } {
  const { setting } = view;
  if (!setting || setting.satisfied) return { word: "In effect" };
  if (setting.state === "invalid") {
    return { word: "In effect", note: `The rules on its Page now have errors and cannot be approved; the approved rules stay in effect. ${setting.problem ?? ""}`.trim() };
  }
  return { word: "Edited on its Page", note: "The rules were edited on their Page since; the approved rules stay in effect until the edit is approved.",
    ...(view.canAdopt && setting.canWrite && setting.value ? { adoptable: setting.value } : {}) };
}
