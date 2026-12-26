import { toCsv } from "@/lib/csv";
import { handler } from "@/server/http/handler";
import { whenAdminOn } from "@/server/services/office";
import { report, reportInput } from "@/server/services/reports";

export const maxDuration = 30;

/**
 * GET /api/v1/reports/<name>.csv?from=&to= — one Reports table as a CSV file (cells that could run as a
 * spreadsheet formula are escaped). Trainers get their own batches; money reports need reports.finance.
 */
export const GET = handler({
  access: "reports.view",
  input: reportInput,
  rateLimits: [{ rule: { name: "report-csv", limit: 60, windowSec: 60 * 60 }, by: "user" }],
  run: ({ user, params, input }) =>
    whenAdminOn(async () => {
      const name = String(params.name ?? "").replace(/\.csv$/, "");
      const res = await report(user!, name, input);
      if (!res.ok) return res;
      const { headers, rows, from, to } = res.data;
      // A byte-order mark so Excel reads ₹ and Indian names correctly.
      return new Response(`\uFEFF${toCsv(headers, rows)}\n`, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="feta-${res.data.name}-${from}-${to}.csv"`,
          "cache-control": "private, no-store",
        },
      });
    }),
});
