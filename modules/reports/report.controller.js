import { pipeline } from "node:stream/promises";

import * as service from "./report.service.js";

function missing(res) {
  return res.status(404).json({
    status: "fail",
    message: "Report not found",
  });
}

export async function listReports(req, res) {
  const { page = "1", limit = "20" } = req.query;

  const userId = req.user.id;

  const data = await service.getUserReports(
    userId,
    Number(page),
    Number(limit),
  );

  res.status(200).json({
    status: "success",
    data,
  });
}

export async function getReport(req, res) {
  const userId = req.user.id;
  const reportId = req.params.id;

  const report = await service.getReportById(userId, reportId);

  if (!report) {
    return missing(res);
  }

  res.status(200).json({
    status: "success",
    data: {
      report,
    },
  });
}

export async function downloadReport(req, res) {
  const userId = req.user.id;
  const reportId = req.params.id;

  const file = await service.getReportDownload(userId, reportId);

  if (!file) {
    return missing(res);
  }

  if (file.unavailable) {
    return res.status(503).json({
      status: "error",
      message: "PDF unavailable",
    });
  }

  try {
    res.attachment(file.filename);

    res.type("application/pdf");

    res.set("Content-Length", String(file.size));

    res.set("X-Content-Type-Options", "nosniff");

    if (req.method === "HEAD") {
      return res.end();
    }

    await pipeline(file.stream, res);
  } catch (error) {
    if (!res.destroyed && !res.headersSent) {
      throw error;
    }

    if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") {
      console.error("[REPORT] Stream failed", reportId, error.code);
    }

    if (!res.destroyed) {
      res.destroy();
    }
  } finally {
    file.stream.destroy();
  }
}
