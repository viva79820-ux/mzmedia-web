BEGIN;

ALTER TABLE "Task"
    ADD COLUMN "estimateInquiryId" TEXT,
    ADD COLUMN "reviewerId" TEXT;

CREATE UNIQUE INDEX "Task_estimateInquiryId_key" ON "Task"("estimateInquiryId");

ALTER TABLE "Task"
    ADD CONSTRAINT "Task_estimateInquiryId_fkey" FOREIGN KEY ("estimateInquiryId") REFERENCES "EstimateInquiry"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "Task_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
