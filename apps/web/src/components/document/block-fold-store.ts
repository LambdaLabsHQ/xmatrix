"use client";

import { createContext, useContext } from "react";

/**
 * Per-block UI fold & wrap state shared across Read (`RichMessageContent`) and
 * Edit (`LiveBlockEditor`) so toggling Read <-> Edit never expands collapsed
 * long code blocks or collapsed Plan Steps cards and never resets line-wrap.
 */
export interface DocumentBlockFoldStore {
  readonly expandedCodeBlocks: Set<string>;
  readonly wrappedCodeBlocks: Set<string>;
  readonly sourceViewMermaidBlocks: Set<string>;
  readonly collapsedTaskLists: Set<string>;
}

export function createDocumentBlockFoldStore(): DocumentBlockFoldStore {
  return {
    expandedCodeBlocks: new Set<string>(),
    wrappedCodeBlocks: new Set<string>(),
    sourceViewMermaidBlocks: new Set<string>(),
    collapsedTaskLists: new Set<string>(),
  };
}

/** Deterministic key matching a fenced code block across Read (cached AST blocks) and Edit (ProseMirror NodeView). */
export function codeBlockFoldKey(language: string, text: string): string {
  const normalized = text.replace(/\n$/u, "");
  return `${language.trim().toLowerCase()}\u0000${normalized.length}\u0000${normalized.slice(0, 120)}`;
}

/** Deterministic key matching a pure task list across Read (`TaskPlanCard`) and Edit (`BulletListView`). */
export function taskListFoldKey(previews: readonly string[]): string {
  return `${previews.length}\u0000${previews.map((p) => p.slice(0, 48)).join("\u0000")}`;
}

const DocumentBlockFoldContext = createContext<DocumentBlockFoldStore | undefined>(undefined);

export const DocumentBlockFoldProvider = DocumentBlockFoldContext.Provider;

export function useDocumentBlockFoldStore(): DocumentBlockFoldStore | undefined {
  return useContext(DocumentBlockFoldContext);
}
