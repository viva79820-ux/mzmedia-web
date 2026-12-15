BEGIN;

CREATE TABLE "ApprovalForm" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "fields" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "builtin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApprovalForm_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApprovalFormStep" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "staffId" TEXT,
    "role" TEXT,

    CONSTRAINT "ApprovalFormStep_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApprovalDocument" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "formKey" TEXT NOT NULL,
    "formName" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "submitterId" TEXT NOT NULL,
    "fields" JSONB NOT NULL,
    "values" JSONB NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "currentStep" INTEGER NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "clientToken" TEXT NOT NULL,

    CONSTRAINT "ApprovalDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApprovalDocumentStep" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "staffId" TEXT,
    "role" TEXT,
    "label" TEXT NOT NULL,

    CONSTRAINT "ApprovalDocumentStep_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApprovalAction" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalAction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApprovalNumber" (
    "year" INTEGER NOT NULL,
    "next" INTEGER NOT NULL,

    CONSTRAINT "ApprovalNumber_pkey" PRIMARY KEY ("year")
);

CREATE UNIQUE INDEX "ApprovalForm_key_key" ON "ApprovalForm"("key");
CREATE UNIQUE INDEX "ApprovalForm_name_key" ON "ApprovalForm"("name");
CREATE UNIQUE INDEX "ApprovalFormStep_formId_order_key" ON "ApprovalFormStep"("formId", "order");
CREATE UNIQUE INDEX "ApprovalDocument_number_key" ON "ApprovalDocument"("number");
CREATE INDEX "ApprovalDocument_submitterId_submittedAt_idx" ON "ApprovalDocument"("submitterId", "submittedAt");
CREATE INDEX "ApprovalDocument_formKey_submittedAt_idx" ON "ApprovalDocument"("formKey", "submittedAt");
CREATE INDEX "ApprovalDocument_submittedAt_idx" ON "ApprovalDocument"("submittedAt");
CREATE UNIQUE INDEX "ApprovalDocument_submitterId_clientToken_key" ON "ApprovalDocument"("submitterId", "clientToken");
CREATE INDEX "ApprovalDocumentStep_staffId_idx" ON "ApprovalDocumentStep"("staffId");
CREATE INDEX "ApprovalDocumentStep_role_idx" ON "ApprovalDocumentStep"("role");
CREATE UNIQUE INDEX "ApprovalDocumentStep_documentId_order_key" ON "ApprovalDocumentStep"("documentId", "order");
CREATE INDEX "ApprovalAction_documentId_createdAt_idx" ON "ApprovalAction"("documentId", "createdAt");

ALTER TABLE "ApprovalFormStep" ADD CONSTRAINT "ApprovalFormStep_formId_fkey" FOREIGN KEY ("formId") REFERENCES "ApprovalForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApprovalFormStep" ADD CONSTRAINT "ApprovalFormStep_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalDocument" ADD CONSTRAINT "ApprovalDocument_submitterId_fkey" FOREIGN KEY ("submitterId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalDocumentStep" ADD CONSTRAINT "ApprovalDocumentStep_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ApprovalDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApprovalAction" ADD CONSTRAINT "ApprovalAction_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ApprovalDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApprovalAction" ADD CONSTRAINT "ApprovalAction_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "ApprovalForm" ("id", "key", "name", "body", "fields", "active", "builtin", "updatedAt")
VALUES
(
    'aprform_leave',
    'leave',
    '휴가신청서',
    '신청 기간의 평일만 연차에서 뺍니다. 반차는 없습니다.',
    '[{"key":"applicant","label":"신청자","kind":"name"},{"key":"rank","label":"직급","kind":"text"},{"key":"start","label":"시작일","kind":"date"},{"key":"end","label":"종료일","kind":"date"},{"key":"reason","label":"사유","kind":"long"}]'::jsonb,
    true,
    true,
    CURRENT_TIMESTAMP
),
(
    'aprform_resign',
    'resign',
    '사직서',
    '최종 승인은 문서 상태만 승인으로 둡니다. 계정은 끄지 않습니다.',
    '[{"key":"applicant","label":"신청자","kind":"name"},{"key":"rank","label":"직급","kind":"text"},{"key":"hired","label":"입사일","kind":"date"},{"key":"wish","label":"사직 희망일","kind":"date"},{"key":"reason","label":"사유","kind":"long"}]'::jsonb,
    true,
    true,
    CURRENT_TIMESTAMP
),
(
    'aprform_handoff',
    'handoff',
    '업무 인수인계서',
    '최종 승인은 문서 상태만 승인으로 둡니다. 업무는 자동으로 옮기지 않습니다.',
    '[{"key":"from","label":"인계자","kind":"name"},{"key":"to","label":"인수자","kind":"text"},{"key":"date","label":"인계일","kind":"date"},{"key":"duty","label":"담당 업무","kind":"long"},{"key":"ongoing","label":"진행 중 업무","kind":"long"},{"key":"location","label":"자료 위치","kind":"long"}]'::jsonb,
    true,
    true,
    CURRENT_TIMESTAMP
);

COMMIT;
