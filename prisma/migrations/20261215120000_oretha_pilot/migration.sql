-- Oretha Pilot Phase 1: sessions, action transcript, device tokens, metering.
-- Screen frames are never stored; only the action transcript persists.

-- CreateTable
CREATE TABLE "PilotDevice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Windows PC',
    "tokenHash" TEXT NOT NULL,
    "lastSeenAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" DATETIME,
    CONSTRAINT "PilotDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PilotSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "deviceId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "instruction" TEXT NOT NULL,
    "route" TEXT NOT NULL DEFAULT 'free-pool',
    "model" TEXT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastHeartbeatAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    "stopReason" TEXT,
    CONSTRAINT "PilotSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PilotSession_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "PilotDevice" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PilotAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "detailJson" TEXT,
    "gated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PilotAction_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PilotSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PilotUsageDay" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "secondsUsed" INTEGER NOT NULL DEFAULT 0,
    "actionsUsed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PilotUsageDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "PilotDevice_tokenHash_key" ON "PilotDevice"("tokenHash");

-- CreateIndex
CREATE INDEX "PilotDevice_userId_revokedAt_idx" ON "PilotDevice"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "PilotSession_userId_startedAt_idx" ON "PilotSession"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "PilotSession_deviceId_status_idx" ON "PilotSession"("deviceId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PilotAction_sessionId_seq_key" ON "PilotAction"("sessionId", "seq");

-- CreateIndex
CREATE INDEX "PilotAction_sessionId_createdAt_idx" ON "PilotAction"("sessionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PilotUsageDay_userId_day_key" ON "PilotUsageDay"("userId", "day");
