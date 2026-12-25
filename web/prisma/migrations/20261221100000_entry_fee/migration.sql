-- AlterTable PlayingDay: entry fee for all bookings
ALTER TABLE "PlayingDay" ADD COLUMN "entryFee" DECIMAL NOT NULL DEFAULT 0;