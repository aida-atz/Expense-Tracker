import express from "express";
import { Webhook } from "svix";

export function createEmailRouter(
  recordDelivery,
  secret = process.env.RESEND_WEBHOOK_SECRET,
) {
  const router = express.Router();

  const verifier = secret ? new Webhook(secret) : null;

  router.post(
    "/resend",

    express.raw({
      type: "application/json",
      limit: "256kb",
    }),

    async (req, res) => {
      if (!verifier || !Buffer.isBuffer(req.body)) {
        return res.sendStatus(503);
      }

      let event;

      try {
        const raw = req.body.toString("utf8");

        await verifier.verify(raw, {
          "svix-id": req.get("svix-id"),

          "svix-timestamp": req.get("svix-timestamp"),

          "svix-signature": req.get("svix-signature"),
        });

        event = JSON.parse(raw);
      } catch {
        return res.sendStatus(400);
      }

      if (!["email.delivered", "email.bounced"].includes(event?.type)) {
        return res.sendStatus(200);
      }

      const id = event.data?.email_id;

      if (typeof id !== "string" || !id.trim() || id.length > 255) {
        return res.sendStatus(400);
      }

      try {
        const status = event.type === "email.bounced" ? "BOUNCED" : "DELIVERED";

        const outcome = await recordDelivery(id, status);

        return res.sendStatus(outcome === "retry" ? 503 : 200);
      } catch {
        console.error("[RESEND] Database update failed");

        return res.sendStatus(503);
      }
    },
  );

  return router;
}
