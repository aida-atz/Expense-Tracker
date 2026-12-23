import { randomUUID } from "node:crypto";

import { emailQueue } from "./email.queue.js";

import { PREVIEW, SEND } from "./email.constants.js";

export function enqueueReportEmail(
  reportId,
  { send = false, automatic = false } = {},
) {
  const live = send === true;

  let jobId;

  if (live) {
    jobId = "email-" + reportId;
  } else if (automatic) {
    jobId = "auto-preview-" + reportId;
  } else {
    jobId = "preview-" + randomUUID();
  }

  return emailQueue.add(
    live ? SEND : PREVIEW,

    {
      reportId,
    },

    {
      jobId,
    },
  );
}
