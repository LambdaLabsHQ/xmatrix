import { Suspense } from "react";

import GlassLab from "./lab";

/* A design bench for the liquid-glass parameters, never served in production. */
export default function GlassLabPage() {
  return (
    <Suspense>
      <GlassLab />
    </Suspense>
  );
}
