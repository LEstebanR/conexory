-- CreateTable
CREATE TABLE "mcp_rate_limits" (
    "userId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "mcp_rate_limits_pkey" PRIMARY KEY ("userId","clientId")
);

-- AddForeignKey
ALTER TABLE "mcp_rate_limits" ADD CONSTRAINT "mcp_rate_limits_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

