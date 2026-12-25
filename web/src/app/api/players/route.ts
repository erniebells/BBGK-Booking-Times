import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  loadPlayerDirectory,
  suggestDirectoryPlayers,
} from "@/lib/player-directory";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const query = new URL(request.url).searchParams.get("q") ?? "";
  const entries = await loadPlayerDirectory();
  const players = suggestDirectoryPlayers(entries, query).map((entry) => ({
    name: entry.name,
    kind: entry.kind,
  }));
  return NextResponse.json(
    { players },
    { headers: { "Cache-Control": "no-store" } },
  );
}
