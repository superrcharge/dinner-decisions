// Runs the app on this computer against the REAL Kroger family of stores,
// so a real shopper can sign in and see a list land in their real cart
// before anything is deployed.
//
//   mise run store-demo -- --keys "<path to kroger.env>"
//   mise run store-demo -- --keys "<path to kroger.env>" --walmart "<folder with the Walmart key>"
//
// then open http://127.0.0.1:5180/index.html?emu=1
//
// Families, votes and lists are still the local emulators' throwaway data.
// Only the store is real: store lookups, product searches, the sign-in page
// and the cart. It spends a little of the app's daily Kroger allowance.
// With --walmart the real Walmart is on too, which needs no shopper sign-in.
//
// The keys file holds two lines, KROGER_CLIENT_ID=... and
// KROGER_CLIENT_SECRET=..., and stays outside the repository (admin/ is
// git-excluded). This script never prints them.
//
// How it differs from a test run, and why two files are swapped while it runs:
//   functions/.secret.local  gets the real app keys (git-ignored)
//   functions/.env.local     stops pointing at the pretend Kroger, turns
//                            Walmart off unless --walmart is given (then it
//                            points at the real one), and sends the sign-in back to
//                            http://localhost:3000/callback, the address
//                            registered on the Kroger developer app
// A small forwarder on port 3000 hands that address to the emulator's
// storeCallback, as Firebase Hosting does for the live address. Both files
// are put back when this stops: Ctrl+C, or open http://localhost:3000/stop.

import { createServer } from "node:http";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";

const SECRET_FILE = "functions/.secret.local";
const ENV_FILE = "functions/.env.local";
const PROJECT = "demo-dinner-decisions";
const CALLBACK = `http://127.0.0.1:5001/${PROJECT}/us-central1/storeCallback`;
const APP = "http://127.0.0.1:5180/index.html?emu=1";

const args = process.argv.slice(2);
const keysFile = args.includes("--keys") ? args[args.indexOf("--keys") + 1] : "admin/kroger.env";
if (!fs.existsSync("functions/index.js")) fail("Run this from the repo root.");
if (!keysFile || !fs.existsSync(keysFile)) fail(`Keys file not found: ${keysFile}\nPass it with --keys "<path to kroger.env>".`);

// --walmart "<folder>" turns the real Walmart on beside Kroger. The folder
// holds prod-consumer-id.txt and private_key.pem and stays outside the
// repository; neither is printed. Without it Walmart is off.
const walmartDir = args.includes("--walmart") ? args[args.indexOf("--walmart") + 1] : "";
const walmart = { on: false, consumerId: "off", privateKey: "off" };
if (walmartDir) {
  const idFile = `${walmartDir}/prod-consumer-id.txt`;
  const keyFile = `${walmartDir}/private_key.pem`;
  if (!fs.existsSync(idFile) || !fs.existsSync(keyFile)) fail(`The Walmart folder needs prod-consumer-id.txt and private_key.pem: ${walmartDir}`);
  walmart.on = true;
  walmart.consumerId = fs.readFileSync(idFile, "utf8").trim();
  // One line, its line breaks written out as "\n"; functions/walmart.js puts them back.
  walmart.privateKey = fs.readFileSync(keyFile, "utf8").trim().split(/\r?\n/).join("\\n");
}

const keys = {};
for (const raw of fs.readFileSync(keysFile, "utf8").split(/\r?\n/)) {
  const line = raw.trim();
  const eq = line.indexOf("=");
  if (!line || line.startsWith("#") || eq < 1) continue;
  keys[line.slice(0, eq).trim()] = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
}
if (!keys.KROGER_CLIENT_ID || !keys.KROGER_CLIENT_SECRET) fail("The keys file needs KROGER_CLIENT_ID and KROGER_CLIENT_SECRET.");

function fail(text) {
  console.error(text);
  process.exit(2);
}

