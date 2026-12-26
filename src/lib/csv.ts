/** One CSV cell value. */
export type CsvCell = string | number | null | undefined;

/**
 * Builds CSV text. Text starting with = + - @, a tab or a carriage return would run as a formula in Excel,
 * so it gets a leading apostrophe (CSV injection); every cell is quoted. Used by the browser and the server.
 */
export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const escape = (val: CsvCell) => {
    const text = val === null || val === undefined ? "" : String(val);
    const safe = typeof val === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
}
