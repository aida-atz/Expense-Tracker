import { Queue } from "bullmq";

import { createRedisConnection } from "../../config/redis.js";

import { REPORT_QUEUE, DISPATCH_QUEUE } from "./report.constants.js";

export const reportQueueConnection = createRedisConnection();

export const reportQueue = new Queue(REPORT_QUEUE, {
  connection: reportQueueConnection,

  defaultJobOptions: {
    attempts: 3,

    backoff: {
      type: "exponential",
      delay: 2000,
    },

    removeOnComplete: {
      count: 1000,
    },

    removeOnFail: {
      count: 500,
    },
  },
});

reportQueue.on("error", (error) => {
  console.error("Report queue error:", error.message);
});

export function createDispatchQueue() {
  const queue = new Queue(DISPATCH_QUEUE, {
    connection: reportQueueConnection,
  });

  queue.on("error", (error) => {
    console.error("[DISPATCH]", error.message);
  });

  return queue;
}
