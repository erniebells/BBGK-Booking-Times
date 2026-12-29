-- Additive competition-day fee, payment, payout, and cash-up tables.
-- Existing booking / tee-sheet tables are unchanged except new nullable FKs from the new tables.

CREATE TYPE "CompetitionDayKind" AS ENUM ('SATURDAY', 'SPONSORED', 'WEDNESDAY');
CREATE TYPE "CompetitionDayLock" AS ENUM ('OPEN', 'CLOSED');
CREATE TYPE "CompetitionEntryStatus" AS ENUM ('PLAYING', 'SPONSORED', 'FREE', 'NO_SHOW');
CREATE TYPE "CompetitionPayMethod" AS ENUM ('CASH', 'CARD', 'SNAPSCAN', 'EFT');
CREATE TYPE "CompetitionPayoutKind" AS ENUM ('PRIZE', 'MEAT_PRIZE', 'SPOG2', 'PETROL', 'REFUND', 'OTHER');

CREATE TABLE "FeeSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "competitionFeeRand" INTEGER NOT NULL DEFAULT 50,
    "prepaidDiscountRand" INTEGER NOT NULL DEFAULT 110,
    "meatContributionRand" INTEGER NOT NULL DEFAULT 80,
    "prizePerPlayerRand" INTEGER NOT NULL DEFAULT 22,
    "meatPrizePerPlayerRand" INTEGER NOT NULL DEFAULT 18,
    "spog2PerPlayerRand" INTEGER NOT NULL DEFAULT 5,
    "maxPrizeCount" INTEGER NOT NULL DEFAULT 6,
    "prizePercent" INTEGER NOT NULL DEFAULT 20,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeeSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FeeCategory" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "greenFeeRand" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "inSaturdayDropdown" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "FeeCategory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FeeCategory_code_key" ON "FeeCategory"("code");

