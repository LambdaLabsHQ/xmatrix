"use client";

import type { CSSProperties } from "react";
import dynamic from "@/web/dynamic";
import type { PreviewScene } from "@/components/landing/app-window-preview";
import { useMedia, useNear } from "@/components/landing/use-media";

// The app's own components measure the window and read browser-only state, so
// they render on the client.
const AppWindowPreview = dynamic(
  () => import("@/components/landing/app-window-preview").then((module) => module.AppWindowPreview),
  { ssr: false },
);

// A desktop shows the macOS window; a phone shows the same app in an iPhone,
// the way the iOS app (a web container) shows it.
const DESKTOP_QUERY = "(min-width: 768px)";

/** The real xMatrix app in a macOS window. The frame is drawn at once; the app in it mounts as it nears the screen. */
function MacWindow() {
  const [frame, near] = useNear<HTMLDivElement>();
  return (
    <div
      ref={frame}
      className="site-app-window"
      role="img"
      aria-label="xMatrix 5.0 showing a unified Flow and Memory sidebar beside a borderless live Flow with an inline Norn decision card"
    >
      <div className="site-app-window-content" inert>
        {near && <AppWindowPreview chrome="desktop" />}
      </div>
      <span className="site-app-window-lights" aria-hidden>
        <span />
        <span />
        <span />
      </span>
    </div>
  );
}

const PHONE_ART: Record<PreviewScene, string> = {
  landing: "xMatrix 5.0 on an iPhone, showing a live Flow document with an inline Norn decision card and the Flow and Memory tab bar",
  launch: "xMatrix 5.0 on an iPhone, showing a live Flow where Claude, Codex and Cursor update the 5.0 launch alongside Space Dream",
};

/**
 * The same app in an iPhone, laid out at an iPhone's width, in the Flow
 * `scene` names. `size` scales the whole phone (1 is 300px wide); `corner`
 * stands it in the lower right corner of the stage that holds it.
 */
export function Phone({ scene = "landing", size, corner = false }: { scene?: PreviewScene; size?: number; corner?: boolean }) {
  const style = {
    ...(size ? { "--site-phone-size": size } : {}),
    ...(corner ? { position: "absolute", right: 0, bottom: 0, margin: 0 } : {}),
  } as CSSProperties;
  const [frame, near] = useNear<HTMLDivElement>();
  return (
    <div ref={frame} className="site-phone" role="img" aria-label={PHONE_ART[scene]} style={style}>
      <div className="site-phone-screen">
        <div className="site-app-window-content" inert>
          {near && <AppWindowPreview scene={scene} chrome="phone" />}
        </div>
        <span className="site-phone-island" aria-hidden />
      </div>
    </div>
  );
}

/** The real xMatrix app in a macOS window on a desktop, in an iPhone on a phone. */
export function AppWindow() {
  return useMedia(DESKTOP_QUERY) ? <MacWindow /> : <Phone />;
}
