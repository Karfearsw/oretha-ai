-- CreateTable
CREATE TABLE "MuseDashboardProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "setupAnswers" TEXT NOT NULL DEFAULT '{}',
    "setupCompletedAt" DATETIME,
    "setupSkippedAt" DATETIME,
    "gardenPhase" TEXT NOT NULL DEFAULT 'WATER',
    "seasonStartedOn" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MuseDashboardProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MuseAreaScore" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MuseAreaScore_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MuseBlockCompletion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "blockKey" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "coinsAwarded" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MuseBlockCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MuseDayEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "amountCents" INTEGER,
    "bankVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MuseDayEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MuseLead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'general',
    "status" TEXT NOT NULL DEFAULT 'new',
    "valueCents" INTEGER,
    "notes" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MuseLead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MuseStandingRule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MuseStandingRule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MuseDeskState" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "deskKey" TEXT NOT NULL,
    "focus" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MuseDeskState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "MuseDashboardProfile_userId_key" ON "MuseDashboardProfile"("userId");

-- CreateIndex
CREATE INDEX "MuseAreaScore_userId_date_idx" ON "MuseAreaScore"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "MuseAreaScore_userId_area_date_key" ON "MuseAreaScore"("userId", "area", "date");

-- CreateIndex
CREATE INDEX "MuseBlockCompletion_userId_date_idx" ON "MuseBlockCompletion"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "MuseBlockCompletion_userId_date_blockKey_key" ON "MuseBlockCompletion"("userId", "date", "blockKey");

-- CreateIndex
CREATE INDEX "MuseDayEntry_userId_date_kind_idx" ON "MuseDayEntry"("userId", "date", "kind");

-- CreateIndex
CREATE INDEX "MuseLead_userId_status_sortOrder_idx" ON "MuseLead"("userId", "status", "sortOrder");

-- CreateIndex
CREATE INDEX "MuseStandingRule_userId_sortOrder_idx" ON "MuseStandingRule"("userId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "MuseDeskState_userId_deskKey_key" ON "MuseDeskState"("userId", "deskKey");

