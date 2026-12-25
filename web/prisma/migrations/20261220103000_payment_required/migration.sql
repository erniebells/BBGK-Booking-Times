-- AlterTable PlayingDay: payment required toggle for all bookings
ALTER TABLE "PlayingDay" ADD COLUMN "paymentRequired" BOOLEAN NOT NULL DEFAULT true;