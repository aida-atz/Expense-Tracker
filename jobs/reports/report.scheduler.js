import { DISPATCH_JOB } from "./report.constants.js";

export function periods(now = new Date()) {
  const from = process.env.REPORT_SCHEDULER_FROM;

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(from ?? "")) {
    throw new Error("Set REPORT_SCHEDULER_FROM=YYYY-MM");
  }

  const result = [];

  for (let offset = 3; offset >= 1; offset--) {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1),
    );

    if (date.toISOString().slice(0, 7) >= from) {
      result.push({
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
      });
    }
  }

  return result;
}

const opts = {
  attempts: 5,

  backoff: {
    type: "exponential",
    delay: 5000,
  },

  removeOnComplete: {
    count: 100,
  },

  removeOnFail: {
    count: 100,
  },
};

export async function registerScheduler(dispatchQueue) {
  const pending = periods();

  await dispatchQueue.upsertJobScheduler(
    "monthly-reports-utc",

    {
      pattern: "0 0 1 * *",
      tz: "UTC",
    },

    {
      name: DISPATCH_JOB,
      data: {},
      opts,
    },
  );

  const scheduler = await dispatchQueue.getJobScheduler("monthly-reports-utc");

  console.log("[SCHEDULER] next:", new Date(scheduler.next).toISOString());

  if (pending.length) {
    await dispatchQueue.add(
      DISPATCH_JOB,
      {},
      {
        ...opts,
        jobId: "startup-recovery",
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }
}
