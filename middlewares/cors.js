import cors from "cors";
import "dotenv/config";

const isProduction = process.env.NODE_ENV === "production";

const defaultOrigins = ["http://localhost:5173", "http://localhost:8081"];

const allowedOrigins = (
  process.env.CORS_ORIGINS || (isProduction ? "" : defaultOrigins.join(","))
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (isProduction && allowedOrigins.length === 0) {
  throw new Error("CORS_ORIGINS must be configured in production");
}

const corsMiddleware = cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(null, false);
  },

  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],

  allowedHeaders: ["Content-Type", "Authorization"],
});

export default corsMiddleware;
