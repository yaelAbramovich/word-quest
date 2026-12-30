"use strict";
// The AI server of Word Quest: one callable function in Tel Aviv (me-west1). All the logic is in src/engine.js;
// this file only connects it to Firebase (sign-in check, database) and to Claude (the key comes from Google's Secret Manager).
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const Anthropic = require("@anthropic-ai/sdk");
const nodemailer = require("nodemailer");
const { handle, AppError, MSG, noteUnexpected } = require("./src/engine");
const { makeDb } = require("./src/db");
const { makeClaude } = require("./src/claude");
const { makeMailer } = require("./src/mailer");
const { runDailyReport, peopleFromAuth } = require("./src/dailyjob");

const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY");
const GMAIL_APP_PASSWORD = defineSecret("GMAIL_APP_PASSWORD");   // the app password of the Gmail account that sends the daily report (set by the owner in their own Terminal)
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

// The daily report: every day at 08:00 Israel time an email about YESTERDAY (see src/dailyjob.js). The address it goes to and the on/off switch for really sending
// are in the Firestore document config/report, typed by the owner in the console: { to, dryRun: false, ... }. Without "dryRun: false" it only checks and sends nothing.
// A failed run is tried again (at most twice); a run that already sent that day's email never sends a second one.
exports.dailyReport = onSchedule({
  schedule: "0 8 * * *",
  timeZone: "Asia/Jerusalem",
  region: "me-west1",
  secrets: [GMAIL_APP_PASSWORD],
  retryCount: 2,
  timeoutSeconds: 120,
  memory: "256MiB",
  maxInstances: 1,
}, async () => {
  const d = deps();
  await runDailyReport({
    now: d.now,
    db: d.db,
    log: (...a) => console.log(...a),
    lookUpPeople: (uids) => peopleFromAuth(getAuth(), uids),
    mailerFor: ({ user }) => makeMailer(nodemailer, { user, pass: GMAIL_APP_PASSWORD.value() }),
  }, { sendTime: "08:00" });
});
