BEGIN;

CREATE TYPE "TaskReviewAction" AS ENUM ('SUBMIT', 'REQUEST_CHANGES', 'APPROVE');

CREATE TABLE "TaskReviewEvent" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "staffId" TEXT,
    "action" "TaskReviewAction" NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskReviewEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TaskReviewEvent_taskId_seq_key" ON "TaskReviewEvent"("taskId", "seq");

ALTER TABLE "TaskReviewEvent"
    ADD CONSTRAINT "TaskReviewEvent_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "TaskReviewEvent_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
