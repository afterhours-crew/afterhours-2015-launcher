#!/usr/bin/env node
// A releases host on this PC, for watching updates happen without GitHub:
// serves a folder over plain http on 127.0.0.1, throttled like a remote
// host (a delay before each answer, then a fixed number of bytes a second).
//
//   node scripts/dev/update-host.mjs --dir <folder> [--port 8787]
//                                    [--rate 2mb] [--delay 400]
//
// The folder holds what the launcher fetches, at the paths it asks for:
// a component's releases address (games/games.json; for example
// <folder>/racer/releases/latest, a GitHub-style release description whose
// assets name their own download addresses) and the launcher's latest.json
// with its bundle. A file without an extension is served as JSON when it
// starts with `{`, else as HTML. Only GET and HEAD; nothing is written.
import { createReadStream, statSync } from "node:fs";
import { open } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    dir: { type: "string" },
    port: { type: "string", default: "8787" },
    rate: { type: "string", default: "2mb" },
    delay: { type: "string", default: "400" },
  },
});
if (!values.dir) {
  console.error("Usage: update-host.mjs --dir <folder> [--port 8787] [--rate 2mb] [--delay 400]");
  process.exit(2);
}
const root = resolve(values.dir);
const port = Number(values.port);
const delayMs = Number(values.delay);

/** "2mb", "512kb" or a number of bytes, a second. */
function bytesPerSecond(text) {
  const found = /^(\d+(?:\.\d+)?)\s*(b|kb|mb)?$/i.exec(text.trim());
  if (!found) throw new Error(`--rate ${text}: use a size such as 2mb or 512kb.`);
  const unit = { b: 1, kb: 1024, mb: 1024 * 1024 }[(found[2] ?? "b").toLowerCase()];
  return Math.max(1, Math.round(Number(found[1]) * unit));
}
const rate = bytesPerSecond(values.rate);

const TYPES = {
  ".json": "application/json",
  ".html": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".minisig": "text/plain; charset=utf-8",
  ".sig": "text/plain; charset=utf-8",
  ".zip": "application/zip",
  ".gz": "application/gzip",
};

async function contentType(path) {
  const known = TYPES[extname(path).toLowerCase()];
  if (known) return known;
  if (extname(path) !== "") return "application/octet-stream";
  const file = await open(path, "r");
  try {
    const { buffer } = await file.read(Buffer.alloc(1), 0, 1, 0);
    return buffer[0] === 0x7b ? "application/json" : "text/html; charset=utf-8";
  } finally {
    await file.close();
  }
}

/** The file a request names, never one outside the folder. */
function fileFor(url) {
  let path;
  try {
    path = decodeURIComponent(new URL(url, "http://127.0.0.1").pathname);
  } catch {
    return null;
  }
  const full = resolve(root, `.${path}`);
  if (full !== root && !full.startsWith(root + sep)) return null;
  try {
    return statSync(full).isFile() ? full : null;
  } catch {
    return null;
  }
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;

const server = createServer(async (request, response) => {
  const started = Date.now();
  const path = fileFor(request.url ?? "/");
  const log = (status, extra = "") =>
    console.log(
      `${new Date().toISOString().slice(11, 19)} ${request.method} ${request.url} ${status}${extra} (${((Date.now() - started) / 1000).toFixed(1)} s)`,
    );
  await sleep(delayMs);
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return log(405);
  }
  if (!path) {
    response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found\n");
    return log(404);
  }
  const size = statSync(path).size;
  response.writeHead(200, {
    "Content-Type": await contentType(path),
    "Content-Length": size,
    "Cache-Control": "no-store",
  });
  if (request.method === "HEAD") {
    response.end();
    return log(200, " head");
  }
  // At most `rate` bytes a second: one slice every tick.
  const tick = 100;
  const slice = Math.max(1, Math.floor((rate * tick) / 1000));
  const stream = createReadStream(path, { highWaterMark: slice });
  let sent = 0;
  // A reader that goes away stops the file too.
  response.on("close", () => stream.destroy());
  try {
    for await (const chunk of stream) {
      if (response.destroyed) break;
      if (!response.write(chunk)) await new Promise((done) => response.once("drain", done));
      sent += chunk.length;
      if (sent < size) await sleep(tick);
    }
    response.end();
    log(200, ` ${mb(sent)}`);
  } catch (e) {
    response.destroy();
    log("aborted", ` after ${mb(sent)}: ${e.message}`);
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(
    `Serving ${root} at http://127.0.0.1:${port}/ at ${mb(rate)}/s after ${delayMs} ms. Ctrl+C stops it.`,
  );
});
