-- Transactions remember the loan, goal or subscription they came from.
ALTER TABLE "Transaction" ADD COLUMN "sourceType" TEXT;
ALTER TABLE "Transaction" ADD COLUMN "sourceId" TEXT;
CREATE INDEX "Transaction_userId_sourceType_sourceId_idx" ON "Transaction"("userId", "sourceType", "sourceId");

ALTER TABLE "Loan" ADD COLUMN "accountId" TEXT;
ALTER TABLE "Loan" ADD COLUMN "assumedPaid" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Loan" ADD COLUMN "postedThrough" DATE;

ALTER TABLE "Subscription" ADD COLUMN "accountId" TEXT;
ALTER TABLE "GoalContribution" ADD COLUMN "transactionId" TEXT;
