import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { buildBookerContactsCsv } from "@/lib/booker-contacts-csv";

/** Admin-only CSV: bookers' phone/WhatsApp, tee time, and names booked. */
export async function GET(
  _request: Request,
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
  const built = await buildBookerContactsCsv(id);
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
