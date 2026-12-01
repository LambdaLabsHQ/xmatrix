"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useEffect, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FileText, Loader2 } from "lucide-react";
import { WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { actionClass } from "@/components/ui/action-tone";
import { ConnectorCopyLine, ConnectorRow, ConnectorRows } from "./connector-page";
import { xmatrixApiRequest, XMatrixApiError } from "@/lib/query/api-client";
import { loadGoogleDocPicker, openGoogleDocPicker, type GooglePickerConfiguration } from "@/lib/google-doc-picker";

type PickedFile = { id: string; name: string; url: string; kind?: "doc" | "sheet" };

export function GoogleDocFileSelection({ spaceId, token }: { spaceId: string; token: string }) {
  // The picker's configuration and script are one read per Space; choosing a file is one request. Whether each
  // is ready, on its way or failed is read from it; leaving closes an open picker.
  const setup = useQuery({
    queryKey: ["google-doc-picker", spaceId],
    queryFn: async ({ signal }) => ({
      config: await xmatrixApiRequest<GooglePickerConfiguration>({
        url: WEB_PROXY_ROUTES.space_app_connection_google_picker(spaceId), token, signal }),
      sdk: await loadGoogleDocPicker(),
    }),
    enabled: Boolean(token), retry: false, staleTime: Infinity,
  });
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  const choosing = useMutation({
    mutationFn: ({ config, sdk }: NonNullable<typeof setup.data>) => new Promise<PickedFile | null>((resolve, reject) => {
      cancel.current = openGoogleDocPicker(sdk, config, {
        origin: window.location.origin,
        onCancel: () => resolve(null),
        onError: message => reject(new Error(message)),
        onSelect: id => void xmatrixApiRequest<{ file: PickedFile }>({
          url: WEB_PROXY_ROUTES.space_app_connection_google_picker(spaceId), method: "POST", token, body: { fileId: id },
        }).then(result => resolve(result.file), () => reject(new Error(
          "This Space could not access that file. Choose the connected Google account, or reconnect Google."))),
      });
    }),
  });
  const ready = setup.data;
  const busy = choosing.isPending;
  const file = choosing.data ?? null;
  const error = setup.error ? setup.error instanceof XMatrixApiError && setup.error.status === 503
    ? "Google file selection is not configured yet. Documents created through xMatrix can still be used."
    : "File selection requires a Space admin and a configured Google connection." : choosing.error?.message ?? null;
  const select = () => { if (ready && !busy) choosing.mutate(ready); };

  const readCommand = file ? file.kind === "sheet" ? `@google:read_sheet:${file.id} A1:T20` : `@google:read_doc:${file.id}` : "";
  return <div>
    <button type="button" className={actionClass({ variant: "secondary", size: "sm" })} disabled={!ready || busy} onClick={select}>
      {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <FileText className="size-3.5" />} {busy ? "Selecting file" : "Choose a Doc or Sheet"}
    </button>
    {error ? <p role="alert" className="mt-2 text-[13px] text-destructive">{error}</p> : null}
    {file ? <ConnectorRows className="mt-2">
      <ConnectorRow title={<a href={file.url} target="_blank" rel="noopener noreferrer" className="underline">{file.name}</a>}
        meta={file.kind === "sheet"
          ? "Post this in the channel that should read it. It reads A1:T20 of the first worksheet; change the range to the one you need."
          : "Post this in the channel that should read it. Writes follow that channel's permissions."}>
        <div className="mt-1.5"><ConnectorCopyLine value={readCommand} label="file read command" /></div>
      </ConnectorRow>
    </ConnectorRows> : null}
  </div>;
}
