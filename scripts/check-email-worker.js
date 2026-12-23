import { setTimeout as sleep } from "node:timers/promises";

import prisma from "../config/prisma.js";

import { getReportForEmail } from "../modules/email/email.repository.js";

import { enqueueReportEmail } from "../jobs/emails/email.producer.js";

import { emailQueue, closeEmailQueue } from "../jobs/emails/email.queue.js";

async function check() {
  const [id, flag] = process.argv.slice(2);

  if (!id || (flag && flag !== "--send")) {
    throw new Error("Expected reportId [--send]");
  }

  const send = flag === "--send";

  // Fetch existing report

  const before = await getReportForEmail(id);

  if (!before || before.status !== "READY") {
    throw new Error("Expected a READY report");
  }

  // Validate live delivery

  if (
    send &&
    (process.env.EMAIL_QUEUE_LIVE !== "true" ||
      before.email !== process.env.EMAIL_TEST_TO ||
      before.emailStatus !== "NOT_REQUESTED")
  ) {
    throw new Error("Check live opt-in, owner address and previous delivery");
  }

  // Add job to email queue

  const job = await enqueueReportEmail(id, {
    send,
  });

  console.log("Queued", job.id);

  // Wait for worker processing

  const deadline = Date.now() + 90000;

  while (Date.now() < deadline) {
    const current = await emailQueue.getJob(job.id);

    if (!current) {
      throw new Error("Job missing");
    }

    const state = await current.getState();

    if (state === "failed") {
      throw new Error(current.failedReason);
    }

    if (state === "completed") {
      const after = await getReportForEmail(id);

      if (send) {
        if (
          !after.emailMessageId ||
          !["SENT", "DELIVERED"].includes(after.emailStatus)
        ) {
          throw new Error("Verify provider and database before retrying");
        }
      } else if (
        current.returnvalue.status !== "PREVIEW" ||
        before.emailStatus !== after.emailStatus ||
        before.emailMessageId !== after.emailMessageId
      ) {
        throw new Error("Preview check failed");
      }

      console.log(current.returnvalue);

      console.log("emailStatus:", after.emailStatus);

      return;
    }

    await sleep(500);
  }

  throw new Error("Timeout: job may still be running. Inspect worker logs.");
}

try {
  await check();
} finally {
  await Promise.all([closeEmailQueue(), prisma.$disconnect()]);
}
