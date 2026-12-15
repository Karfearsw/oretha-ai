-- CreateTable
CREATE TABLE "ConnectorOAuthState" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "services" TEXT NOT NULL DEFAULT '[]',
    "requestedScopes" TEXT NOT NULL DEFAULT '[]',
    "codeVerifierCipher" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "authTag" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConnectorOAuthState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Connector" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "authType" TEXT NOT NULL DEFAULT 'api_key',
    "status" TEXT NOT NULL DEFAULT 'connected',
    "tokenCipher" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "authTag" TEXT NOT NULL,
    "meta" TEXT NOT NULL DEFAULT '{}',
    "scopes" TEXT NOT NULL DEFAULT '[]',
    "accountId" TEXT,
    "accountLabel" TEXT,
    "expiresAt" DATETIME,
    "lastHealthAt" DATETIME,
    "lastHealthInfo" TEXT,
    "lastSyncAt" DATETIME,
    "lastSyncInfo" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Connector_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Connector" ("authTag", "createdAt", "id", "iv", "kind", "lastSyncAt", "lastSyncInfo", "meta", "tokenCipher", "updatedAt", "userId") SELECT "authTag", "createdAt", "id", "iv", "kind", "lastSyncAt", "lastSyncInfo", "meta", "tokenCipher", "updatedAt", "userId" FROM "Connector";
DROP TABLE "Connector";
ALTER TABLE "new_Connector" RENAME TO "Connector";
CREATE INDEX "Connector_userId_status_idx" ON "Connector"("userId", "status");
CREATE UNIQUE INDEX "Connector_userId_kind_key" ON "Connector"("userId", "kind");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ConnectorOAuthState_userId_provider_expiresAt_idx" ON "ConnectorOAuthState"("userId", "provider", "expiresAt");

-- CreateIndex
CREATE INDEX "ConnectorOAuthState_expiresAt_idx" ON "ConnectorOAuthState"("expiresAt");

