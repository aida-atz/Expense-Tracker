import assert from "node:assert/strict";

import prisma from "../config/prisma.js";

import { readFile } from "../modules/storage/storage.service.js";

import { sendEmail } from "../modules/email/email.service.js";

import { monthlyReportEmail } from "../modules/email/templates/monthly-report.js";

try {
  const [email, y, m] = process.argv.slice(2);

  if (!email || !y || !m) {
    throw new Error("Expected email year month");
  }

  // Find an existing report

  const report = await prisma.report.findFirstOrThrow({
    where: {
      user: {
        is: { email },
      },

      year: Number(y),

      month: Number(m),

      status: "READY",
    },

    select: {
      id: true,
      year: true,
      month: true,
      status: true,
      fileKey: true,
    },
  });

  // Read real PDF

  const pdf = await readFile(report.fileKey);

  // Generate email template

  const message = monthlyReportEmail({
    report,

    to: "preview@example.com",

    pdf,
  });

  // Mock configuration

  const env = {
    EMAIL_MODE: "resend",
    EMAIL_FROM: "demo@example.com",
    RESEND_API_KEY: "fake",
  };

  // Mock HTTP request

  const result = await sendEmail(message, {
    env,

    request: async (url, options) => {
      assert.equal(url, "https://api.resend.com/emails");

      assert.equal(
        options.headers["Idempotency-Key"],
        "monthly-report/" + report.id,
      );

      const body = JSON.parse(options.body);

      const [file] = body.attachments;

      // Verify attachment integrity

      assert.deepEqual(Buffer.from(file.content, "base64"), pdf);

      console.log(body.subject);

      console.log(file.filename);

      console.log(pdf.length, "bytes");

      return Response.json({
        id: "mock-id",
      });
    },
  });

  assert.equal(result.messageId, "mock-id");

  console.log("Email payload verified. No email sent.");
} finally {
  await prisma.$disconnect();
}
