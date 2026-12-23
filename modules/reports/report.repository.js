import prisma from "../../config/prisma.js";

export async function getCategoryTotals({ userId, start, end }) {
  return prisma.$queryRaw`
    SELECT
      c."id" AS "categoryId",
      c."name",
      c."type"::text AS "type",
      SUM(t."amount")::text AS "amount",
      COUNT(*)::int AS "count"

    FROM "Transaction" AS t

    JOIN "Category" AS c
      ON c."id" = t."categoryId"

    WHERE t."userId" = ${userId}::uuid

      AND t."createdAt" >= (
        ${start}::timestamptz AT TIME ZONE 'UTC'
      )

      AND t."createdAt" < (
        ${end}::timestamptz AT TIME ZONE 'UTC'
      )

    GROUP BY
      c."id",
      c."name",
      c."type"

    ORDER BY
      SUM(t."amount") DESC,
      c."id"
  `;
}
export async function findMonthlyReport({ userId, year, month }) {
  const [row] = await prisma.$queryRaw`
    SELECT
      id,
      status::text AS status,
      "fileKey"
    FROM "Report"
    WHERE "userId" = ${userId}::uuid
      AND year = ${year}
      AND month = ${month}
  `;

  return row ?? null;
}
export async function createReport({ userId, year, month }) {
  await prisma.$queryRaw`
    INSERT INTO "Report" (
      id,
      "userId",
      year,
      month,
      "updatedAt"
    )
    VALUES (
      gen_random_uuid(),
      ${userId}::uuid,
      ${year}::int,
      ${month}::int,
      NOW()
    )
    ON CONFLICT ("userId", year, month)
    DO NOTHING
    RETURNING id
  `;

  return findMonthlyReport({
    userId,
    year,
    month,
  });
}
export async function markReportProcessing(report, fileKey) {
  const [row] = await prisma.$queryRaw`
    UPDATE "Report"

    SET
      status = 'PROCESSING',
      "fileKey" = ${fileKey},
      "updatedAt" = NOW()

    WHERE id = ${report.id}::uuid
      AND status <> 'READY'
      AND "fileKey" IS NOT DISTINCT FROM
        ${report.fileKey}::text

    RETURNING id
  `;

  return Boolean(row);
}
export async function saveReportTotals(id, fileKey, summary) {
  const [row] = await prisma.$queryRaw`
    UPDATE "Report"

    SET
      "totalIncome" =
        ${summary.totalIncome}::numeric,

      "totalExpense" =
        ${summary.totalExpense}::numeric,

      "transactionCount" =
        ${summary.transactionCount}::int,

      "updatedAt" = NOW()

    WHERE id = ${id}::uuid
      AND "fileKey" = ${fileKey}
      AND status = 'PROCESSING'

    RETURNING id
  `;

  if (!row) {
    throw new Error("Report ownership changed. Retry.");
  }
}
export async function markReportReady(id, fileKey) {
  const mode =
    process.env.REPORT_EMAIL_MODE === "send" &&
    process.env.EMAIL_QUEUE_LIVE === "true"
      ? "send"
      : "preview";

  const [row] = await prisma.$queryRaw`
    WITH ready AS (
      UPDATE "Report"

      SET
        status = 'READY',
        "generatedAt" = NOW(),
        "updatedAt" = NOW()

      WHERE id = ${id}::uuid
        AND "fileKey" = ${fileKey}
        AND status IN ('PROCESSING', 'FAILED')

      RETURNING
        id,
        status::text AS status,
        "fileKey",
        "userId",
        year,
        month
    ),

    queued AS (
      INSERT INTO "ReportEmailOutbox" (
        "reportId",
        mode
      )

      SELECT
        id,
        ${mode}::text
      FROM ready

      ON CONFLICT ("reportId")
      DO NOTHING
    ),

    notified AS (
      INSERT INTO "Notification" (
        id,
        "userId",
        "reportId",
        type,
        title,
        message
      )

      SELECT
        gen_random_uuid(),
        "userId",
        id,
        'MONTHLY_REPORT_READY',
        'Your monthly report is ready!',
        'Your ' ||
        to_char(
          make_date(year, month, 1),
          'FMMonth YYYY'
        ) ||
        ' financial report is now available.'

      FROM ready

      ON CONFLICT ("reportId")
      DO NOTHING
    )

    SELECT
      id,
      status,
      "fileKey"
    FROM ready
  `;

  return row;
}
export async function markReportFailed(id, fileKey) {
  await prisma.$queryRaw`
    UPDATE "Report"

    SET
      status = 'FAILED',
      "updatedAt" = NOW()

    WHERE id = ${id}::uuid
      AND status <> 'READY'
      AND "fileKey" IS NOT DISTINCT FROM
        ${fileKey}::text

    RETURNING id
  `;
}
export function findMissingReports(year, month, after = null) {
  const end = new Date(Date.UTC(year, month, 1));

  return prisma.$queryRaw`
    SELECT u.id
    FROM "User" u

    WHERE u."createdAt" <
      (${end}::timestamptz AT TIME ZONE 'UTC')

    AND (
      ${after}::uuid IS NULL
      OR u.id > ${after}::uuid
    )

    AND NOT EXISTS (
      SELECT 1
      FROM "Report" r

      WHERE r."userId" = u.id
        AND r.year = ${year}::int
        AND r.month = ${month}::int
        AND r.status = 'READY'
    )

    ORDER BY u.id

    LIMIT 100
  `;
}
export function listReadyReports(userId, skip, take) {
  return prisma.$queryRaw`
    SELECT
      id,
      year,
      month,
      status::text AS status,
      "generatedAt",
      "totalIncome"::text AS "totalIncome",
      "totalExpense"::text AS "totalExpense",

      (
        "totalIncome" - "totalExpense"
      )::text AS balance,

      "transactionCount"

    FROM "Report"

    WHERE "userId" = ${userId}::uuid
      AND status = 'READY'

    ORDER BY
      year DESC,
      month DESC,
      id DESC

    LIMIT ${take}::int
    OFFSET ${skip}::bigint
  `;
}
export async function findReadyReport(userId, reportId) {
  const [row] = await prisma.$queryRaw`
    SELECT
      id,
      "userId",
      year,
      month,
      status::text AS status,
      "generatedAt",
      "totalIncome"::text AS "totalIncome",
      "totalExpense"::text AS "totalExpense",

      (
        "totalIncome" - "totalExpense"
      )::text AS balance,

      "transactionCount",
      "emailStatus"::text AS "emailStatus",
      "emailSentAt",
      "fileKey"

    FROM "Report"

    WHERE "userId" = ${userId}::uuid
      AND id = ${reportId}::uuid
      AND status = 'READY'
  `;

  return row ?? null;
}
