"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { agentFaceUrl } from "@xmatrix/protocol";

import type { PublicPagePresent as Present } from "@/lib/pages/public-page";

/** The page re-reads itself while visible so Agent edits appear without polling hidden tabs. */
export function PublicPageRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refreshIfVisible, 15_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [router]);
  return null;
}

const FACE_CLASS =
  "public-page-face not-first:-ml-[6px] size-[22px] rounded-full object-cover shadow-[0_0_0_2px_var(--app-panel-paper)] data-[working]:animate-[public-page-face-beat_1.6s_ease-in-out_infinite] motion-reduce:data-[working]:animate-none";

/** One face per writer: an Agent's own face, a person's colour; a writer at work now beats. */
export function PublicPageFaces({ writers }: { writers: (Present & { working: boolean })[] }) {
  return (
    <span className="public-page-faces inline-flex" aria-hidden>
      {writers.map((writer) => {
        const face = writer.kind === "agent" ? agentFaceUrl(writer.name) : undefined;
        return face
          // eslint-disable-next-line @next/next/no-img-element -- an Agent's face is a small static asset.
          ? <img key={writer.name} src={face} alt="" className={FACE_CLASS} data-working={writer.working || undefined} />
          : <span key={writer.name} className={FACE_CLASS} data-working={writer.working || undefined}
            style={{ backgroundColor: writer.color }} />;
      })}
    </span>
  );
}
