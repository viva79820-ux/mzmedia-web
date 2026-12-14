BEGIN;

CREATE TYPE "WorkSchedule" AS ENUM ('FULL', 'AM', 'PM');

CREATE TYPE "AttendanceCorrectionKind" AS ENUM ('DIRECT', 'REQUEST');

CREATE TYPE "AttendanceCorrectionStatus" AS ENUM ('PENDING', 'APPLIED', 'REJECTED');

ALTER TABLE "Staff" ADD COLUMN "hireDate" TEXT NOT NULL DEFAULT '',
ADD COLUMN "hourlyWage" INTEGER,
ADD COLUMN "photoUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN "title" TEXT NOT NULL DEFAULT '',
ADD COLUMN "workSchedule" "WorkSchedule" NOT NULL DEFAULT 'FULL';

CREATE TABLE "AttendanceDay" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "workDate" TEXT NOT NULL,
    "clockInAt" TIMESTAMP(3) NOT NULL,
    "clockOutAt" TIMESTAMP(3),
    "breakStart" TEXT NOT NULL DEFAULT '',
    "breakEnd" TEXT NOT NULL DEFAULT '',
    "breakOverride" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceDay_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AttendanceCorrection" (
    "id" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "kind" "AttendanceCorrectionKind" NOT NULL,
    "status" "AttendanceCorrectionStatus" NOT NULL,
    "beforeIn" TIMESTAMP(3) NOT NULL,
    "beforeOut" TIMESTAMP(3),
    "beforeBreak" INTEGER,
    "afterIn" TIMESTAMP(3) NOT NULL,
    "afterOut" TIMESTAMP(3),
    "afterBreak" INTEGER,
    "setsBreak" BOOLEAN NOT NULL DEFAULT false,
    "requestedById" TEXT NOT NULL,
    "processedById" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceCorrection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AttendanceWaiver" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "workDate" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL,
    "withdrawnAt" TIMESTAMP(3),

    CONSTRAINT "AttendanceWaiver_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AttendanceDay_workDate_idx" ON "AttendanceDay"("workDate");

CREATE INDEX "AttendanceDay_staffId_clockOutAt_idx" ON "AttendanceDay"("staffId", "clockOutAt");

CREATE UNIQUE INDEX "AttendanceDay_staffId_workDate_key" ON "AttendanceDay"("staffId", "workDate");

CREATE INDEX "AttendanceCorrection_dayId_status_idx" ON "AttendanceCorrection"("dayId", "status");

CREATE UNIQUE INDEX "AttendanceCorrection_one_pending" ON "AttendanceCorrection"("dayId") WHERE "status" = 'PENDING';

CREATE UNIQUE INDEX "AttendanceWaiver_staffId_workDate_key" ON "AttendanceWaiver"("staffId", "workDate");

ALTER TABLE "AttendanceDay" ADD CONSTRAINT "AttendanceDay_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AttendanceCorrection" ADD CONSTRAINT "AttendanceCorrection_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "AttendanceDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AttendanceCorrection" ADD CONSTRAINT "AttendanceCorrection_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AttendanceCorrection" ADD CONSTRAINT "AttendanceCorrection_processedById_fkey" FOREIGN KEY ("processedById") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AttendanceWaiver" ADD CONSTRAINT "AttendanceWaiver_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
