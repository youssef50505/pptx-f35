"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const MODEL = "f-35a_lightning_ii.glb";

function build() {
  execFileSync(process.execPath, ["build.mjs"], { cwd: ROOT, stdio: "pipe" });
  return fs.readFileSync(path.join(DIST, "index.html"), "utf8");
}

const html = build();

test("the build keeps all eight slides and their camera orbits", () => {
  assert.strictEqual((html.match(/class="slide(?: |")/g) || []).length, 8);
  const orbits = [...html.matchAll(/data-orbit="([^"]+)"/g)];
  assert.strictEqual(orbits.length, 8);
  assert.ok(html.includes('id="slide-counter"'));
});

test("nothing is loaded from a third-party CDN any more", () => {
  const remote = html.match(/(?:src|href)="https?:\/\/[^"]+"/g);
  assert.strictEqual(remote, null, `remote assets: ${remote}`);
  assert.ok(!html.includes("ajax.googleapis.com"));
  assert.ok(!html.includes("fonts.googleapis.com"));
  assert.ok(html.includes('src="assets/model-viewer.js"'));
  assert.ok(html.includes('href="fonts/fonts.css"'));
});

test("model-viewer is bundled from the pinned package", () => {
  const bundle = fs.readFileSync(path.join(DIST, "assets/model-viewer.js"), "utf8");
  const pkg = JSON.parse(
    fs.readFileSync(path.join(ROOT, "node_modules/@google/model-viewer/package.json"), "utf8")
  );
  assert.strictEqual(pkg.version, "3.1.1", "model-viewer must stay pinned to the tested version");
  assert.ok(bundle.length > 500000, "the model-viewer bundle looks truncated");
  assert.ok(bundle.includes("model-viewer"), "the bundle does not define the element");
  assert.ok(!/from\s*["']https?:/.test(bundle), "the bundle still imports from a remote URL");
});

test("the GLB ships with the exact size the page promises to download", () => {
  const bytes = fs.statSync(path.join(DIST, MODEL)).size;
  const declared = Number((html.match(/data-bytes="(\d+)"/) || [])[1]);
  assert.strictEqual(bytes, 30674732);
  assert.strictEqual(declared, bytes, "the loading counter would report the wrong size");
});

test("the loading overlay reports real progress instead of a timer", () => {
  assert.ok(html.includes('id="loading-progress"'));
  assert.ok(html.includes('role="progressbar"'));
  assert.ok(html.includes('id="loading-bar"'));
  assert.ok(html.includes('id="loading-detail"'));
  const js = fs.readFileSync(path.join(DIST, "assets/app.js"), "utf8");
  assert.ok(js.includes("progress"), "the page never listens for download progress");
  assert.ok(js.includes("dataset.bytes"), "the counter is not driven by the real model size");
  assert.ok(js.includes("error"), "a failed model download is not handled");
});

test("the fonts are self-hosted with the full weight range", () => {
  const fontsCss = fs.readFileSync(path.join(DIST, "fonts/fonts.css"), "utf8");
  assert.ok(fs.existsSync(path.join(DIST, "fonts/inter-latin.woff2")));
  assert.match(fontsCss, /font-weight: 300 900/);
  assert.ok(fontsCss.includes("url(inter-latin.woff2)"));
});

test("the CSS and page script are minified single files", () => {
  const css = fs.readFileSync(path.join(DIST, "assets/style.css"), "utf8");
  const js = fs.readFileSync(path.join(DIST, "assets/app.js"), "utf8");
  assert.ok(css.split("\n").length <= 2);
  assert.ok(js.split("\n").length <= 2);
  assert.ok(css.length < fs.readFileSync(path.join(ROOT, "style.css"), "utf8").length);
  assert.ok(js.length < fs.readFileSync(path.join(ROOT, "script.js"), "utf8").length);
});
