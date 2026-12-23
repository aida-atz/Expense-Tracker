-- CreateTable
CREATE TABLE "ReportEmailOutbox" (
    "reportId" UUID NOT NULL,
    "mode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextTryAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "ReportEmailOutbox_pkey" PRIMARY KEY ("reportId")
);

-- CreateIndex
CREATE INDEX "ReportEmailOutbox_publishedAt_nextTryAt_idx" ON "ReportEmailOutbox"("publishedAt", "nextTryAt");

-- AddForeignKey
ALTER TABLE "ReportEmailOutbox" ADD CONSTRAINT "ReportEmailOutbox_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;
