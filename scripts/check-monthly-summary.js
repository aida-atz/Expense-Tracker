import "dotenv/config";
import assert from "node:assert/strict";
import prisma from "../config/prisma.js";

import { getMonthlySummary } from "../modules/reports/report.service.js";

try {
  const email = process.argv[2] ?? "integration-demo@example.com";

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (!user) {
    throw new Error(
      "Demo account not found. Pass a development account email.",
    );
  }

  const userId = user.id;

  const last = await prisma.transaction.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });

  if (!last) {
    throw new Error(
      "No transactions for this account. Add a test transaction first.",
    );
  }

  const year = last.createdAt.getUTCFullYear();
  const month = last.createdAt.getUTCMonth() + 1;

  const summary = await getMonthlySummary({
    userId,
    year,
    month,
  });

  const createdAt = {
    gte: new Date(Date.UTC(year, month - 1, 1)),
    lt: new Date(Date.UTC(year, month, 1)),
  };

  for (const [type, field] of [
    ["INCOME", "totalIncome"],
    ["EXPENSE", "totalExpense"],
  ]) {
    const { _sum } = await prisma.transaction.aggregate({
      where: {
        userId,
        createdAt,
        category: {
          is: { type },
        },
      },
      _sum: {
        amount: true,
      },
    });

    assert.equal(summary[field], _sum.amount?.toFixed(2) ?? "0.00", field);
  }

  assert.equal(
    summary.transactionCount,
    await prisma.transaction.count({
      where: {
        userId,
        createdAt,
      },
    }),
  );

  console.log(summary);
  console.log("Monthly summary verified");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
