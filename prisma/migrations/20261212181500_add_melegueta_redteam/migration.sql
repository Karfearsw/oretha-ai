-- CreateTable
CREATE TABLE "RedTeamScanRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tool" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "summary" TEXT NOT NULL DEFAULT '',
    "totalCount" INTEGER NOT NULL DEFAULT 0,
    "passedCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "RedTeamFinding" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'medium',
    "status" TEXT NOT NULL DEFAULT 'open',
    "owner" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "evidenceSummary" TEXT NOT NULL DEFAULT '',
    "scanRunId" TEXT,
    "retestOfId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RedTeamFinding_scanRunId_fkey" FOREIGN KEY ("scanRunId") REFERENCES "RedTeamScanRun" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RedTeamFinding_retestOfId_fkey" FOREIGN KEY ("retestOfId") REFERENCES "RedTeamFinding" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "RedTeamScanRun_tool_startedAt_idx" ON "RedTeamScanRun"("tool", "startedAt");

-- CreateIndex
CREATE INDEX "RedTeamFinding_status_severity_createdAt_idx" ON "RedTeamFinding"("status", "severity", "createdAt");

-- CreateIndex
CREATE INDEX "RedTeamFinding_source_createdAt_idx" ON "RedTeamFinding"("source", "createdAt");

-- CreateIndex
CREATE INDEX "RedTeamFinding_scanRunId_idx" ON "RedTeamFinding"("scanRunId");

