import { UnrecoverableError } from "bullmq";

import { persistMonthlyReport } from "../../modules/reports/report.service.js";

import { findMissingReports } from "../../modules/reports/report.repository.js";

import { enqueueMonthlyReports } from "./report.producer.js";

import { periods } from "./report.scheduler.js";

import { REPORT_JOB, DISPATCH_JOB } from "./report.constants.js";

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function processReport(job) {
  const { userId, year, month } = job.data ?? {};

  if (
    job.name !== REPORT_JOB ||
    typeof userId !== "string" ||
    !uuid.test(userId) ||
    !Number.isInteger(year) ||
    year < 1000 ||
    year > 9999 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new UnrecoverableError("Invalid monthly report job");
  }

  const report = await persistMonthlyReport({
    userId,
    year,
    month,
  });

  return {
    reportId: report.id,
    status: report.status,
  };
}

export async function dispatchReports(job) {
  if (job.name !== DISPATCH_JOB) {
    throw new UnrecoverableError("Unknown dispatch job");
  }

  const totals = [];

  for (const { year, month } of periods()) {
    let after = null;

    let candidates = 0;

    while (true) {
      const rows = await findMissingReports(year, month, after);

      if (!rows.length) {
        break;
      }

      await enqueueMonthlyReports(
        rows.map((row) => row.id),
        year,
        month,
      );

      candidates += rows.length;

      after = rows.at(-1).id;
    }

    totals.push({
      year,
      month,
      candidates,
    });
  }

  return totals;
}
