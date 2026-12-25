-- AlterTable Booking: booker payment cover and method. Does not mark the booking paid.
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "payCover" TEXT;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "payMethod" TEXT;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "payFeeNote" TEXT;
