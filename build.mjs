#!/usr/bin/env node
/**
 * Production build: bundles model-viewer and the page script, minifies the
 * CSS, and copies the self-hosted font and the GLB model into ./dist.
 *
 * The model is 29 MiB on disk, so the table below reports its real transfer
 * size with gzip as well as its raw size. Nothing here rewrites the sources.
 */
import { build as esbuild } from 'esbuild';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'dist');

const MODEL = 'f-35a_lightning_ii.glb';
const MODEL_VIEWER = path.join(ROOT, 'node_modules/@google/model-viewer/dist/model-viewer.min.js');
const COPY = ['fonts', MODEL];
// Source reference -> built reference.
const REWRITE = {
  'style.css': 'assets/style.css',
  'script.js': 'assets/app.js',
  'model-viewer.js': 'assets/model-viewer.js',
};

const gzip = (buffer) => zlib.gzipSync(buffer, { level: 6 }).length;
const rows = [];

async function copyRecursive(from, to) {
  const stat = await fsp.stat(from);
  if (stat.isDirectory()) {
    await fsp.mkdir(to, { recursive: true });
    for (const entry of await fsp.readdir(from)) {
      await copyRecursive(path.join(from, entry), path.join(to, entry));
    }
  } else {
    await fsp.mkdir(path.dirname(to), { recursive: true });
    await fsp.copyFile(from, to);
  }
}

async function build() {
  await fsp.rm(OUT, { recursive: true, force: true });
  await fsp.mkdir(path.join(OUT, 'assets'), { recursive: true });

  // --- CSS ---
  const cssSource = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const css = await esbuild({
    stdin: { contents: cssSource, loader: 'css', resolveDir: ROOT },
    minify: true,
    write: false,
    target: 'es2020',
  });
  const cssCode = css.outputFiles[0].text;
  await fsp.writeFile(path.join(OUT, 'assets/style.css'), cssCode);
  rows.push(['assets/style.css', Buffer.byteLength(cssSource), Buffer.byteLength(cssCode)]);

  // --- page script ---
  const jsSource = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');
  const js = await esbuild({
    stdin: { contents: jsSource, loader: 'js', resolveDir: ROOT },
    minify: true,
    write: false,
    target: 'es2020',
  });
  const jsCode = js.outputFiles[0].text;
  await fsp.writeFile(path.join(OUT, 'assets/app.js'), jsCode);
  rows.push(['assets/app.js', Buffer.byteLength(jsSource), Buffer.byteLength(jsCode)]);

  // --- model-viewer, bundled from the pinned package instead of a CDN ---
  const viewer = await esbuild({
    entryPoints: [MODEL_VIEWER],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    write: false,
    legalComments: 'none',
  });
  const viewerCode = viewer.outputFiles[0].text;
  await fsp.writeFile(path.join(OUT, 'assets/model-viewer.js'), viewerCode);
  rows.push([
    'assets/model-viewer.js',
    fs.statSync(MODEL_VIEWER).size,
    Buffer.byteLength(viewerCode),
  ]);

  // --- HTML ---
  const source = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  let html = source;
  for (const [from, to] of Object.entries(REWRITE)) {
    html = html.split(`"${from}"`).join(`"${to}"`);
  }

  const slides = (html.match(/class="slide(?: |")/g) || []).length;
  if (slides !== 8) throw new Error(`expected 8 slides, found ${slides}`);
  const remote = html.match(/(?:src|href)="https?:\/\/[^"]+"/g);
  if (remote) throw new Error(`the page still loads remote assets: ${remote.join(', ')}`);

  await fsp.writeFile(path.join(OUT, 'index.html'), html);
  rows.push(['index.html', Buffer.byteLength(source), Buffer.byteLength(html)]);

  // --- static assets ---
  for (const entry of COPY) {
    await copyRecursive(path.join(ROOT, entry), path.join(OUT, entry));
  }

  const modelBytes = fs.statSync(path.join(OUT, MODEL)).size;
  const declared = Number((html.match(/data-bytes="(\d+)"/) || [])[1]);
  if (declared !== modelBytes) {
    throw new Error(
      `index.html declares data-bytes="${declared}" but the model is ${modelBytes} bytes; update it`
    );
  }
  const modelGzip = gzip(fs.readFileSync(path.join(OUT, MODEL)));

  console.log('file                        source      built      gzip');
  let before = 0;
  let after = 0;
  let gz = 0;
  for (const [name, src, out] of rows) {
    before += src;
    after += out;
    const bytes = gzip(fs.readFileSync(path.join(OUT, name)));
    gz += bytes;
    console.log(
      `${name.padEnd(26)} ${String(src).padStart(9)}  ${String(out).padStart(9)}  ${String(bytes).padStart(8)}`
    );
  }
  console.log(
    `${MODEL.padEnd(26)} ${String(modelBytes).padStart(9)}  ${String(modelBytes).padStart(9)}  ${String(modelGzip).padStart(8)}`
  );
  const totalBefore = before + modelBytes;
  const totalAfter = after + modelBytes;
  const totalGzip = gz + modelGzip;
  console.log(
    `\ntotal ${totalBefore} -> ${totalAfter} bytes, ${totalGzip} bytes on the wire with gzip ` +
      `(${((totalGzip / 1048576).toFixed(1))} MiB, model included)`
  );
  console.log(`build written to ${path.relative(ROOT, OUT)}/`);
}

build().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
