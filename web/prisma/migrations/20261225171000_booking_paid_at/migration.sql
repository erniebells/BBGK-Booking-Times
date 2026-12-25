-- AlterTable Booking: paid timestamp for SnapScan webhook confirmation.
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3);
