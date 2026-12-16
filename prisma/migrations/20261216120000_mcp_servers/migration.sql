-- MCP servers saved from the Connections hub
-- Env values are encrypted at rest and only key names are shown back
-- Status stays saved until the MCP runtime rolls out

-- CreateTable
CREATE TABLE "McpServer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "catalogId" TEXT,
    "transport" TEXT NOT NULL DEFAULT 'stdio',
    "target" TEXT NOT NULL,
    "args" TEXT NOT NULL DEFAULT '',
    "envCipher" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "authTag" TEXT NOT NULL,
    "envKeys" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'saved',
    "lastHealthAt" DATETIME,
    "lastHealthInfo" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "McpServer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "McpServer_userId_createdAt_idx" ON "McpServer"("userId", "createdAt");
