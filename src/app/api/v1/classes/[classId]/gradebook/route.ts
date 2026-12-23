import type { NextRequest } from "next/server";
import { handle, HttpError } from "@/lib/api/http";
import { getCurrentUser } from "@/lib/auth";
import { gradebookCsv } from "@/lib/gradebook";

export const GET = handle<{ params: Promise<{ classId: string }> }>(async (req: NextRequest, { params }) => {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "unauthorized", "Sign in first");
  const csv = await gradebookCsv(user.id, (await params).classId, req.nextUrl.searchParams.get("emails") === "1");
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="gradebook.csv"',
      "cache-control": "no-store",
    },
  });
});
