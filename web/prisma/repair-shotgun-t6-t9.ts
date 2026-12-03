/**
 * Idempotent repair: shotgun Tee 6 and Tee 9 should have one tee-off only.
 *
 * For each shotgun PlayingDay:
 * - Keep the earliest TeeSlot on tee 6 / 9
 * - Move BookingPlace rows from later surplus slots onto free positions on the keeper
 * - Delete surplus slots once empty
 * - If keeper capacity is full and a surplus still has places, leave that surplus
 *   and log a warning (manual admin review)
 *
 * Empty surplus slots are also removed by migration
 * 20261201200000_shotgun_t6_t9_single_slot; this script covers booked edge cases
 * and any leftovers. Safe to re-run.
 */
import { PrismaClient, PlayingDayFormat } from "@prisma/client";

const prisma = new PrismaClient();
const SINGLE_SLOT_TEES = [6, 9] as const;

type PlaceRow = { id: string; position: number; playerName: string };

async function freePositions(
  slotId: string,
  capacity: number,
): Promise<number[]> {
  const taken = await prisma.bookingPlace.findMany({
    where: { slotId },
    select: { position: true },
  });
  const used = new Set(taken.map((p) => p.position));
  const free: number[] = [];
  for (let pos = 1; pos <= capacity; pos++) {
    if (!used.has(pos)) free.push(pos);
  }
  return free;
}

async function consolidateTee(
  dayId: string,
  teeNumber: number,
): Promise<{ deleted: number; moved: number; skippedBooked: number }> {
  const slots = await prisma.teeSlot.findMany({
    where: { dayId, teeNumber },
    orderBy: { startsAt: "asc" },
    include: { places: { select: { id: true, position: true, playerName: true } } },
  });

  if (slots.length <= 1) {
    return { deleted: 0, moved: 0, skippedBooked: 0 };
  }

  const [keeper, ...extras] = slots;
  if (!keeper) {
    return { deleted: 0, moved: 0, skippedBooked: 0 };
  }

  let deleted = 0;
  let moved = 0;
  let skippedBooked = 0;

  for (const extra of extras) {
    const places: PlaceRow[] = [...extra.places];
    if (places.length === 0) {
      await prisma.teeSlot.delete({ where: { id: extra.id } });
      deleted += 1;
      continue;
    }

    for (const place of places) {
      const free = await freePositions(keeper.id, keeper.capacity);
      if (free.length === 0) break;

      // Prefer same seat number when free; otherwise first free seat.
      const position = free.includes(place.position)
        ? place.position
        : free[0]!;

      await prisma.bookingPlace.update({
        where: { id: place.id },
        data: { slotId: keeper.id, position },
      });
      moved += 1;
    }

    const remaining = await prisma.bookingPlace.count({
      where: { slotId: extra.id },
    });
    if (remaining === 0) {
      await prisma.teeSlot.delete({ where: { id: extra.id } });
      deleted += 1;
    } else {
      skippedBooked += remaining;
      console.warn(
        `[repair-shotgun-t6-t9] day=${dayId} tee=${teeNumber}: kept surplus slot ${extra.id} with ${remaining} place(s) — keeper ${keeper.id} is full. Review in admin.`,
      );
    }
  }

  return { deleted, moved, skippedBooked };
}

async function main() {
  const days = await prisma.playingDay.findMany({
    where: { format: PlayingDayFormat.SHOTGUN },
    select: { id: true, title: true, date: true, status: true },
    orderBy: { date: "asc" },
  });

  let daysTouched = 0;
  let totalDeleted = 0;
  let totalMoved = 0;
  let totalSkipped = 0;

  for (const day of days) {
    let dayChanged = false;
    for (const tee of SINGLE_SLOT_TEES) {
      const result = await consolidateTee(day.id, tee);
      if (result.deleted > 0 || result.moved > 0 || result.skippedBooked > 0) {
        dayChanged = true;
        totalDeleted += result.deleted;
        totalMoved += result.moved;
        totalSkipped += result.skippedBooked;
        console.log(
          `[repair-shotgun-t6-t9] ${day.title} (${day.status}) tee ${tee}: deleted=${result.deleted} moved=${result.moved} skippedBooked=${result.skippedBooked}`,
        );
      }
    }
    if (dayChanged) daysTouched += 1;
  }

  console.log(
    `[repair-shotgun-t6-t9] done: shotgunDays=${days.length} touched=${daysTouched} slotsDeleted=${totalDeleted} placesMoved=${totalMoved} placesLeftOnSurplus=${totalSkipped}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
