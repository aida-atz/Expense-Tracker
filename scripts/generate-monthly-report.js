import "dotenv/config";
import { writeFile } from "node:fs/promises";
import prisma from "../config/prisma.js";

import { generateMonthlyReport } from "../modules/reports/report.service.js";

async function testReportGeneration() {
  try {
    const email = process.argv[2] ?? "test@test.com";

    const year = Number(process.argv[3] ?? 2026);
    const month = Number(process.argv[4] ?? 11);

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (!user) {
      throw new Error("User not found");
    }

    console.log("Generating monthly report...");

    console.time("PDF generation duration");

    const { summary, pdf } = await generateMonthlyReport({
      userId: user.id,
      year,
      month,
    });

    console.timeEnd("PDF generation duration");

    if (!Buffer.isBuffer(pdf)) {
      throw new Error("Invalid PDF Buffer");
    }

    if (pdf.subarray(0, 5).toString() !== "%PDF-") {
      throw new Error("Invalid PDF signature");
    }

    const formattedMonth = String(month).padStart(2, "0");

    const filePath = `/tmp/report-${year}-${formattedMonth}.pdf`;

    await writeFile(filePath, pdf, {
      mode: 0o600,
    });

    console.log("Financial summary:", summary);

    console.log("PDF size:", (pdf.length / 1024).toFixed(2), "KB");

    console.log("PDF generated successfully");

    console.log("File path:", filePath);
  } catch (error) {
    console.error("PDF generation failed:", error);

    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

await testReportGeneration();
