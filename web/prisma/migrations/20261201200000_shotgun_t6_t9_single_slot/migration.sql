-- Shotgun club layout: Tee 6 and Tee 9 are single-slot only.
-- Remove surplus empty Tee 6 / Tee 9 rows on existing shotgun days
-- (keep the earliest startsAt per day+tee). Slots that still have
-- BookingPlace rows are left for the idempotent repair script
-- (npm run db:repair-shotgun-tees), which moves bookings when possible.

DELETE FROM "TeeSlot" AS surplus
USING "PlayingDay" AS day
WHERE surplus."dayId" = day."id"
  AND day."format" = 'SHOTGUN'
  AND surplus."teeNumber" IN (6, 9)
  AND NOT EXISTS (
    SELECT 1 FROM "BookingPlace" bp WHERE bp."slotId" = surplus."id"
  )
  AND EXISTS (
    SELECT 1
    FROM "TeeSlot" keeper
    WHERE keeper."dayId" = surplus."dayId"
      AND keeper."teeNumber" = surplus."teeNumber"
      AND keeper."startsAt" < surplus."startsAt"
  );
