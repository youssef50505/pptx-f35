"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");

// The server needs dist/. Build it first if this file runs on its own, so the
// two test files never depend on each other's timing.
test.before(() => {
  if (!fs.existsSync(path.join(ROOT, "dist/index.html"))) {
    execFileSync(process.execPath, ["build.mjs"], { cwd: ROOT, stdio: "pipe" });
  }
});
const MODEL_BYTES = 30674732;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function startServer() {
  const port = await freePort();
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not start: ${log}`)), 10000);
    child.stdout.on("data", (chunk) => {
      log += chunk.toString();
      if (log.includes("Serving")) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.stderr.on("data", (chunk) => {
      log += chunk.toString();
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited with ${code}: ${log}`));
    });
  });
  return { port, stop: () => child.kill("SIGTERM") };
}

// Headers only: never pull 29 MiB into the test process.
function head(port, target, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method: "HEAD", path: target, headers }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers }));
    });
    req.on("error", reject);
    req.end();
  });
}

function get(port, target, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method: "GET", path: target, headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end();
  });
}

test("the production server", async (t) => {
  const server = await startServer();
  t.after(server.stop);

  await t.test("answers the health probe", async () => {
    const res = await get(server.port, "/healthz");
    assert.strictEqual(res.status, 200);
    assert.strictEqual(JSON.parse(res.body.toString()).status, "ok");
  });

  await t.test("serves the briefing page with an ETag", async () => {
    const res = await get(server.port, "/");
    assert.strictEqual(res.status, 200);
    assert.match(res.headers["content-type"], /text\/html/);
    assert.ok(res.headers.etag);
    const body = res.body.toString();
    assert.ok(body.includes("F-35 Lightning II"));
    assert.ok(body.includes('src="assets/model-viewer.js"'));
  });

  await t.test("revalidates with If-None-Match", async () => {
    const first = await get(server.port, "/");
    const again = await get(server.port, "/", { "if-none-match": first.headers.etag });
    assert.strictEqual(again.status, 304);
  });

  await t.test("sends the model as model/gltf-binary with long-lived caching", async () => {
    const res = await head(server.port, "/f-35a_lightning_ii.glb");
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers["content-type"], "model/gltf-binary");
    assert.strictEqual(Number(res.headers["content-length"]), MODEL_BYTES);
    assert.match(res.headers["cache-control"], /immutable/);
  });

  await t.test("compresses the model when the client accepts gzip", async () => {
    const res = await head(server.port, "/f-35a_lightning_ii.glb", { "accept-encoding": "gzip" });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers["content-encoding"], "gzip");
    assert.strictEqual(res.headers.vary, "Accept-Encoding");
    // Streamed compression cannot promise a length; chunked is the correct answer.
    assert.strictEqual(res.headers["content-length"], undefined);
  });

  await t.test("serves the bundled viewer and font with immutable caching", async () => {
    for (const [target, type] of [
      ["/assets/model-viewer.js", /javascript/],
      ["/assets/app.js", /javascript/],
      ["/assets/style.css", /text\/css/],
      ["/fonts/inter-latin.woff2", /font\/woff2/],
    ]) {
      const res = await head(server.port, target);
      assert.strictEqual(res.status, 200, `${target} returned ${res.status}`);
      assert.match(res.headers["content-type"], type);
      assert.match(res.headers["cache-control"], /immutable/);
    }
  });

  await t.test("rejects unknown paths and non-read methods", async () => {
    const missing = await get(server.port, "/nope.glb");
    assert.strictEqual(missing.status, 404);
    const post = await new Promise((resolve, reject) => {
      const req = http.request(
        { host: "127.0.0.1", port: server.port, method: "POST", path: "/" },
        (res) => {
          res.resume();
          res.on("end", () => resolve({ status: res.statusCode, headers: res.headers }));
        }
      );
      req.on("error", reject);
      req.end();
    });
    assert.strictEqual(post.status, 405);
    assert.strictEqual(post.headers.allow, "GET, HEAD");
  });
});
