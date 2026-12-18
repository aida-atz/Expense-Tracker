import "dotenv/config";
import IORedis from "ioredis";

const redisUrl = process.env.REDIS_URL;

export function createRedisConnection({
  isWorker = false,
} = {}) {
  const connection = new IORedis(redisUrl, {
    maxRetriesPerRequest: isWorker ? null : 1,
  });

  connection.on("ready", () => {
    console.log("Redis connection is ready");
  });

  connection.on("error", (error) => {
    console.error(
      "Redis connection error:",
      error.message
    );
  });

  return connection;
}