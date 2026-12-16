#!/usr/bin/env node
"use strict";
// Try the AI server from your own Terminal window. Examples:
//   node scripts/try-ai.js you@example.com word quiver
//   node scripts/try-ai.js you@example.com story "daisy chain" feeble quiver --topic "the sea"
//   node scripts/try-ai.js you@example.com report quiver "the translation should be ..."
// It asks for your password (what you type is hidden), signs in the way the app does, asks the server, and prints the answer.
// The password goes only to Google's sign-in address. It is never saved and never printed.

const SITE = "https://slay-the-word.web.app";
const SIGN_IN = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword";
const SERVER = "https://me-west1-slay-the-word.cloudfunctions.net/askAI";
const USAGE = `How to use it:
  node scripts/try-ai.js EMAIL word WORD
  node scripts/try-ai.js EMAIL story WORD [WORD ...] [--topic "TOPIC"]      (1 to 6 words)
  node scripts/try-ai.js EMAIL report WORD "NOTE"`;

function parseArgs(argv) {
  const a = argv.slice();
  let topic;
  const t = a.indexOf("--topic");
  if (t >= 0) { topic = a[t + 1]; a.splice(t, 2); }
  const [email, job, ...rest] = a;
  if (!email || !email.includes("@") || !job) return { error: USAGE };
  if (job === "word" && rest.length === 1) return { email, job, data: { job, word: rest[0] } };
  if (job === "story" && rest.length >= 1) { const data = { job, words: rest }; if (topic !== undefined) data.topic = topic; return { email, job, data }; }
  if (job === "report" && rest.length === 2) return { email, job, data: { job, word: rest[0], note: rest[1] } };
  return { error: USAGE };
}

// the public web key of the project, the same one the app gets (it only identifies the project; it is not a secret)
async function getApiKey(fetchFn) {
  const r = await fetchFn(SITE + "/__/firebase/init.json");
  if (!r.ok) throw new Error("Could not read the project settings from " + SITE);
  const j = await r.json();
  if (!j.apiKey) throw new Error("The project settings have no web key.");
  return j.apiKey;
}

async function signIn(fetchFn, apiKey, email, password) {
  const r = await fetchFn(SIGN_IN + "?key=" + encodeURIComponent(apiKey), {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.idToken) throw new Error("Sign-in failed: " + ((j.error && j.error.message) || r.status));
  return j.idToken;
}

// the callable-function protocol: POST {"data": ...} with the sign-in proof; the reply is {"result": ...} or {"error": {...}}
async function callServer(fetchFn, idToken, data) {
  const r = await fetchFn(SERVER, {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + idToken },
    body: JSON.stringify({ data }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) return { ok: false, status: (j.error && j.error.status) || String(r.status), message: (j.error && j.error.message) || "" };
  return { ok: true, result: j.result };
}

function askPassword() {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) return reject(new Error("Run this in a real Terminal window: the password is typed there, and stays hidden."));
    process.stdout.write("Password (hidden): ");
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding("utf8");
    let pw = "";
    const on = (chunk) => {
      for (const c of chunk) {
        if (c === "\r" || c === "\n" || c === "\u0004") { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.off("data", on); process.stdout.write("\n"); return resolve(pw); }
        if (c === "\u0003") { process.stdout.write("\n"); process.exit(130); }
        if (c === "\u007f" || c === "\b") pw = pw.slice(0, -1); else pw += c;
      }
    };
    process.stdin.on("data", on);
  });
}

async function main(argv) {
  const p = parseArgs(argv);
  if (p.error) { console.log(p.error); process.exit(2); }
  const apiKey = await getApiKey(fetch);
  const password = await askPassword();
  const idToken = await signIn(fetch, apiKey, p.email, password);
  console.log("Signed in. Asking the server (" + p.job + ")...");
  const r = await callServer(fetch, idToken, p.data);
  if (!r.ok) { console.log("The server said no: " + r.status + (r.message ? " - " + r.message : "")); process.exit(1); }
  console.log(JSON.stringify(r.result, null, 2));
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { parseArgs, getApiKey, signIn, callServer, SIGN_IN, SERVER, SITE };
