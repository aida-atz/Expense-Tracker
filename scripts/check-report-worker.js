import { randomUUID } from "node:crypto";

import { setTimeout as sleep } from "node:timers/promises";

import assert from "node:assert/strict";

import prisma from "../config/prisma.js";

import {
  reportQueue,
  reportQueueConnection,
} from "../jobs/reports/report.queue.js";

import { REPORT_JOB } from "../jobs/reports/report.constants.js";

import { readFile } from "../modules/storage/storage.service.js";

import { findMonthlyReport } from "../modules/reports/report.repository.js";

async function check() {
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

  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    select: { id: true },
  });

  const data = {
    userId: user.id,
    year,
    month,
  };

  const lookup = () => findMonthlyReport(data);

  const before = await lookup();

  const job = await reportQueue.add(REPORT_JOB, data, {
    jobId: "check-" + randomUUID(),
  });

  console.log("Queued", job.id, "Previous status:", before?.status ?? "none");

  // Wait for worker processing

  const deadline = Date.now() + 60000;

  while (Date.now() < deadline) {
    const current = await reportQueue.getJob(job.id);

    if (!current) {
      throw new Error("Job missing");
    }

    const state = await current.getState();

    if (state === "failed") {
      throw new Error(current.failedReason);
    }

    if (state === "completed") {
      const completedJob = await reportQueue.getJob(job.id);

      if (!completedJob) {
        throw new Error("Completed job not found");
      }

      const result = completedJob.returnvalue;

      if (!result?.reportId) {
        throw new Error("Worker completed without returning a reportId");
      }

      const row = await lookup();

      assert.equal(row?.status, "READY");

      assert.equal(row.id, result.reportId);

      if (before?.status === "READY") {
        assert.deepEqual(row, before);
      }

      const pdf = await readFile(row.fileKey);

      assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");

      console.log("Verified", row.id, row.status, pdf.length, "bytes");

      return;
    }

    await sleep(500);
  }

  throw new Error("Timed out. Job may still run. Check worker logs.");
}

try {
  await check();
} finally {
  try {
    await reportQueue.close();
  } finally {
    await Promise.all([reportQueueConnection.quit(), prisma.$disconnect()]);
  }
}
