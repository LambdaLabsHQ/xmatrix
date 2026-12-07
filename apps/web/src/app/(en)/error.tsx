"use client";

import { AppFailureScreen } from "@/components/app-failure/app-failure-screen";

export default function RouteError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <AppFailureScreen {...props} boundary="route" />;
}
