import http from "node:http";

const server = http.createServer((req, res) => {
  if (
    req.method !== "POST" ||
    req.url !== "/webhooks/resend"
  ) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const headers = {
    "content-type": "application/json",
  };

  for (const name of [
    "svix-id",
    "svix-timestamp",
    "svix-signature",
  ]) {
    if (req.headers[name]) {
      headers[name] = req.headers[name];
    }
  }

  const proxy = http.request(
    {
      hostname: "127.0.0.1",
      port: 3000,
      path: "/webhooks/resend",
      method: "POST",
      headers,
    },
    (response) => {
      res.writeHead(response.statusCode);
      response.pipe(res);
    },
  );

  proxy.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(502);
    }

    res.end();
  });

  req.on("aborted", () => proxy.destroy());

  req.pipe(proxy);
});

server.listen(3001, "127.0.0.1", () => {
  console.log("Webhook proxy running on port 3001");
});