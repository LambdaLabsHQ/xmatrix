"use client";

import dynamic from "@/web/dynamic";
import type { ComponentProps } from "react";
import type { ComposerEditor, ComposerField, ComposerKeyEvent } from "./composer-editor";

export type { ComposerField, ComposerKeyEvent };

type ComposerEditorProps = ComponentProps<typeof ComposerEditor>;

/** Begins fetching the ProseMirror composer editor chunk ahead of first focus. */
export function preloadComposerEditor(): Promise<typeof import("./composer-editor")> {
  return import("./composer-editor");
}

export const LazyComposerEditor = dynamic<ComposerEditorProps>(
  () => preloadComposerEditor().then((module) => module.ComposerEditor),
  {
    ssr: false,
    loading: () => <div className="min-h-[24px] flex-1" aria-hidden="true" />,
  },
);
