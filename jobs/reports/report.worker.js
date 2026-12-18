import { setTimeout as delay } from "node:timers/promises";

export async function processReport(job) {
  const { userId, year, month } = job.data ?? {};

  if (
    job.name !== "generate-monthly-report" ||
    !/^user-(00[1-9]|0[1-9][0-9]|100)$/.test(userId) ||
    year !== 2026 ||
    month !== 11 ||
    job.id !== `monthly-report-${userId}-2026-11`
  ) {
    throw new Error(
      "Unexpected job in simulation queue"
    );
  }

  const start = performance.now();

  for (const progress of [25, 50, 75, 100]) {
    await delay(500);

    await job.updateProgress(progress);
  }

  return {
    simulated: true,
    durationMs: Math.round(
      performance.now() - start
    ),
  };
}