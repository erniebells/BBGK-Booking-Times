-- Per-player handicap allowances (used when a sheet has 4 team players).
ALTER TABLE "PlayingDay"
  ADD COLUMN IF NOT EXISTS "handicapAllowances" DECIMAL(65,30)[]
  DEFAULT ARRAY[100, 100, 100, 100]::DECIMAL(65,30)[];

UPDATE "PlayingDay"
SET "handicapAllowances" = ARRAY[
  "handicapAllowance",
  "handicapAllowance",
  "handicapAllowance",
  "handicapAllowance"
]::DECIMAL(65,30)[]
WHERE "handicapAllowances" IS NULL
   OR cardinality("handicapAllowances") <> 4;

ALTER TABLE "PlayingDay"
  ALTER COLUMN "handicapAllowances" SET DEFAULT ARRAY[100, 100, 100, 100]::DECIMAL(65,30)[],
  ALTER COLUMN "handicapAllowances" SET NOT NULL;
