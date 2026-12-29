import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { buildDayFeeCsv, buildDayFeeXlsx } from "@/lib/entry-fee-export";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const format = new URL(request.url).searchParams.get("format") ?? "csv";
  if (format === "xlsx") {
    const built = await buildDayFeeXlsx(id);
    if (!built) {
      return NextResponse.json({ error: "Day not found" }, { status: 404 });
    }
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

  const built = await buildDayFeeCsv(id);
  if (!built) {
    return NextResponse.json({ error: "Day not found" }, { status: 404 });
  }
  return new NextResponse(built.csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${built.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
