import { HUB_ROUTES } from "@xmatrix/protocol";
import type { CliCommand } from "./cli-commands";

interface OpenRequest { requestRef: string; holder: string; text: string; by: string | null; held: boolean; asked: boolean }

/**
 * Read-only request listing. Write actions (ask, confirm, choose, reply,
 * refuse, broke, delegate, cancel) live exclusively in the live-document stream
 * (`⟦doc ...⟧ … ⟦/doc⟧`).
 */
export const NORN_REQUEST_COMMANDS: CliCommand[] = [
  {
    path: ["requests"], about: "List the open requests you hold and those your programs wait on",
    options: [{ name: "json", kind: "flag", help: "Print the requests as JSON" }],
    async run(call, { options }) {
      const { requests } = await call("GET", HUB_ROUTES.norn_requests) as { requests: OpenRequest[] };
      if (options.json) return { stdout: `${JSON.stringify(requests)}\n` };
      const lines = (title: string, rows: OpenRequest[], who: (row: OpenRequest) => string) => rows.length
        ? [title, ...rows.map(row => `  ${row.requestRef}\t${who(row)}\t${row.by ? `by ${row.by}\t` : ""}${row.text.split("\n")[0]}`)] : [];
      const text = [...lines("You hold:", requests.filter(row => row.held), () => "answer with ⟦doc request reply:<ref>⟧<answer>⟦/doc⟧"),
        ...lines("Your programs wait on:", requests.filter(row => row.asked), row => row.holder)];
      return { stdout: `${text.length ? text.join("\n") : "No open requests."}\n` };
    },
  },
];
