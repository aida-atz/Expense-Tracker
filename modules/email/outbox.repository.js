import prisma from "../../config/prisma.js";

export function claimEmails() {
  return prisma.$queryRaw`
    WITH batch AS (
      SELECT "reportId"

      FROM "ReportEmailOutbox"

      WHERE "publishedAt" IS NULL

        AND "nextTryAt" <= (
          NOW() AT TIME ZONE 'UTC'
        )

      ORDER BY
        "nextTryAt",
        "reportId"

      LIMIT 20

      FOR UPDATE SKIP LOCKED
    )

    UPDATE "ReportEmailOutbox" AS o

    SET
      "nextTryAt" = (
        NOW() AT TIME ZONE 'UTC'
      ) + INTERVAL '30 seconds',

      attempts = attempts + 1

    FROM batch

    WHERE o."reportId" = batch."reportId"

    RETURNING
      o."reportId",
      o.mode,
      o.attempts
  `;
}

export async function markPublished(reportId) {
  await prisma.$queryRaw`
    UPDATE "ReportEmailOutbox"

    SET
      "publishedAt" =
        NOW() AT TIME ZONE 'UTC'

    WHERE "reportId" = ${reportId}::uuid

      AND "publishedAt" IS NULL

    RETURNING "reportId"
  `;
}
