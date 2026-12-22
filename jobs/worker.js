import { Worker } from "bullmq";

import prisma from "../config/prisma.js";

import {
  createRedisConnection,
} from "../config/redis.js";

import {
  REPORT_QUEUE,
} from "./reports/report.constants.js";

import {
  processReport,
} from "./reports/report.worker.js";


if (
  process.env.REPORT_MODE !== "real" ||
  !process.env.REDIS_URL ||
  !process.env.DATABASE_URL ||
  !process.env.STORAGE_PATH
) {
  throw new Error(
    "Check REPORT_MODE=real, REDIS_URL, DATABASE_URL and STORAGE_PATH"
  );
}


const concurrency = Number(
  process.env.REPORT_CONCURRENCY ?? 5
);

if (
  !Number.isSafeInteger(concurrency) ||
  concurrency < 1
) {
  throw new Error(
    "Invalid REPORT_CONCURRENCY"
  );
}


const connection = createRedisConnection({
  isWorker: true,
});


const worker = new Worker(
  REPORT_QUEUE,
  processReport,
  {
    connection,
    concurrency,
  }
);


worker.on("ready", () => {
  console.log(
    "[READY]",
    REPORT_QUEUE,
    { concurrency }
  );
});

worker.on("active", (job) => {
  console.log("[START]", job.id);
});

worker.on("completed", (job, result) => {
  console.log(
    "[COMPLETED]",
    job.id,
    result
  );
});

worker.on("failed", (job, error) => {
  console.error(
    "[FAILED ATTEMPT]",
    job?.id,
    error.message
  );
});

worker.on("error", (error) => {
  console.error(
    "[WORKER]",
    error.message
  );
});


let closing = false;

async function shutdown(signal) {
  if (closing) return;

  closing = true;

  console.log(
    signal,
    "Waiting for active jobs"
  );

  try {
    await worker.close();
  } finally {
    await Promise.all([
      connection.quit(),
      prisma.$disconnect(),
    ]);
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    shutdown(signal).catch((error) => {
      console.error(
        "[SHUTDOWN]",
        error.message
      );

      connection.disconnect();

      process.exitCode = 1;
    });
  });
}