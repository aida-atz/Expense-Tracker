export function monthlyReportEmail({ report, to, pdf }) {
  const { id, year, month, status } = report;

  if (
    !id ||
    status !== "READY" ||
    !Buffer.isBuffer(pdf) ||
    pdf.subarray(0, 5).toString() !== "%PDF-"
  ) {
    throw new Error("Monthly report is not ready");
  }

  const period = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(
    "en-US",
    {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    },
  );

  const formattedMonth = String(month).padStart(2, "0");

  const filename = `report-${year}-${formattedMonth}.pdf`;

  const subject = `Your ${period} financial report is ready`;

  const text =
    "Your PDF is attached. It includes your income, expenses and net balance.";

  return {
    to,

    subject,

    text: subject + "\n\n" + text,

    html: `
      <div style="
        background: #12233F;
        color: white;
        padding: 28px;
        font-family: Arial, sans-serif;
      ">
        <strong style="color: #D2F876;">
          EXPENSE TRACKER
        </strong>

        <h2>
          ${subject}
        </h2>

        <p>
          ${text}
        </p>
      </div>
    `,

    key: "monthly-report/" + id,

    attachments: [
      {
        filename,
        content: pdf,
      },
    ],
  };
}
