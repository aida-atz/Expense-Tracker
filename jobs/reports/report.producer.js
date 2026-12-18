import { reportQueue } from "./report.queue.js";

const MONTHLY_REPORT_JOB = "generate-monthly-report";

function createReportJobId(userId, year, month) {
  const formattedMonth = String(month).padStart(2, "0");

  return `monthly-report-${userId}-${year}-${formattedMonth}`;
}

function createReportJob(userId, year, month) {
  return {
    name: MONTHLY_REPORT_JOB,
    data: {
      userId,
      year,
      month,
    },
    opts: {
      jobId: createReportJobId(userId, year, month),
    },
  };
}

export async function enqueueMonthlyReport(
  userId,
  year,
  month
) {
  const job = createReportJob(userId, year, month);

  return reportQueue.add(job.name, job.data, job.opts);
}

export async function enqueueMonthlyReports(
  userIds,
  year,
  month
) {
  if (userIds.length === 0) {
    return [];
  }

  const jobs = userIds.map((userId) =>
    createReportJob(userId, year, month)
  );

  return reportQueue.addBulk(jobs);
}