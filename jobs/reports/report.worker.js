import { UnrecoverableError } from "bullmq";

import { persistMonthlyReport } from "../../modules/reports/report.service.js";

import { REPORT_JOB } from "./report.constants.js";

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
