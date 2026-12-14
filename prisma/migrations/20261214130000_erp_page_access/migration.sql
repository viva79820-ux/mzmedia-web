BEGIN;

CREATE TABLE "ErpPageAccess" (
    "pageKey" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "visible" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ErpPageAccess_pkey" PRIMARY KEY ("pageKey", "group")
);

COMMIT;
