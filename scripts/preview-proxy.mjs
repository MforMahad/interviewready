import { createServer, request } from "node:http";
import { isIP } from "node:net";
const routes = new Set([
  "/api/start",
  "/api/answer",
  "/api/finish",
  "/api/track",
]);
const port = Number(process.env.PREVIEW_PROXY_PORT || 3002);
const originPort = Number(process.env.PREVIEW_ORIGIN_PORT || 3001);
const server = createServer((req, res) => {
  const started = performance.now();
  const path = (req.url || "/").split("?")[0];
  const safePath = routes.has(path) ? path : "page";
  const connecting = req.headers["cf-connecting-ip"];
  const ip =
    typeof connecting === "string" && isIP(connecting)
      ? connecting
      : "127.0.0.1";
  const upstream = request(
    {
      hostname: "127.0.0.1",
      port: originPort,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        host: `127.0.0.1:${originPort}`,
        "x-forwarded-host": req.headers.host || "localhost",
        "x-forwarded-proto": "https",
        "x-forwarded-for": ip,
      },
    },
    (response) => {
      res.writeHead(response.statusCode || 502, response.headers);
      response.pipe(res);
      response.on("error", () => res.destroy());
    },
  );
  upstream.on("error", () => {
    if (res.writableEnded || res.destroyed) return;
    if (!res.headersSent)
      res.writeHead(502, { "content-type": "application/json" });
    res.end('{"error":"preview_unavailable"}');
  });
  req.on("aborted", () => upstream.destroy());
  res.on("close", () => {
    if (!res.writableFinished) upstream.destroy();
  });
  req.pipe(upstream);
  res.on("finish", () => {
    if (routes.has(path))
      console.log(
        JSON.stringify({
          time: new Date().toISOString(),
          method: ["GET", "POST"].includes(req.method) ? req.method : "OTHER",
          path: safePath,
          status: res.statusCode,
          durationMs: Math.round(performance.now() - started),
        }),
      );
  });
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    JSON.stringify({
      event: "preview_monitor_ready",
      time: new Date().toISOString(),
    }),
  ),
);
