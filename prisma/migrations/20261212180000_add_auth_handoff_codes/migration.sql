-- CreateTable
CREATE TABLE "AuthHandoffCode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "codeHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuthHandoffCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuthHandoffAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bucketHash" TEXT NOT NULL,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "windowStart" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" DATETIME,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "AuthHandoffCode_codeHash_key" ON "AuthHandoffCode"("codeHash");

-- CreateIndex
CREATE INDEX "AuthHandoffCode_userId_client_idx" ON "AuthHandoffCode"("userId", "client");

-- CreateIndex
CREATE INDEX "AuthHandoffCode_expiresAt_idx" ON "AuthHandoffCode"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AuthHandoffAttempt_bucketHash_key" ON "AuthHandoffAttempt"("bucketHash");

-- CreateIndex
CREATE INDEX "AuthHandoffAttempt_updatedAt_idx" ON "AuthHandoffAttempt"("updatedAt");

