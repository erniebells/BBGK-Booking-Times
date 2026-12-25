-- AlterTable PlayingDay: player count and handicap allowance
ALTER TABLE "PlayingDay" ADD COLUMN "playerCount" INTEGER NOT NULL DEFAULT 4;
ALTER TABLE "PlayingDay" ADD COLUMN "handicapAllowance" DECIMAL NOT NULL DEFAULT 100;