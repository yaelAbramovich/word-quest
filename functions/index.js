"use strict";
// The AI server of Word Quest: one callable function in Tel Aviv (me-west1). All the logic is in src/engine.js;
// this file only connects it to Firebase (sign-in check, database) and to Claude (the key comes from Google's Secret Manager).
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const Anthropic = require("@anthropic-ai/sdk");
const { handle, AppError, MSG, noteUnexpected } = require("./src/engine");
const { makeDb } = require("./src/db");
const { makeClaude } = require("./src/claude");

const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY");
initializeApp();

// built on first use (at deploy time the code is only loaded, there is no key or database yet).
// `claude` is a getter: the key is read only when the AI is really used, never for a call that is refused (for example a call without a sign-in).
let db = null, claude = null;
const deps = () => ({
  now: () => new Date(),
  db: db || (db = makeDb(getFirestore(), FieldValue)),
  get claude() { return claude || (claude = makeClaude(new Anthropic({ apiKey: ANTHROPIC_API_KEY.value() }))); },
  log: (...a) => console.error(...a),
});

const CODE = {
  unauthenticated: "unauthenticated", "invalid-input": "invalid-argument", "limit-reached": "resource-exhausted",
  "not-found": "not-found", "already-sent": "already-exists", failed: "unavailable",
};

exports.askAI = onCall({
  region: "me-west1",
  secrets: [ANTHROPIC_API_KEY],
  cors: ["https://slay-the-word.web.app", "https://slay-the-word.firebaseapp.com"],
  maxInstances: 3,        // at most 3 copies at once: one more brake on cost
  timeoutSeconds: 90,
  memory: "256MiB",
}, async (request) => {
  const a = request.auth;
  const req = { uid: a && a.uid, email: a && a.token && a.token.email, job: request.data && request.data.job, data: request.data };
  // A call without a sign-in is refused first thing by handle() (it only writes a small note for the daily report; the AI key is never read).
  try {
    return await handle(req, deps());
  } catch (e) {
    if (e instanceof AppError) throw new HttpsError(CODE[e.code] || "internal", e.message, e.details || undefined);
    console.error("askAI error:", e && e.message);
    try { await noteUnexpected(req, deps(), e); } catch (x) { /* best effort: the note for the daily report must never change the answer */ }
    throw new HttpsError("internal", MSG.failed);
  }
});
