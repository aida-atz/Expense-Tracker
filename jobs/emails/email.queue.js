import { Queue } from "bullmq";

import { createRedisConnection } from "../../config/redis.js";

import { EMAIL_QUEUE } from "./email.constants.js";

const connection = createRedisConnection();

export const emailQueue = new Queue(EMAIL_QUEUE, {
  connection,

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

emailQueue.on("error", (error) => {
  console.error("[EMAIL QUEUE]", error.message);
});

let closing;

export function closeEmailQueue() {
  return (closing ??= shutdownQueue());
}

async function shutdownQueue() {
  try {
    await emailQueue.close();
  } finally {
    await connection.quit();
  }
}
