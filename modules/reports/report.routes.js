import express from "express";

import validateRequest from "../../middlewares/validateRequest.js";

import { reportIdValidator, reportQueryValidator } from "./report.validator.js";

import { listReports, getReport, downloadReport } from "./report.controller.js";

const router = express.Router();

router.use((req, res, next) => {
  res.set("Cache-Control", "private, no-store");

  if (!req.user?.id) {
    return res.status(401).json({
      status: "fail",
      message: "Unauthorized",
    });
  }

  next();
});

router.get("/", reportQueryValidator, validateRequest, listReports);

router.get("/:id/download", reportIdValidator, validateRequest, downloadReport);

router.get("/:id", reportIdValidator, validateRequest, getReport);

export default router;
