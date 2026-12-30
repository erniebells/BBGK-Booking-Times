import { prisma } from "./prisma";
import { matchPlayerHandicap } from "./handicap-place";
import { ensureFeeCatalog } from "./entry-fee-day";
import {
  bookingCategoryFeeRand,
  resolveBookingFeeCategory,
  type BookingFeeCatalog,
} from "./booking-fee-category";

export async function loadBookingFeeCatalog(): Promise<BookingFeeCatalog> {
  const catalog = await ensureFeeCatalog();
  return {
    competitionFeeRand: catalog.competitionFeeRand,
    prepaidDiscountRand: catalog.prepaidDiscountRand,
    categories: catalog.categories.map((category) => ({
      code: category.code,
      greenFeeRand: category.greenFeeRand,
    })),
  };
}

export async function classifyBookedPlayer(playerName: string): Promise<{
  isClubMember: boolean;
  isJunior: boolean;
  prepaid: boolean;
  playerUserId: string | null;
}> {
  const match = await matchPlayerHandicap(playerName);
  const user = match.playerUserId
    ? await prisma.user.findUnique({
        where: { id: match.playerUserId },
        select: {
          role: true,
          isJunior: true,
          greenFeesPrepaid: true,
        },
      })
    : null;
  const isClubMember = user?.role === "MEMBER" || !match.isVisitor;
  return {
    isClubMember,
    isJunior: Boolean(user?.isJunior),
    prepaid: Boolean(user?.greenFeesPrepaid),
    playerUserId: match.playerUserId,
  };
}

export async function resolvePlaceFeeAssignment(params: {
  playerName: string;
  chosenCategory?: string | null;
}): Promise<{
  feeCategoryCode: string;
  feeRand: number;
  isClubMember: boolean;
}> {
  const classified = await classifyBookedPlayer(params.playerName);
  const feeCategoryCode = resolveBookingFeeCategory({
    isClubMember: classified.isClubMember,
    isJunior: classified.isJunior,
    chosenCategory: params.chosenCategory,
  });
  const catalog = await loadBookingFeeCatalog();
  return {
    feeCategoryCode,
    feeRand: bookingCategoryFeeRand({
      categoryCode: feeCategoryCode,
      prepaid: classified.prepaid,
      catalog,
    }),
    isClubMember: classified.isClubMember,
  };
}
