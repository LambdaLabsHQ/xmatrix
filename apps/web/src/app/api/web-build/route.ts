import { NextResponse } from "next/server";
import { currentWebBuildId } from "@/lib/web-release-meta";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { buildId: currentWebBuildId() },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        Pragma: "no-cache",
      },
    }
  );
}
