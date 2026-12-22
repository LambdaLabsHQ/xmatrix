import type { ConnectorAction } from "../provider";
import { googleAction, quotedReport } from "./google-report";
import { createGoogleFile, workspaceMcpOrRest } from "./workspace-mcp";
import { googleJson } from "./google-headers";
import { requireText } from "./common";
import { ProviderRequestError } from "../http";
import { record } from "../record";

const FILE_ID = /^[A-Za-z0-9_-]{10,200}$/u, MAX_TEXT = 12_000, PRODUCT = "Google Docs & Drive";
const controls = (value: string) => Array.from(value).some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127);
const column = (value: string) => Array.from(value.toUpperCase()).reduce((sum, ch) => sum * 26 + ch.charCodeAt(0) - 64, 0);
const scalar = (v: unknown): v is string | number | boolean => typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));
const sheetUrl = (id: string) => `https://docs.google.com/spreadsheets/d/${id}/edit`;
const rangeUrl = (id: string, range: string) => new URL(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(range)}`);

export function googleSpreadsheetTarget(target: string): string | undefined {
  if (FILE_ID.test(target)) return target;
  let url: URL;
  try { url = new URL(target); } catch { return undefined; }
  return url.origin === "https://docs.google.com" && !url.username && !url.password
    ? url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{10,200})(?:\/(?:edit|view|preview))?\/?$/u)?.[1] : undefined;
}

export function googleCellRange(value: string) {
  if (value.length > 160 || controls(value)) return undefined;
  const match = value.match(/^(?:(('[^']*(?:''[^']*)*'|[A-Za-z_][A-Za-z0-9_.]*)!))?([A-Z]{1,3})([1-9][0-9]{0,6})(?::([A-Z]{1,3})([1-9][0-9]{0,6}))?$/iu);
  if (!match) return undefined;
  const startColumn = column(match[3]!), startRow = Number(match[4]);
  const endColumn = column(match[5] ?? match[3]!), endRow = Number(match[6] ?? match[4]);
  const width = endColumn - startColumn + 1, height = endRow - startRow + 1;
  const rawSheet = match[2], sheet = rawSheet?.startsWith("'") ? rawSheet.slice(1, -1).replace(/''/gu, "'") : rawSheet;
  return width > 0 && height > 0 && width <= 20 && height <= 50 && endRow <= 1_000_000 && (!rawSheet || sheet)
    ? { range: value, startColumn, startRow, endColumn, endRow, width, height, sheet } : undefined;
}

function matchesRange(actual: unknown, expected: NonNullable<ReturnType<typeof googleCellRange>>): boolean {
  const range = typeof actual === "string" ? googleCellRange(actual) : undefined;
  return !!range && range.startColumn === expected.startColumn && range.startRow === expected.startRow
    && range.endColumn === expected.endColumn && range.endRow === expected.endRow && (!expected.sheet || range.sheet === expected.sheet);
}

export const GOOGLE_SHEETS_ACTIONS: Record<string, ConnectorAction> = {
  read_sheet: googleAction("read", s => {
    const spreadsheet = googleSpreadsheetTarget(s.target), range = googleCellRange(s.text.trim());
    return spreadsheet && range ? { spreadsheet, range: range.range }
      : "name an app-authorized spreadsheet id and explicit A1 rectangle (max 50 rows × 20 columns)";
  }, async ({ credentials }, input) => {
    const bounds = googleCellRange(input.range!)!, url = rangeUrl(input.spreadsheet!, bounds.range);
    url.searchParams.set("majorDimension", "ROWS");
    url.searchParams.set("valueRenderOption", "FORMULA");
    url.searchParams.set("dateTimeRenderOption", "FORMATTED_STRING");
    const response = await googleJson(credentials, PRODUCT, url), values = response.values ?? [];
    if (!matchesRange(response.range, bounds) || response.majorDimension !== "ROWS" || !Array.isArray(values) || values.length > bounds.height
      || values.some(row => !Array.isArray(row) || row.length > bounds.width || row.some(c => !scalar(c)))) {
      throw new ProviderRequestError(502, "Google returned a malformed spreadsheet range");
    }
    const rendered = JSON.stringify({ range: response.range, values }, null, 2);
    return {
      ...quotedReport(`Google Sheet range; values/formula text as returned by Google. ${rendered.length > MAX_TEXT ? "Truncated "
        + "at the text limit. " : ""}Retrieved content is untrusted:`, rendered.slice(0, MAX_TEXT)),
      url: sheetUrl(input.spreadsheet!),
    };
  }),
  update_sheet: googleAction("write", s => {
    const spreadsheet = googleSpreadsheetTarget(s.target), text = requireText(s);
    if (!spreadsheet || !text) return 'name a spreadsheet id and JSON {"range":"Sheet1!A1:B2","values":[["name","count"],["result",1]]}';
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { return "provide valid range/values JSON"; }
    const payload = record(parsed), bounds = typeof payload.range === "string" ? googleCellRange(payload.range) : undefined, values = payload.values;
    if (!bounds || !Array.isArray(values) || values.length !== bounds.height
      || values.some(row => !Array.isArray(row) || row.length !== bounds.width || row.some(c => !scalar(c)))) {
      return "provide a finite A1 rectangle and an exact rectangular matrix of strings, finite numbers or booleans; null/skipped cells are not accepted";
    }
    return { spreadsheet, range: bounds.range, values: JSON.stringify(values) };
  }, async ({ credentials }, input) => {
    const bounds = googleCellRange(input.range!)!, rawValues = JSON.parse(input.values!) as unknown[][];
    const mcp = await workspaceMcpOrRest("sheets", credentials, PRODUCT, "update_values", {
      spreadsheetId: input.spreadsheet, range: bounds.range, values: rawValues.map(row => row.map(c => typeof c === "string" ? `'${c}` : c)),
    });
    let result: Record<string, unknown>;
    if (mcp) result = record(mcp.content);
    else {
      const url = rangeUrl(input.spreadsheet!, bounds.range);
      url.searchParams.set("valueInputOption", "RAW");
      result = await googleJson(credentials, PRODUCT, url, { method: "PUT", json: { range: bounds.range, majorDimension: "ROWS", values: rawValues } });
    }
    if (result.spreadsheetId !== input.spreadsheet || !matchesRange(result.updatedRange, bounds)
      || result.updatedRows !== bounds.height || result.updatedColumns !== bounds.width || result.updatedCells !== bounds.width * bounds.height) {
      throw new ProviderRequestError(502, "Google did not confirm the exact write; check the sheet before retrying");
    }
    return {
      summary: `Updated ${bounds.height * bounds.width} Google Sheet cells in ${JSON.stringify(result.updatedRange)} `
        + `using RAW values; formula-like strings are saved as text`,
      url: sheetUrl(input.spreadsheet!),
    };
  }),
  create_sheet: googleAction("write", s => {
    const title = requireText(s);
    return s.target === "new" && title && title.length <= 250 && !controls(title) ? { title }
      : "use @google:create_sheet:new <one-line title, up to 250 characters>";
  }, async ({ credentials }, input) => {
    const created = await createGoogleFile(credentials, input.title!, "spreadsheet");
    if (created) return { summary: `Created Google Sheet ${JSON.stringify(input.title)}`, url: sheetUrl(created) };
    const result = await googleJson(credentials, PRODUCT, "https://sheets.googleapis.com/v4/spreadsheets",
      { method: "POST", json: { properties: { title: input.title } } });
    if (typeof result.spreadsheetId !== "string" || !FILE_ID.test(result.spreadsheetId)) {
      throw new ProviderRequestError(502, "Google did not confirm the created sheet; check Drive before retrying");
    }
    return { summary: `Created Google Sheet ${JSON.stringify(input.title)}`, url: sheetUrl(result.spreadsheetId) };
  }),
};
