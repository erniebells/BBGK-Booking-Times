import {
  computePlayerFeeRand,
  DEFAULT_COMPETITION_FEE_RAND,
  DEFAULT_FEE_CATEGORIES,
  DEFAULT_PREPAID_DISCOUNT_RAND,
} from "./entry-fee-math";

export const GUEST_BOOKING_CATEGORY_CODES = [
  "GUEST",
  "STUDENT",
  "AFFILIATED",
  "VISITOR_SAGU",
  "VISITOR_NO_CARD",
] as const;

export type GuestBookingCategoryCode =
  (typeof GUEST_BOOKING_CATEGORY_CODES)[number];

export const GUEST_BOOKING_CATEGORY_LABELS: Record<
  GuestBookingCategoryCode,
  string
> = {
  GUEST: "Guest of a member",
  STUDENT: "Student",
  AFFILIATED: "South Cape affiliated",
  VISITOR_SAGU: "Visitor with SAGU card",
  VISITOR_NO_CARD: "Visitor without SAGU card",
};

export const DEFAULT_GUEST_BOOKING_CATEGORY: GuestBookingCategoryCode = "GUEST";

export type BookingFeeCatalog = {
  competitionFeeRand: number;
  prepaidDiscountRand: number;
  categories: Array<{ code: string; greenFeeRand: number }>;
};

export const DEFAULT_BOOKING_FEE_CATALOG: BookingFeeCatalog = {
  competitionFeeRand: DEFAULT_COMPETITION_FEE_RAND,
  prepaidDiscountRand: DEFAULT_PREPAID_DISCOUNT_RAND,
  categories: DEFAULT_FEE_CATEGORIES.map((category) => ({
    code: category.code,
    greenFeeRand: category.greenFeeRand,
  })),
};

export function isGuestBookingCategory(
  value: string | null | undefined,
): value is GuestBookingCategoryCode {
  return (GUEST_BOOKING_CATEGORY_CODES as readonly string[]).includes(
    (value ?? "").trim().toUpperCase(),
  );
}

export function needsGuestFeeDropdown(isClubMember: boolean): boolean {
  return !isClubMember;
}

/** Members are auto-categorised. Non-members use the chosen guest category. */
export function resolveBookingFeeCategory(params: {
  isClubMember: boolean;
  isJunior?: boolean | null;
  chosenCategory?: string | null;
}): string {
  if (params.isClubMember) {
    return params.isJunior ? "STUDENT" : "LID";
  }
  const chosen = (params.chosenCategory ?? "").trim().toUpperCase();
  return isGuestBookingCategory(chosen)
    ? chosen
    : DEFAULT_GUEST_BOOKING_CATEGORY;
}

export function greenFeeForCategory(
  catalog: BookingFeeCatalog,
  categoryCode: string,
): number {
  return (
    catalog.categories.find((category) => category.code === categoryCode)
      ?.greenFeeRand ?? 0
  );
}

export function bookingCategoryFeeRand(params: {
  categoryCode: string;
  prepaid?: boolean | null;
  catalog?: BookingFeeCatalog;
}): number {
  const catalog = params.catalog ?? DEFAULT_BOOKING_FEE_CATALOG;
  return computePlayerFeeRand({
    categoryCode: params.categoryCode,
    greenFeeRand: greenFeeForCategory(catalog, params.categoryCode),
    inCompetition: true,
    competitionFeeRand: catalog.competitionFeeRand,
    prepaid: Boolean(params.prepaid),
    prepaidDiscountRand: catalog.prepaidDiscountRand,
  });
}

export function guestBookingFeeOptions(
  catalog: BookingFeeCatalog = DEFAULT_BOOKING_FEE_CATALOG,
): Array<{ code: GuestBookingCategoryCode; label: string; feeRand: number }> {
  return GUEST_BOOKING_CATEGORY_CODES.map((code) => ({
    code,
    label: GUEST_BOOKING_CATEGORY_LABELS[code],
    feeRand: bookingCategoryFeeRand({ categoryCode: code, catalog }),
  }));
}
