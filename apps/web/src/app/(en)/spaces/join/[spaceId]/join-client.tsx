"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useMutation } from "@tanstack/react-query";
import Link from "@/web/link";
import { useRouter } from "@/web/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { pageApi } from "@/lib/pages/page-client";
import { userErrorMessage } from "@/lib/user-facing-error";

/**
 * Joining an open project (docs/design/open-project-governance.md §1): signed
 * in with a linked GitHub account, you take part as a participant; what you
 * start goes to the project's intake.
 */
export function SpaceJoinClient({ spaceId }: { spaceId: string }) {
  const router = useRouter();
  const { loading, session } = useAuth();
  const here = `/spaces/join/${encodeURIComponent(spaceId)}`;
  // Joining is one request. Once it is through the page is on its way to the Space, so the button stays held;
  // a failure gives it back.
  const joining = useMutation({
    mutationFn: (accessToken: string) => pageApi.participate(spaceId, accessToken),
    onSuccess: () => router.push(`/app/${encodeURIComponent(spaceId)}`),
  });
  const busy = joining.isPending || joining.isSuccess;
  const error = joining.error ? userErrorMessage(joining.error, "Couldn't join this Space") : null;

  const join = () => {
    if (session?.access_token) joining.mutate(session.access_token);
    else router.push(`/login?next=${encodeURIComponent(here)}`);
  };

  return (
    <main className="site-page flex min-h-screen items-center justify-center px-4 py-10" data-testid="space-join">
      <div className="w-full max-w-md space-y-4 rounded-xl border bg-background p-6 shadow-sm">
        <h1 className="text-2xl font-black">Take part in this project</h1>
        <p className="text-sm text-muted-foreground">
          You join as a participant. Conversations you start go to the project&apos;s intake, where its Agents
          bring them to the right place. Your merged pull requests make you a contributor.
        </p>
        <Button className="w-full" disabled={loading || busy} onClick={() => void join()}>
          {busy && <AnimatedIcon icon={Loader2} className="size-4 animate-spin" />} Join
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}{" "}
            {/github/iu.test(error) && <Link className="underline" href="/app?view=profile">Open your profile</Link>}
          </p>
        )}
      </div>
    </main>
  );
}
