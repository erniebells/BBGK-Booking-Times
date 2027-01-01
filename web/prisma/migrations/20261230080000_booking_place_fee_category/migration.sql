-- Additive: store the Saturday fee category chosen or auto-assigned at booking time.
ALTER TABLE "BookingPlace" ADD COLUMN "feeCategoryCode" TEXT;
