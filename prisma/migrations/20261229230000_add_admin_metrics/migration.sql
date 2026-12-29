-- AlterTable
ALTER TABLE "users" ADD COLUMN     "lastSeenAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "expenses" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amountCop" INTEGER NOT NULL,
    "amountUsd" DECIMAL(10,2),
    "recurring" BOOLEAN NOT NULL DEFAULT true,
    "startMonth" TEXT NOT NULL,
    "endMonth" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monthly_metrics" (
    "month" TEXT NOT NULL,
    "signups" INTEGER NOT NULL,
    "activeAgents" INTEGER NOT NULL,
    "visits" INTEGER NOT NULL,
    "payingAgents" INTEGER NOT NULL,
    "mrrCop" INTEGER NOT NULL,
    "revenueCop" INTEGER NOT NULL,
    "landingVisits" INTEGER,
    "signupClicks" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "monthly_metrics_pkey" PRIMARY KEY ("month")
);

-- Backfill: the most recent session is the best trace of past activity.
UPDATE "users" u
SET "lastSeenAt" = s."lastSession"
FROM (SELECT "userId", MAX("updatedAt") AS "lastSession" FROM "sessions" GROUP BY "userId") s
WHERE s."userId" = u."id";
