import prisma from "../../config/prisma.js";
export async function getReportForEmail(id) {
  const [row] = await prisma.$queryRaw`
    SELECT
      r.id,
      r."userId",
      r.year,
      r.month,
      r."fileKey",
      r.status::text AS status,
      r."emailStatus"::text AS "emailStatus",
      r."emailMessageId",
      u.email

    FROM "Report" r

    JOIN "User" u
      ON u.id = r."userId"

    WHERE r.id = ${id}::uuid
  `;

  return row;
}
export async function beginEmail(report) {
  const [row] = await prisma.$queryRaw`
    UPDATE "Report" r

    SET
      "emailStatus" = 'PENDING',
      "updatedAt" = NOW()

    FROM "User" u

    WHERE r.id = ${report.id}::uuid
      AND r."userId" = u.id
      AND u.email = ${report.email}
      AND r.status = 'READY'
      AND r."fileKey" = ${report.fileKey}
      AND r."emailMessageId" IS NULL
      AND r."emailStatus" = 'NOT_REQUESTED'

    RETURNING r.id
  `;

  return Boolean(row);
}
export async function finishEmail(id, messageId) {
  const [row] = await prisma.$queryRaw`
    UPDATE "Report"

    SET
      "emailStatus" = 'SENT',
      "emailSentAt" = NOW(),
      "emailMessageId" = ${messageId},
      "updatedAt" = NOW()

    WHERE id = ${id}::uuid
      AND "emailStatus" = 'PENDING'
      AND "emailMessageId" IS NULL

    RETURNING id
  `;

  if (!row) {
    throw new Error("Check Resend before retrying: local status changed");
  }
}
export async function failEmail(id) {
  await prisma.$queryRaw`
    UPDATE "Report"

    SET
      "emailStatus" = 'FAILED',
      "updatedAt" = NOW()

    WHERE id = ${id}::uuid
      AND "emailStatus" = 'PENDING'
      AND "emailMessageId" IS NULL

    RETURNING id
  `;
}
export async function recordDelivery(id, status) {
  if (!["DELIVERED", "BOUNCED"].includes(status)) {
    throw new Error("Invalid status");
  }

  const [result] = await prisma.$queryRaw`
    WITH changed AS (
      UPDATE "Report"
      SET
        "emailStatus" = ${status}::"EmailStatus",
        "updatedAt" = NOW()
      WHERE "emailMessageId" = ${id}
        AND (
          "emailStatus" = 'SENT'
          OR (
            "emailStatus" = 'DELIVERED'
            AND ${status}::text = 'BOUNCED'
          )
        )
      RETURNING id
    )

    SELECT CASE
      WHEN EXISTS (
        SELECT 1 FROM changed
      ) THEN 'updated'

      WHEN EXISTS (
        SELECT 1
        FROM "Report"
        WHERE "emailMessageId" = ${id}
      ) THEN 'ignored'

      WHEN EXISTS (
        SELECT 1
        FROM "Report"
        WHERE "emailStatus" = 'PENDING'
          AND "emailMessageId" IS NULL
          AND "updatedAt" >=
            (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 hour'
      ) THEN 'retry'

      ELSE 'ignored'
    END AS outcome
  `;

  return result.outcome;
}
