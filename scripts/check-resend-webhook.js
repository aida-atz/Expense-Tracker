import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import express from "express";
import request from "supertest";

import { Webhook } from "svix";

import { createEmailRouter } from "../modules/email/email.routes.js";

const secret = "whsec_" + randomBytes(32).toString("base64");

const signer = new Webhook(secret);

const app = express();

const calls = [];

app.use(
  "/webhooks",
  createEmailRouter(async (id, status) => {
    calls.push([id, status]);

    return id === "early" ? "retry" : "updated";
  }, secret),
);

app.use(express.json());

async function post(type, id, expected, tamper = false, age = 0) {
  const body = JSON.stringify({
    type,
    data: {
      email_id: id,
    },
  });

  const time = new Date(Date.now() - age);

  const eventId = "msg_" + randomBytes(10).toString("hex");

  await request(app)
    .post("/webhooks/resend")
    .set("Content-Type", "application/json")
    .set("svix-id", eventId)
    .set("svix-timestamp", String(Math.floor(time.getTime() / 1000)))
    .set("svix-signature", signer.sign(eventId, time, body))
    .send(tamper ? body + " " : body)
    .expect(expected);
}

// Valid delivery
await post("email.delivered", "demo", 200);

// Valid bounce
await post("email.bounced", "demo", 200);

// Unsupported event
await post("email.opened", "demo", 200);

// Database retry
await post("email.delivered", "early", 503);

// Tampered payload
await post("email.delivered", "demo", 400, true);

// Expired signature
await post("email.delivered", "demo", 400, false, 3600000);

// Missing signature
await request(app).post("/webhooks/resend").send({}).expect(400);

assert.deepEqual(calls, [
  ["demo", "DELIVERED"],
  ["demo", "BOUNCED"],
  ["early", "DELIVERED"],
]);

console.log("Webhook checks passed. No database or external email used.");
