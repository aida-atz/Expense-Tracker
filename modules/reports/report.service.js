import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import {
  saveFile,
  fileExists,
  openReportPdf,
} from "../storage/storage.service.js";
import {
  getCategoryTotals,
  createReport,
  saveReportTotals,
  findMonthlyReport,
  markReportProcessing,
  markReportReady,
  markReportFailed,
  listReadyReports,
  findReadyReport,
} from "./report.repository.js";
import { renderMonthlyPdf } from "./report.pdf.js";
const Money = Decimal.clone({
  precision: 40,
});
function validatePeriod({ userId, year, month }) {
  if (
    typeof userId !== "string" ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId)
  ) {
    throw new TypeError("Expected a user UUID");
  }

  if (
    !Number.isInteger(year) ||
    year < 1000 ||
    year > 9999 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new RangeError("Invalid year or month");
  }
}
export async function getMonthlySummary({ userId, year, month }) {
  validatePeriod({
    userId,
    year,
    month,
  });

  const start = new Date(Date.UTC(year, month - 1, 1));

  const end = new Date(Date.UTC(year, month, 1));

  const rows = await getCategoryTotals({
    userId,
    start,
    end,
  });

  let income = new Money(0);
  let expense = new Money(0);
  let transactionCount = 0;

  const expensesByCategory = [];

  for (const row of rows) {
    const amount = new Money(row.amount);

    transactionCount += row.count;

    if (row.type === "INCOME") {
      income = income.plus(amount);
    } else if (row.type === "EXPENSE") {
      expense = expense.plus(amount);

      expensesByCategory.push({
        categoryId: row.categoryId,
        name: row.name,
        amount: amount.toFixed(2),
      });
    } else {
      throw new Error("Unsupported transaction type: " + row.type);
    }
  }

  return {
    year,
    month,
    totalIncome: income.toFixed(2),
    totalExpense: expense.toFixed(2),
    balance: income.minus(expense).toFixed(2),
    transactionCount,
    expensesByCategory,
  };
}

export async function generateMonthlyReport({ userId, year, month }) {
  const summary = await getMonthlySummary({
    userId,
    year,
    month,
  });

  const pdf = await renderMonthlyPdf(summary);

  return {
    summary,
    pdf,
  };
}
export async function persistMonthlyReport({ userId, year, month }) {
  validatePeriod({
    userId,
    year,
    month,
  });

  const key = {
    userId,
    year,
    month,
  };

  const report = await createReport(key);

  if (!report) {
    throw new Error("Report no longer exists");
  }

  const { id, fileKey } = report;

  // Return an existing completed report

  if (report.status === "READY") {
    if (!fileKey || !(await fileExists(fileKey))) {
      throw new Error("READY report has no PDF. Restore the original file.");
    }

    return report;
  }

  // Build storage path

  const formattedMonth = String(month).padStart(2, "0");

  const prefix = `reports/${userId}/${year}/${formattedMonth}/`;

  let current = fileKey;

  try {
    // Recover an already stored PDF when possible

    if (
      !fileKey?.startsWith(prefix + id + "-") ||
      !(await fileExists(fileKey))
    ) {
      const next = prefix + id + "-" + randomUUID() + ".pdf";

      const claimed = await markReportProcessing(report, next);

      if (!claimed) {
        throw new Error("Report changed during generation. Retry.");
      }

      current = next;

      // Generate PDF and financial summary

      const { summary, pdf } = await generateMonthlyReport(key);

      // Save financial information

      await saveReportTotals(id, current, summary);

      // Save PDF in Docker Volume

      await saveFile(current, pdf);
    }

    // Mark report as READY

    const ready = await markReportReady(id, current);

    if (ready) {
      return ready;
    }

    const latest = await findMonthlyReport(key);

    if (latest?.status === "READY" && latest.fileKey === current) {
      return latest;
    }

    throw new Error("Another attempt took over this report. Retry.");
  } catch (error) {
    await markReportFailed(id, current).catch((error) => {
      console.error("Status update failed", error.message);
    });

    throw error;
  }
}
export async function getUserReports(userId, page = 1, limit = 20) {
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new RangeError("Invalid pagination");
  }

  const rows = await listReadyReports(userId, (page - 1) * limit, limit + 1);

  return {
    items: rows.slice(0, limit),
    page,
    limit,
    hasNext: rows.length > limit,
  };
}
export async function getReportById(userId, reportId) {
  const row = await findReadyReport(userId, reportId);

  if (!row) {
    return null;
  }

  const { fileKey, userId: owner, ...report } = row;

  return report;
}
export async function getReportDownload(userId, reportId) {
  const row = await findReadyReport(userId, reportId);

  if (!row) {
    return null;
  }

  const mm = String(row.month).padStart(2, "0");

  const prefix = `reports/${row.userId}/${row.year}/${mm}/${row.id}-`;

  const suffix = row.fileKey?.slice(prefix.length);

  const validSuffix = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.pdf$/i;

  if (!row.fileKey?.startsWith(prefix) || !validSuffix.test(suffix)) {
    console.error("[REPORT] Invalid storage key", row.id);

    return { unavailable: true };
  }

  try {
    const file = await openReportPdf(row.fileKey);

    return {
      ...file,
      filename: `report-${row.year}-${mm}.pdf`,
    };
  } catch (error) {
    console.error(
      "[REPORT] PDF unavailable",
      row.id,
      error.code ?? "INVALID_FILE",
    );

    return { unavailable: true };
  }
}
