import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  buildMonthlySummaryCsv,
  buildMonthlySummaryXlsx,
} from "@/lib/entry-fee-export";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const month = url.searchParams.get("month") ?? "";
  const format = url.searchParams.get("format") ?? "csv";
  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const monthNum = Number(monthStr);
  if (!Number.isInteger(year) || !Number.isInteger(monthNum)) {
    return NextResponse.json({ error: "Invalid month" }, { status: 400 });
  }

  if (format === "xlsx") {
    const built = await buildMonthlySummaryXlsx(year, monthNum);
    return new NextResponse(new Uint8Array(built.buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${built.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const built = await buildMonthlySummaryCsv(year, monthNum);
  return new NextResponse(built.csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${built.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
