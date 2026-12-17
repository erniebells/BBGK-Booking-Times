-- Expand PlayingDayType for Saturday / sponsor fee day kinds
ALTER TYPE "PlayingDayType" ADD VALUE 'NORMAL_SATURDAY';
ALTER TYPE "PlayingDayType" ADD VALUE 'SPONSOR_SATURDAY';

-- Prepaid members list (competition fee only on Saturdays)
ALTER TABLE "ClubSettings"
ADD COLUMN "prepaidMemberNames" TEXT NOT NULL DEFAULT 'Jarno, Irmadel, Oeloff, Heinie';
