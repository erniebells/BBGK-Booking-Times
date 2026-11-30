-- Rename legacy demo branding for existing databases; update column default.
UPDATE "ClubSettings" SET "clubName" = 'Boggomsbaai Golf Club' WHERE "clubName" IN ('Demo Golf Club', 'Demo Golf');
ALTER TABLE "ClubSettings" ALTER COLUMN "clubName" SET DEFAULT 'Boggomsbaai Golf Club';
