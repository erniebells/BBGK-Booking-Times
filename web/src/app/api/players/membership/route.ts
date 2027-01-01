import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { classifyBookedPlayer } from "@/lib/booking-fee-resolve";
import {
  bookingCategoryFeeRand,
  resolveBookingFeeCategory,
} from "@/lib/booking-fee-category";
import { loadBookingFeeCatalog } from "@/lib/booking-fee-resolve";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const name = new URL(request.url).searchParams.get("name") ?? "";
  if (!name.trim()) {
    return NextResponse.json({ error: "Missing name" }, { status: 400 });
  }

  const classified = await classifyBookedPlayer(name);
  const catalog = await loadBookingFeeCatalog();
  const categoryCode = resolveBookingFeeCategory({
    isClubMember: classified.isClubMember,
    isJunior: classified.isJunior,
  });
  return NextResponse.json(
    {
      isClubMember: classified.isClubMember,
      isJunior: classified.isJunior,
      prepaid: classified.prepaid,
      categoryCode,
      feeRand: bookingCategoryFeeRand({
        categoryCode,
        prepaid: classified.prepaid,
        catalog,
      }),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
