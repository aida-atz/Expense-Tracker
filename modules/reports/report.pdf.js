import PDFDocument from "pdfkit";
import { buffer } from "node:stream/consumers";
import Decimal from "decimal.js";

const navy = "#12233F";
const lime = "#D2F876";
const muted = "#54667A";

const perPage = 8;
function formatAmount(value) {
  return new Decimal(value).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ",");
}
function calculateShare(value, total) {
  return total.isZero() ? new Decimal(0) : new Decimal(value).div(total);
}
function drawText(
  doc,
  value,
  x,
  y,
  width,
  size,
  color = navy,
  bold = false,
  right = false,
) {
  doc
    .font(bold ? "Helvetica-Bold" : "Helvetica")
    .fontSize(size)
    .fillColor(color);

  let s = String(value).replace(/\s+/g, " ").trim();

  while (doc.widthOfString(s) > width && size > 9) {
    doc.fontSize(--size);
  }

  if (doc.widthOfString(s) > width) {
    while (s && doc.widthOfString(s + "...") > width) {
      s = s.slice(0, -1);
    }

    s += "...";
  }

  const left = right ? x + width - doc.widthOfString(s) : x;

  doc.text(s, left, y, {
    lineBreak: false,
  });
}
function drawHeader(doc, period) {
  doc.rect(0, 0, doc.page.width, 212).fill(navy);

  doc.save().rect(345, 0, 252, 212).clip();

  for (let i = 0; i < 13; i++) {
    doc
      .moveTo(348 + i * 8, 222)
      .bezierCurveTo(510, 64 + i * 9, 429 + i * 10, 4, 614, -30 + i * 11)
      .lineWidth(1)
      .stroke(i === 6 ? lime : "#38526A");
  }

  doc.restore();

  for (let i = 0; i < 3; i++) {
    doc.roundedRect(38 + i * 7, 42 - i * 4, 5, 9 + i * 4, 2).fill(lime);
  }

  drawText(doc, "EXPENSE TRACKER", 66, 39, 200, 11, lime, true);

  drawText(doc, "Monthly financial report", 38, 84, 334, 16, "#CEDAF0");

  drawText(doc, period, 38, 110, 343, 35, "white", true);
}
function drawSummaryCards(doc, { totalIncome, totalExpense, balance }) {
  const negative = new Decimal(balance).isNegative();

  const cards = [
    ["Income", totalIncome, "#E4F4ED", "#176349"],
    ["Expenses", totalExpense, "#EDE9FD", "#4A3977"],
    ["Net balance", balance, lime, negative ? "#8F242B" : navy],
  ];

  cards.forEach(([label, value, bg, ink], i) => {
    const x = 38 + i * 177;

    doc.roundedRect(x, 175, 165, 90, 12).fill(bg);

    drawText(doc, label, x + 14, 192, 137, 12);

    drawText(doc, formatAmount(value), x + 14, 217, 137, 25, ink, true);
  });
}
function drawCategoryTable(doc, rows, { transactionCount, totalExpense }) {
  const total = new Decimal(totalExpense);

  const count =
    transactionCount +
    (transactionCount === 1 ? " transaction" : " transactions");

  drawText(doc, "Spending by category", 38, 307, 310, 20, navy, true);

  drawText(doc, count, 351, 312, 206, 12, muted, false, true);

  doc.roundedRect(38, 349, 519, 32, 6).fill("#F0F4F7");

  drawText(doc, "CATEGORY", 49, 361, 140, 9, muted, true);

  drawText(doc, "SHARE OF EXPENSES", 217, 361, 187, 9, muted, true);

  drawText(doc, "AMOUNT", 411, 361, 135, 9, muted, true, true);

  if (!rows.length) {
    const message = transactionCount
      ? "No expenses recorded this month."
      : "No transactions recorded this month.";

    drawText(doc, message, 49, 401, 495, 13, muted);
  }

  rows.forEach((row, i) => {
    const y = 400 + i * 39;

    const ratio = calculateShare(row.amount, total);

    const width = 126 * ratio.toNumber();

    drawText(doc, row.name, 49, y, 156, 12, navy, true);

    doc.roundedRect(217, y + 2, 126, 8, 4).fill("#E5EBF1");

    if (width > 0) {
      doc
        .roundedRect(217, y + 2, width, 8, Math.min(4, width / 2))
        .fill("#27836E");
    }

    drawText(
      doc,
      ratio.times(100).toFixed(1) + "%",
      346,
      y,
      56,
      11,
      muted,
      false,
      true,
    );

    drawText(doc, formatAmount(row.amount), 411, y, 135, 12, navy, true, true);

    doc.rect(38, y + 24, 519, 0.6).fill("#DBE3EB");
  });

  return 402 + Math.max(1, rows.length) * 39;
}
function drawFinancialInsight(
  doc,
  y,
  { totalExpense, balance, transactionCount },
) {
  drawText(doc, "Total expenses", 49, y, 210, 13, navy, true);

  drawText(doc, formatAmount(totalExpense), 352, y, 194, 14, navy, true, true);

  if (!transactionCount) {
    return;
  }

  const net = new Decimal(balance);

  let note = "Income and expenses were equal.";

  if (!net.isZero()) {
    const prefix = net.isNegative()
      ? "Expenses exceeded income by "
      : "Income exceeded expenses by ";

    note = prefix + formatAmount(net.abs()) + ".";
  }

  doc.roundedRect(38, y + 33, 519, 38, 7).fill("#F0F4F7");

  drawText(doc, note, 49, y + 46, 495, 12);
}
function drawFooter(doc, period, page, pages) {
  doc.rect(38, 795, 519, 0.8).fill("#D6DFE8");

  drawText(doc, period + "  /  UTC", 38, 808, 280, 10, muted);

  drawText(
    doc,
    "Page " + page + " of " + pages,
    357,
    808,
    200,
    10,
    muted,
    false,
    true,
  );
}
export async function renderMonthlyPdf(summary) {
  const { year, month, expensesByCategory } = summary;

  const period = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(
    "en-US",
    {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    },
  );

  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    autoFirstPage: false,

    info: {
      Title: "Monthly financial report | " + period,
    },
  });

  const pages = Math.max(1, Math.ceil(expensesByCategory.length / perPage));

  for (let page = 1; page <= pages; page++) {
    const start = (page - 1) * perPage;

    const rows = expensesByCategory.slice(start, start + perPage);

    doc.addPage();

    drawHeader(doc, period);

    drawSummaryCards(doc, summary);

    const nextY = drawCategoryTable(doc, rows, summary);

    if (page === pages) {
      drawFinancialInsight(doc, nextY, summary);
    }

    drawFooter(doc, period, page, pages);
  }

  doc.end();

  return buffer(doc);
}
