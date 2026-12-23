import type { NextRequest } from "next/server";
import { exportCsv } from "@/lib/sessions";
import { bearerToken, handle } from "@/lib/api/http";

type Ctx = { params: Promise<{ code: string }> };

export const GET = handle<Ctx>(async (req: NextRequest, { params }) => {
  const { code } = await params;
  const csv = await exportCsv(code, bearerToken(req));
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="quizza-${code}.csv"`,
      "cache-control": "private, no-store",
    },
  });
});
