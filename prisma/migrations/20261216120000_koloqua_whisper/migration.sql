-- Koloqua Whisper: per-user dictionary sync and daily transcription metering.
ALTER TABLE "User" ADD COLUMN "koloquaVocabulary" TEXT;

CREATE TABLE "KoloquaUsageDay" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "secondsUsed" INTEGER NOT NULL DEFAULT 0,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KoloquaUsageDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "KoloquaUsageDay_userId_day_key" ON "KoloquaUsageDay"("userId", "day");
