-- AlterTable User: visitor who is not a member of any club
ALTER TABLE "User" ADD COLUMN "nonHandicapped" BOOLEAN NOT NULL DEFAULT false;
