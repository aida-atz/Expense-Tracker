import assert from "node:assert/strict";

import prisma from "../config/prisma.js";

import { persistMonthlyReport } from "../modules/reports/report.service.js";

import { readFile } from "../modules/storage/storage.service.js";

try {
  const [email, y, m] = process.argv.slice(2);

  if (!email || !y || !m) {
    throw new Error("Expected email year month");
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: {
      email,
    },
    select: {
      id: true,
    },
  });

  const key = {
    userId: user.id,
    year: Number(y),
    month: Number(m),
  };

  const first = await persistMonthlyReport(key);

  const second = await persistMonthlyReport(key);
  assert.deepEqual(first, second);

  assert.equal(first.status, "READY");

  const pdf = await readFile(first.fileKey);

  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");

  console.log("Report persistence verified");

  console.log(first);

  console.log("PDF bytes:", pdf.length);
} finally {
  await prisma.$disconnect();
}
