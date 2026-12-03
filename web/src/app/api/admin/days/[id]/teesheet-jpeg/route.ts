import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { buildTeeSheetJpegModel } from "@/lib/teesheet-jpeg";

/** JSON model for client-side WhatsApp JPEG canvas render. */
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
  const model = await buildTeeSheetJpegModel(id);
  if (!model) {
    return NextResponse.json({ error: "Day not found" }, { status: 404 });
  }

  return NextResponse.json(model, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