const before = {
  secret: fs.existsSync(SECRET_FILE) ? fs.readFileSync(SECRET_FILE) : null,
  env: fs.readFileSync(ENV_FILE)
};
let restored = false;
function restore() {
  if (restored) return;
  restored = true;
  fs.writeFileSync(ENV_FILE, before.env);
  if (before.secret) fs.writeFileSync(SECRET_FILE, before.secret);
  else fs.rmSync(SECRET_FILE, { force: true });
}

fs.writeFileSync(SECRET_FILE,
  `KROGER_CLIENT_ID=${keys.KROGER_CLIENT_ID}\n` +
  `KROGER_CLIENT_SECRET=${keys.KROGER_CLIENT_SECRET}\n` +
  // A fresh lock for this run's tokens; they are gone when the emulator stops.
  `KROGER_TOKEN_KEY=${crypto.randomBytes(32).toString("base64")}\n` +
  // With Walmart off its secrets only need to exist.
  `WALMART_CONSUMER_ID=${walmart.consumerId}\nWALMART_PRIVATE_KEY=${walmart.privateKey}\n`);
fs.writeFileSync(ENV_FILE,
  "# Written by scripts/store-demo.mjs for a run against the real Kroger; it is\n" +
  "# put back when that run stops. If you are reading this and no demo is\n" +
  "# running, restore this file: git checkout -- functions/.env.local\n" +
  // Every setting is spelled out: the emulator stops to ask for any it is
  // not given, and nobody is there to answer.
  "KROGER_BASE=https://api.kroger.com\n" +
  "KROGER_REDIRECT=http://localhost:3000/callback\n" +
  `APP_URL=${APP}\n` +
  `STORE_PROVIDERS=${walmart.on ? "kroger,walmart" : "kroger"}\n` +
  "WALMART_BASE=https://developer.api.walmart.com\n" +
  "WALMART_KEY_VERSION=1\n" +
  // No phone is reached from a demo: what would be sent is written down.
  "PUSH_SINK=log\n");

const children = [];
function run(command, commandArgs) {
  // One command line for the shell, so npx resolves on Windows too.
  const child = spawn([command, ...commandArgs].join(" "), { stdio: ["ignore", "inherit", "inherit"], shell: true });
  children.push(child);
  return child;
}

// Kroger sends the shopper back to localhost:3000/callback; pass it on to
// the function, query and all. /stop ends the demo from this computer, for
// when it was started somewhere Ctrl+C cannot reach. Nothing else is answered.
const forward = (req, res) => {
  const url = new URL(req.url, "http://localhost:3000");
  if (url.pathname === "/stop") {
    res.writeHead(200, { "Content-Type": "text/plain" }).end("Stopping the store demo.");
    stop(0);
    return;
  }
  if (url.pathname !== "/callback") {
    res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
    return;
  }
  res.writeHead(302, { Location: CALLBACK + url.search, "Cache-Control": "no-store" }).end();
};
const forwarders = ["127.0.0.1", "::1"].map((host) => {
  const s = createServer(forward);
  s.on("error", (e) => {
    if (host === "127.0.0.1") {
      console.error(e.code === "EADDRINUSE" ? "Port 3000 is busy on this computer; close whatever uses it and run again." : e.message);
      stop(1);
    }
  });
  s.listen(3000, host);
  return s;
});

function stop(code = 0) {
  for (const s of forwarders) s.close();
  for (const c of children) {
    if (c.exitCode != null) continue;
    // The emulators are a tree of processes; take the whole tree down.
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else c.kill("SIGINT");
  }
  restore();
  setTimeout(() => process.exit(code), 1500);
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
process.on("exit", restore);

run("node", ["tests/serve.mjs", "5180"]);
const emulators = run("npx", ["firebase", "emulators:start", "--only", "auth,firestore,functions", "--project", PROJECT]);
emulators.on("exit", (code) => stop(code || 0));

console.log(`\nStore demo: real Kroger family of stores, throwaway families.\nWhen the emulators say they are ready, open ${APP}\nCtrl+C stops it and puts the test settings back.\n`);
