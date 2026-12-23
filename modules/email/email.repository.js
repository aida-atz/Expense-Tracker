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
