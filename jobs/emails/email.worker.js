import { UnrecoverableError } from "bullmq";

import { PREVIEW, SEND } from "./email.constants.js";

import { readFile } from "../../modules/storage/storage.service.js";

import { monthlyReportEmail } from "../../modules/email/templates/monthly-report.js";

import { sendEmail } from "../../modules/email/email.service.js";

import {
  getReportForEmail,
  beginEmail,
  finishEmail,
  failEmail,
} from "../../modules/email/email.repository.js";

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const stop = (reason) => {
  throw new UnrecoverableError(reason);
};

export async function processEmail(job) {
  const id = job.data?.reportId;

  if (
    ![PREVIEW, SEND].includes(job.name) ||
    typeof id !== "string" ||
    !uuid.test(id)
  ) {
    stop("Invalid email job");
  }

  const report = await getReportForEmail(id);

  if (!report || report.status !== "READY" || !report.fileKey) {
    stop("Report not ready");
  }

  const formattedMonth = String(report.month).padStart(2, "0");

  const prefix = `reports/${report.userId}/${report.year}/${formattedMonth}/`;

  if (!report.fileKey.startsWith(prefix + id + "-")) {
    stop("Report file mismatch");
  }

  const preview = job.name === PREVIEW;
  if (!preview) {
    if (
      report.emailMessageId ||
      ["SENT", "DELIVERED", "BOUNCED"].includes(report.emailStatus)
    ) {
      return {
        status: "SKIPPED",
      };
    }

    const env = process.env;

    if (
      env.EMAIL_QUEUE_LIVE !== "true" ||
      env.EMAIL_MODE !== "resend" ||
      !env.RESEND_API_KEY ||
      !env.EMAIL_FROM ||
      !env.EMAIL_TEST_TO ||
      report.email !== env.EMAIL_TEST_TO ||
      !/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(report.email)
    ) {
      stop(
        "Live delivery disabled or report owner does not match EMAIL_TEST_TO",
      );
    }

    if (
      !Number.isFinite(job.timestamp) ||
      Date.now() - job.timestamp > 23 * 3600000
    ) {
      stop("Expired job: reconcile with Resend before retrying");
    }

    if (report.emailStatus === "NOT_REQUESTED") {
      const started = await beginEmail(report);

      if (!started) {
        stop("Email state changed");
      }
    } else if (report.emailStatus !== "PENDING" || job.attemptsStarted <= 1) {
      stop("Check previous delivery before starting another job");
    }
  }

  let accepted = false;

  try {
    const pdf = await readFile(report.fileKey);

    const message = monthlyReportEmail({
      report,
      to: report.email,
      pdf,
    });

    if (preview) {
      await sendEmail(message, {
        env: {
          EMAIL_MODE: "resend",
          EMAIL_FROM: "preview@example.com",
          RESEND_API_KEY: "mock",
        },

        request: async (_, options) => {
          const body = JSON.parse(options.body);

          const attachment = Buffer.from(body.attachments[0].content, "base64");

          if (!attachment.equals(pdf) || body.to[0] !== report.email) {
            throw new Error("Preview mismatch");
          }

          return Response.json({
            id: "preview",
          });
        },
      });

      return {
        status: "PREVIEW",
        bytes: pdf.length,
        filename: message.attachments[0].filename,
      };
    }

    const { messageId } = await sendEmail(message);

    accepted = true;

    await finishEmail(id, messageId);

    return {
      status: "SENT",
    };
  } catch (error) {
    if (preview) {
      throw error;
    }

    const permanent =
      error.status >= 400 &&
      error.status < 500 &&
      ![408, 409, 429].includes(error.status);

    const last = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

    if (!accepted && (permanent || (last && error.status === 429))) {
      await failEmail(id);
    }

    if (permanent) {
      stop("Resend rejected the email: " + error.status);
    }

    throw new Error(
      accepted
        ? "Accepted; database update failed"
        : "Check email delivery: " + (error.status || error.code || "unknown"),
    );
  }
}
