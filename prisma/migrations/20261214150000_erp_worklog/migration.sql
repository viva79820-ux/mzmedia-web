BEGIN;

CREATE TABLE "WorkTag" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkTag_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WorkTag_name_key" ON "WorkTag"("name");

CREATE TABLE "WorkLog" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "workDate" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WorkLog_staffId_workDate_idx" ON "WorkLog"("staffId", "workDate");
CREATE INDEX "WorkLog_workDate_idx" ON "WorkLog"("workDate");

ALTER TABLE "WorkLog" ADD CONSTRAINT "WorkLog_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "WorkLogTag" (
    "logId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    CONSTRAINT "WorkLogTag_pkey" PRIMARY KEY ("logId", "tagId")
);

ALTER TABLE "WorkLogTag" ADD CONSTRAINT "WorkLogTag_logId_fkey" FOREIGN KEY ("logId") REFERENCES "WorkLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkLogTag" ADD CONSTRAINT "WorkLogTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "WorkTag"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "WorkTemplate" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkTemplate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WorkTemplate_staffId_idx" ON "WorkTemplate"("staffId");

ALTER TABLE "WorkTemplate" ADD CONSTRAINT "WorkTemplate_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "WorkTemplateTag" (
    "templateId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    CONSTRAINT "WorkTemplateTag_pkey" PRIMARY KEY ("templateId", "tagId")
);

ALTER TABLE "WorkTemplateTag" ADD CONSTRAINT "WorkTemplateTag_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "WorkTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkTemplateTag" ADD CONSTRAINT "WorkTemplateTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "WorkTag"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
