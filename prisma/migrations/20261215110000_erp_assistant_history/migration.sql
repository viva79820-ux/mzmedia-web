BEGIN;

CREATE TABLE "AssistantHistory" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "askedOn" TEXT NOT NULL,
    "askedClock" TEXT NOT NULL,

    CONSTRAINT "AssistantHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AssistantHistory_staffId_askedOn_askedClock_idx" ON "AssistantHistory"("staffId", "askedOn", "askedClock");

ALTER TABLE "AssistantHistory" ADD CONSTRAINT "AssistantHistory_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
