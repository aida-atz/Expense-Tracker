import { Worker } from "bullmq";

import prisma from "../config/prisma.js";

import { createRedisConnection } from "../config/redis.js";

import { REPORT_QUEUE, DISPATCH_QUEUE } from "./reports/report.constants.js";

import { processReport, dispatchReports } from "./reports/report.worker.js";
import {
  createDispatchQueue,
  reportQueue,
  reportQueueConnection,
} from "./reports/report.queue.js";
import { registerScheduler } from "./reports/report.scheduler.js";
import { EMAIL_QUEUE } from "./emails/email.constants.js";

import { processEmail } from "./emails/email.worker.js";

import { startEmailRelay } from "./emails/email.relay.js";

import { closeEmailQueue } from "./emails/email.queue.js";

if (
  process.env.REPORT_MODE !== "real" ||
  !process.env.REDIS_URL ||
  !process.env.DATABASE_URL ||
  !process.env.STORAGE_PATH
) {
  throw new Error(
    "Check REPORT_MODE=real, REDIS_URL, DATABASE_URL and STORAGE_PATH",
  );
}

const concurrency = Number(process.env.REPORT_CONCURRENCY ?? 5);

if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
  throw new Error("Invalid REPORT_CONCURRENCY");
}

const connection = createRedisConnection({
  isWorker: true,
});
let dispatchQueue;
let dispatchWorker;

if (process.env.REPORT_SCHEDULER_ENABLED === "true") {
  dispatchQueue = createDispatchQueue();

  await registerScheduler(dispatchQueue);

  dispatchWorker = new Worker(DISPATCH_QUEUE, dispatchReports, {
    connection,
    concurrency: 1,
  });
}
const workers = [
  new Worker(REPORT_QUEUE, processReport, {
    connection,
    concurrency,
  }),

  new Worker(EMAIL_QUEUE, processEmail, {
    connection,
    concurrency: 1,
  }),

  ...(dispatchWorker ? [dispatchWorker] : []),
];

for (const worker of workers) {
  worker.on("ready", () => {
    console.log("[READY]", worker.name);
  });

  worker.on("active", (job) => {
    console.log("[START]", worker.name, job.id);
  });

  worker.on("completed", (job, result) => {
    console.log("[COMPLETED]", worker.name, job.id, result);
  });

  worker.on("failed", (job, error) => {
    console.error("[FAILED ATTEMPT]", worker.name, job?.id, error.message);
  });

  worker.on("error", (error) => {
    console.error("[WORKER]", worker.name, error.message);
  });
}

const stopRelay = startEmailRelay();

let closing = false;

async function shutdown(signal) {
  if (closing) return;

  closing = true;

  console.log(signal, "Waiting for active jobs");

  try {
    const settled = await Promise.allSettled([
      stopRelay(),

      ...workers.map((worker) => worker.close()),
    ]);

    for (const result of settled) {
      if (result.status === "rejected") {
        throw result.reason;
      }
    }
  } finally {
    await Promise.all([
      closeEmailQueue(),
      connection.quit(),
      prisma.$disconnect(),
    ]);
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    shutdown(signal).catch((error) => {
      console.error("[SHUTDOWN]", error.message);

      connection.disconnect();

      process.exitCode = 1;
    });
  });
}
