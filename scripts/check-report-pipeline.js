import { randomUUID } from "node:crypto";

import { setTimeout as sleep } from "node:timers/promises";

import prisma from "../config/prisma.js";

import {
  reportQueue,
  reportQueueConnection,
} from "../jobs/reports/report.queue.js";

import { REPORT_JOB } from "../jobs/reports/report.constants.js";

import { emailQueue, closeEmailQueue } from "../jobs/emails/email.queue.js";

import { findMonthlyReport } from "../modules/reports/report.repository.js";

import { getReportForEmail } from "../modules/email/email.repository.js";

async function check() {
  // Validate preview mode

  if (
    process.env.EMAIL_QUEUE_LIVE !== "false" ||
    process.env.REPORT_EMAIL_MODE !== "preview"
  ) {
    throw new Error(
      "Set EMAIL_QUEUE_LIVE=false and REPORT_EMAIL_MODE=preview, then recreate worker",
    );
  }

  // Read arguments

  const [email, y, m] = process.argv.slice(2);

  const year = Number(y);
  const month = Number(m);

  if (
    !email ||
    !Number.isInteger(year) ||
    year < 1000 ||
    year > 9999 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new Error("Expected email year month");
  }

  // Find user

  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    select: { id: true },
  });

  const data = {
    userId: user.id,
    year,
    month,
  };

  // Check existing report

  const lookup = await findMonthlyReport(data);

  if (lookup?.status === "READY") {
    const [existing] = await prisma.$queryRaw`
      SELECT mode
      FROM "ReportEmailOutbox"
      WHERE "reportId" = ${lookup.id}::uuid
    `;

    if (existing?.mode !== "preview") {
      throw new Error("Choose a month without a previous READY report");
    }
  }

  // Enqueue report job

  const job = await reportQueue.add(REPORT_JOB, data, {
    jobId: "pipeline-" + randomUUID(),
  });

  console.log("Report queued", job.id);

  // Wait for pipeline completion

  const deadline = Date.now() + 90000;

  while (Date.now() < deadline) {
    await sleep(500);

    const reportJob = await reportQueue.getJob(job.id);

    const state = await reportJob?.getState();

    if (state === "failed") {
      throw new Error(reportJob.failedReason);
    }

    if (state !== "completed") {
      continue;
    }

    const id = reportJob.returnvalue.reportId;

    // Find automatically created email job

    const emailJob = await emailQueue.getJob("auto-preview-" + id);

    const emailState = await emailJob?.getState();

    if (emailState === "failed") {
      throw new Error(emailJob.failedReason);
    }

    if (emailState !== "completed") {
      continue;
    }

    // Verify outbox

    const [entry] = await prisma.$queryRaw`
      SELECT
        mode,
        attempts,
        "publishedAt"

      FROM "ReportEmailOutbox"

      WHERE "reportId" = ${id}::uuid
    `;

    if (!entry?.publishedAt) {
      continue;
    }

    // Verify report

    const report = await getReportForEmail(id);

    if (
      report.status !== "READY" ||
      entry.mode !== "preview" ||
      emailJob.returnvalue.status !== "PREVIEW" ||
      report.emailStatus !== "NOT_REQUESTED"
    ) {
      throw new Error("Unexpected report, job or email status");
    }

    console.log(
      "Verified",
      id,
      report.status,
      emailJob.returnvalue,
      report.emailStatus,
    );

    return;
  }

  throw new Error("Check worker logs. A queued job may still run.");
}

try {
  await check();
} finally {
  await Promise.all([
    closeEmailQueue(),

    prisma.$disconnect(),

    reportQueue.close().finally(() => reportQueueConnection.quit()),
  ]);
}
