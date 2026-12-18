import { reportQueue, reportQueueConnection } from "./reports/report.queue.js";

async function getReportStatus() {
  try {
    await reportQueue.waitUntilReady();

    const counts = await reportQueue.getJobCounts(
      "waiting",
      "active",
      "completed",
      "failed",
      "delayed",
    );

    console.table(counts);

    const states = {};

    for (let i = 1; i <= 100; i++) {
      const jobId = `monthly-report-user-${String(i).padStart(3, "0")}-2026-11`;

      const job = await reportQueue.getJob(jobId);

      const state = job ? await job.getState() : "missing";

      states[state] = (states[state] ?? 0) + 1;
    }

    console.log("November 2026 test batch:");

    console.table(states);
  } catch (error) {
    console.error("Queue status error:", error.message);

    process.exitCode = 1;
  } finally {
    await reportQueue.close();
    await reportQueueConnection.quit();
  }
}

await getReportStatus();
