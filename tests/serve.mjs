// A minimal static server for local testing: serves the repo root the way
// the website is served, including an ETag so the page's update check
// behaves as it does live, and the same headers Firebase Hosting sends
// (firebase.json). Dev only.
//
// The headers differ from the live site in two ways, both so the tests
// prove more, not less:
//   - the full Content Security Policy is enforced here, where the live site
//     may still only report on it (scripts/csp.mjs, POLICY_HEADER);
//   - the page may also reach, and frame, the local emulators and pretend
//     stores (127.0.0.1 and localhost, any port).
// Pages are served with plain line endings, as the site build publishes them.
//
//   node tests/serve.mjs [port]

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { createHash } from "node:crypto";
import { served, siteHeaders, POLICY_HEADER } from "../scripts/csp.mjs";

const root = resolve(process.cwd());
const port = Number(process.argv[2] || 5180);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

// Read for every request, so a change to firebase.json shows without a restart.
function hostingHeaders() {
  const h = { ...siteHeaders(JSON.parse(readFileSync(join(root, "firebase.json"), "utf8"))) };
  delete h["Cache-Control"];
  const full = h[POLICY_HEADER];
  delete h[POLICY_HEADER];
  if (full) {
    const local = "http://127.0.0.1:* http://localhost:* ws://127.0.0.1:* ws://localhost:*";
    // The emulators' sign-in frame too: live, that frame is firebaseapp.com.
    const policy = full
      .replace(/(^|;\s*)connect-src ([^;]*)/, "$1connect-src $2 " + local)
      .replace(/(^|;\s*)frame-src ([^;]*)/, "$1frame-src $2 http://127.0.0.1:* http://localhost:*");
    h["Content-Security-Policy"] = [h["Content-Security-Policy"], policy].filter(Boolean).join(", ");
  }
  return h;
}

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (!(await stat(file)).isFile()) throw new Error("not a file");
    let body = await readFile(file);
    if (extname(file) === ".html") body = Buffer.from(served(body.toString("utf8")), "utf8");
    res.writeHead(200, {
      ...hostingHeaders(),
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "ETag": '"' + createHash("sha1").update(body).digest("hex").slice(0, 16) + '"',
      "Cache-Control": "no-cache"
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" }).end("not found");
  }
}).listen(port, "127.0.0.1", () => console.log("serving " + root + " on http://127.0.0.1:" + port));
