import express from "express";
import corsMiddleware from "./middlewares/cors.js";
import { authRouter } from "./modules/auth/index.js";
import { categoriesRouter } from "./modules/categories/index.js";
import { transactionsRouter } from "./modules/transactions/index.js";
import { notificationsRouter } from "./modules/notifications/index.js";
import { reportsRouter } from "./modules/reports/index.js";
import helmet from "helmet";
import protect from "./middlewares/auth.js";
import { notFound, errorHandler } from "./controllers/errors.js";
import { apiLimiter } from "./middlewares/rateLimiter.js";
import swaggerUi from "swagger-ui-express";
import { swaggerDocument } from "./config/swagger.js";
import { recordDelivery } from "./modules/email/email.repository.js";
import { createEmailRouter } from "./modules/email/email.routes.js";

import "dotenv/config";
const app = express();
app.disable("x-powered-by");
const defaultHelmet = helmet();

const docsHelmet = helmet({
  contentSecurityPolicy: false,
});
app.use((req, res, next) => {
  const isDocs = req.path === "/api-docs" || req.path.startsWith("/api-docs/");
  return (isDocs ? docsHelmet : defaultHelmet)(req, res, next);
});
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));
app.use(corsMiddleware);
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "success",
    message: "API is running",
  });
});
if (process.env.NODE_ENV !== "test") {
  app.use(apiLimiter);
}
app.use("/webhooks", createEmailRouter(recordDelivery));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use("/auth", authRouter);
app.use("/categories", protect, categoriesRouter);
app.use("/transactions", protect, transactionsRouter);
app.use("/notifications", protect, notificationsRouter);
app.use("/reports", protect, reportsRouter);
app.use(notFound);
app.use(errorHandler);
export default app;
