-- AlterTable BookingPlace: admin can flag a booked non-member as a visitor from another club
ALTER TABLE "BookingPlace" ADD COLUMN "visitorFromOtherClub" BOOLEAN NOT NULL DEFAULT false;
