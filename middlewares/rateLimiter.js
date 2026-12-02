import { rateLimit } from "express-rate-limit";
function createRateLimiter({ limit, message, windowMs = 15 * 60 * 1000 }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      status: "fail",
      message,
    },
  });
}
export const authLimiter = createRateLimiter({
  limit: 5,
  message: "Too many requests. Please try again later.",
});
export const apiLimiter = createRateLimiter({
  limit: 100,
  message: "API rate limit exceeded. Please try again later.",
});