CREATE TABLE "CompetitionDay" (
    "id" TEXT NOT NULL,
    "playingDayId" TEXT,
    "kind" "CompetitionDayKind" NOT NULL DEFAULT 'SATURDAY',
    "date" TIMESTAMP(3) NOT NULL,
    "title" TEXT NOT NULL,
    "competitionFeeRand" INTEGER NOT NULL DEFAULT 50,
    "meatDayEnabled" BOOLEAN NOT NULL DEFAULT false,
    "meatContributionRand" INTEGER NOT NULL DEFAULT 80,
    "lockStatus" "CompetitionDayLock" NOT NULL DEFAULT 'OPEN',
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "snapshotJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompetitionDay_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CompetitionDay_playingDayId_key" ON "CompetitionDay"("playingDayId");
CREATE INDEX "CompetitionDay_date_idx" ON "CompetitionDay"("date");
CREATE INDEX "CompetitionDay_kind_date_idx" ON "CompetitionDay"("kind", "date");

CREATE TABLE "CompetitionEntry" (
    "id" TEXT NOT NULL,
    "competitionDayId" TEXT NOT NULL,
    "bookingPlaceId" TEXT,
    "playerName" TEXT NOT NULL,
    "playerUserId" TEXT,
    "teeStartsAt" TIMESTAMP(3),
    "teeNumber" INTEGER,
    "position" INTEGER,
    "categoryCode" TEXT NOT NULL DEFAULT 'LID',
    "inCompetition" BOOLEAN NOT NULL DEFAULT true,
    "status" "CompetitionEntryStatus" NOT NULL DEFAULT 'PLAYING',
    "prepaidApplied" BOOLEAN NOT NULL DEFAULT false,
    "overrideFeeRand" INTEGER,
    "overrideReason" TEXT,
    "partnerName" TEXT,
    "handicap" INTEGER,
    "netPoints" INTEGER,
    "grossStrokes" INTEGER,
    "pairScore" INTEGER,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompetitionEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CompetitionEntry_bookingPlaceId_key" ON "CompetitionEntry"("bookingPlaceId");
CREATE INDEX "CompetitionEntry_competitionDayId_idx" ON "CompetitionEntry"("competitionDayId");
CREATE INDEX "CompetitionEntry_playerUserId_idx" ON "CompetitionEntry"("playerUserId");

CREATE TABLE "CompetitionPayment" (
    "id" TEXT NOT NULL,
    "competitionDayId" TEXT NOT NULL,
    "method" "CompetitionPayMethod" NOT NULL,
    "amountRand" INTEGER NOT NULL,
    "payerName" TEXT,
    "note" TEXT,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "bookingId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompetitionPayment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CompetitionPayment_competitionDayId_idx" ON "CompetitionPayment"("competitionDayId");
CREATE INDEX "CompetitionPayment_bookingId_idx" ON "CompetitionPayment"("bookingId");

CREATE TABLE "CompetitionPaymentAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "amountRand" INTEGER NOT NULL,

    CONSTRAINT "CompetitionPaymentAllocation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CompetitionPaymentAllocation_paymentId_idx" ON "CompetitionPaymentAllocation"("paymentId");
CREATE INDEX "CompetitionPaymentAllocation_entryId_idx" ON "CompetitionPaymentAllocation"("entryId");

CREATE TABLE "CompetitionPayout" (
    "id" TEXT NOT NULL,
    "competitionDayId" TEXT NOT NULL,
    "kind" "CompetitionPayoutKind" NOT NULL,
    "description" TEXT NOT NULL,
    "amountRand" INTEGER NOT NULL,
    "entryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompetitionPayout_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CompetitionPayout_competitionDayId_idx" ON "CompetitionPayout"("competitionDayId");

CREATE TABLE "CompetitionCashCount" (
    "competitionDayId" TEXT NOT NULL,
    "r200" INTEGER NOT NULL DEFAULT 0,
    "r100" INTEGER NOT NULL DEFAULT 0,
    "r50" INTEGER NOT NULL DEFAULT 0,
    "r20" INTEGER NOT NULL DEFAULT 0,
    "r10" INTEGER NOT NULL DEFAULT 0,
    "coinsRand" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CompetitionCashCount_pkey" PRIMARY KEY ("competitionDayId")
);

ALTER TABLE "CompetitionDay" ADD CONSTRAINT "CompetitionDay_playingDayId_fkey" FOREIGN KEY ("playingDayId") REFERENCES "PlayingDay"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CompetitionDay" ADD CONSTRAINT "CompetitionDay_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CompetitionEntry" ADD CONSTRAINT "CompetitionEntry_competitionDayId_fkey" FOREIGN KEY ("competitionDayId") REFERENCES "CompetitionDay"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompetitionEntry" ADD CONSTRAINT "CompetitionEntry_bookingPlaceId_fkey" FOREIGN KEY ("bookingPlaceId") REFERENCES "BookingPlace"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CompetitionPayment" ADD CONSTRAINT "CompetitionPayment_competitionDayId_fkey" FOREIGN KEY ("competitionDayId") REFERENCES "CompetitionDay"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompetitionPaymentAllocation" ADD CONSTRAINT "CompetitionPaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "CompetitionPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompetitionPaymentAllocation" ADD CONSTRAINT "CompetitionPaymentAllocation_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "CompetitionEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompetitionPayout" ADD CONSTRAINT "CompetitionPayout_competitionDayId_fkey" FOREIGN KEY ("competitionDayId") REFERENCES "CompetitionDay"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompetitionPayout" ADD CONSTRAINT "CompetitionPayout_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "CompetitionEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CompetitionCashCount" ADD CONSTRAINT "CompetitionCashCount_competitionDayId_fkey" FOREIGN KEY ("competitionDayId") REFERENCES "CompetitionDay"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "FeeSettings" (
    "id", "competitionFeeRand", "prepaidDiscountRand", "meatContributionRand",
    "prizePerPlayerRand", "meatPrizePerPlayerRand", "spog2PerPlayerRand",
    "maxPrizeCount", "prizePercent", "updatedAt"
) VALUES (1, 50, 110, 80, 22, 18, 5, 6, 20, CURRENT_TIMESTAMP);

INSERT INTO "FeeCategory" ("id", "code", "label", "greenFeeRand", "sortOrder", "inSaturdayDropdown", "active") VALUES
    ('feecat_lid', 'LID', 'LId', 110, 10, true, true),
    ('feecat_guest', 'GUEST', 'Gas van Lid', 120, 20, true, true),
    ('feecat_affiliated', 'AFFILIATED', 'geaffilieer', 130, 30, true, true),
    ('feecat_visitor', 'VISITOR_SAGU', 'Besoeker', 180, 40, true, true),
    ('feecat_nocard', 'VISITOR_NO_CARD', 'geen Kaart', 250, 50, true, true),
    ('feecat_student', 'STUDENT', 'Student+ere lid', 0, 60, true, true),
    ('feecat_none', 'NONE', 'Geen', 0, 70, true, true),
    ('feecat_kompetisie', 'KOMPETISIE', 'Kompetisie', 200, 80, false, true),
    ('feecat_borg', 'BORG', 'Borg', 0, 90, false, true),
    ('feecat_sages', 'SAGES', 'Sages', 220, 100, false, true);
