import {
  claimEmails,
  markPublished,
} from "../../modules/email/outbox.repository.js";

import {
  enqueueReportEmail,
} from "./email.producer.js";

export async function publishEmails(
  enqueue = enqueueReportEmail
) {
  const events = await claimEmails();

  await Promise.all(
    events.map(
      async ({
        reportId,
        mode,
        attempts,
      }) => {
        try {

          if (
            !["send", "preview"].includes(mode)
          ) {
            throw new Error(
              "Invalid outbox mode"
            );
          }

          if (
            mode === "send" &&
            (
              process.env.REPORT_EMAIL_MODE !== "send" ||
              process.env.EMAIL_QUEUE_LIVE !== "true"
            )
          ) {
            throw new Error(
              "Live relay disabled"
            );
          }

          const job = await enqueue(
            reportId,
            {
              send: mode === "send",
              automatic: true,
            }
          );

          await markPublished(reportId);

          console.log(
            "[EMAIL QUEUED]",
            job.id
          );
        } catch (error) {
          console.error(
            "[OUTBOX RETRY]",
            reportId,
            attempts,
            error.message
          );
        }
      }
    )
  );
}

export function startEmailRelay() {
  let stopped = false;

  let timer;

  let active;

  function tick() {
    active = publishEmails()
      .catch((error) => {
        console.error(
          "[OUTBOX]",
          error.message
        );
      })
      .finally(() => {
        if (!stopped) {
          timer = setTimeout(tick, 3000);
        }
      });
  }

  tick();

  return async () => {
    stopped = true;

    clearTimeout(timer);

    await active;
  };
}