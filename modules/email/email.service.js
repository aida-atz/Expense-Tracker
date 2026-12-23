export async function sendEmail(
  { to, subject, text, html, attachments = [], key },
  { request = fetch, env = process.env } = {},
) {
  const { EMAIL_MODE, EMAIL_FROM, RESEND_API_KEY } = env;

  if (EMAIL_MODE !== "resend" || !EMAIL_FROM || !RESEND_API_KEY) {
    throw new Error("Email delivery is disabled or not configured");
  }

  if (!to || !subject || !text || !key) {
    throw new Error("Missing required email fields");
  }

  const response = await request("https://api.resend.com/emails", {
    method: "POST",

    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,

      "Content-Type": "application/json",

      "Idempotency-Key": key,
    },

    body: JSON.stringify({
      from: EMAIL_FROM,

      to: [to],

      subject,

      text,

      html,

      attachments: attachments.map(({ filename, content }) => {
        if (!Buffer.isBuffer(content)) {
          throw new TypeError("Expected a Buffer");
        }

        return {
          filename,

          content: content.toString("base64"),
        };
      }),
    }),

    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const error = new Error(`Resend HTTP ${response.status}`);

    error.status = response.status;

    throw error;
  }

  const { id } = await response.json();

  if (!id) {
    throw new Error("Missing email ID");
  }

  return {
    messageId: id,
  };
}
