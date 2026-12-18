import { Worker } from "bullmq";

import {
  createRedisConnection,
} from "../config/redis.js";

import {
  processReport,
} from "./reports/report.worker.js";

if (
  process.env.REPORT_MODE !== "simulation" ||
  !process.env.REDIS_URL
) {
  throw new Error(
    "Requires REPORT_MODE=simulation and REDIS_URL"
  );
}

const concurrency = Number(
  process.env.REPORT_CONCURRENCY ?? 5
);

if (
  !Number.isSafeInteger(concurrency) ||
  concurrency < 1
) {
  throw new Error("Invalid REPORT_CONCURRENCY");
}

const connection = createRedisConnection({
  isWorker: true,
});

const worker = new Worker(
  "reports",
  processReport,
  {
    connection,
    concurrency,
  }
);

worker.on("ready", () => {
  console.log("Simulation worker ready", {
    concurrency,
  });
});

worker.on("active", (job) => {
  console.log("[START]", job.id);
});

worker.on("completed", (job, result) => {
  console.log(
    "[SIMULATED]",
    job.id,
    result.durationMs,
    "ms"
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
  console.error("[WORKER]", error.message);
});

let closing = false;

async function shutdown(signal) {
  if (closing) return;

  closing = true;

  console.log(signal, "Waiting for active jobs");

  try {
    await worker.close();
    await connection.quit();
  } catch (error) {
    console.error(error.message);

    connection.disconnect();

    process.exitCode = 1;
  }
}

process.once("SIGTERM", () =>
  shutdown("SIGTERM")
);

process.once("SIGINT", () =>
  shutdown("SIGINT")
);