-- AlterTable PlayingDay: per-sheet red/yellow playing handicap display (default on)
ALTER TABLE "PlayingDay" ADD COLUMN "showPlayingHandicaps" BOOLEAN NOT NULL DEFAULT true;
