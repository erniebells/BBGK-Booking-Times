-- Restore handicap columns already present on some local databases.
DO $$ BEGIN
  CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "handicapIndex" DECIMAL(4,1);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "handicapSyncedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "golfMembershipNumber" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dateOfBirth" DATE;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "gender" "Gender";
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "greenFeesPrepaid" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isJunior" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "bookingName" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "homeClub" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "playerGroup" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "User_golfMembershipNumber_key"
  ON "User"("golfMembershipNumber");

ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "holes" INTEGER NOT NULL DEFAULT 18;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "yellowCourseRating" DECIMAL(4,1) NOT NULL DEFAULT 71.2;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "yellowSlopeRating" INTEGER NOT NULL DEFAULT 134;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "yellowPar" INTEGER NOT NULL DEFAULT 72;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "redCourseRating" DECIMAL(4,1) NOT NULL DEFAULT 67.4;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "redSlopeRating" INTEGER NOT NULL DEFAULT 115;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "redPar" INTEGER NOT NULL DEFAULT 72;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "handicapLastSyncAt" TIMESTAMP(3);
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "handicapLastSyncMeta" TEXT;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "womenYellowCourseRating" DECIMAL(4,1) NOT NULL DEFAULT 78.0;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "womenYellowSlopeRating" INTEGER NOT NULL DEFAULT 146;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "womenYellowPar" INTEGER NOT NULL DEFAULT 72;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "womenRedCourseRating" DECIMAL(4,1) NOT NULL DEFAULT 72.7;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "womenRedSlopeRating" INTEGER NOT NULL DEFAULT 127;
ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "womenRedPar" INTEGER NOT NULL DEFAULT 72;

ALTER TABLE "BookingPlace" ADD COLUMN IF NOT EXISTS "playerUserId" TEXT;
ALTER TABLE "BookingPlace" ADD COLUMN IF NOT EXISTS "handicapIndex" DECIMAL(4,1);
ALTER TABLE "BookingPlace" ADD COLUMN IF NOT EXISTS "playingHandicapYellow" INTEGER;
ALTER TABLE "BookingPlace" ADD COLUMN IF NOT EXISTS "playingHandicapRed" INTEGER;

CREATE INDEX IF NOT EXISTS "BookingPlace_playerUserId_idx"
  ON "BookingPlace"("playerUserId");

DO $$ BEGIN
  ALTER TABLE "BookingPlace"
    ADD CONSTRAINT "BookingPlace_playerUserId_fkey"
    FOREIGN KEY ("playerUserId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "RegularPlayer" (
  "id" TEXT NOT NULL,
  "dotgolfName" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "rounds90" INTEGER NOT NULL,
  "lastPlayed" DATE NOT NULL,
  "userId" TEXT,
  "handicapIndex" DECIMAL(4,1),
  "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "bookingName" TEXT,
  "homeClub" TEXT,
  "playerGroup" TEXT,
  CONSTRAINT "RegularPlayer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RegularPlayer_dotgolfName_key"
  ON "RegularPlayer"("dotgolfName");
CREATE INDEX IF NOT EXISTS "RegularPlayer_userId_idx"
  ON "RegularPlayer"("userId");

DO $$ BEGIN
  ALTER TABLE "RegularPlayer"
    ADD CONSTRAINT "RegularPlayer_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
