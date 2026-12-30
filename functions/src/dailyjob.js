"use strict";
// Daily report, step 5: THE DAILY JOB. It runs every morning at 08:00 Israel time (index.js connects it to Cloud Scheduler) and does, in this order:
//   1. read the settings (Firestore config/report: { to, from?, dryRun?, alertUsd? })
//   2. work out "yesterday" (the Israel day before today) and stop if the report for that day was already SENT (a retry never sends a second email)
//   3. read the usage and the problem records (windowStart(day) .. day), look up the names of the people in the problems (Firebase Authentication)
//   4. build the report (digest.js), draw the email (email.js)
//   5. send it, or only check it (a "dry run"); write a note about it (reportRuns/{day})
//   6. after a real send: remove problem records older than 45 days
// Everything it touches is HANDED to it, so the tests use a fake database, fake names and a fake mailer:
//   runDailyReport({ now, db, lookUpPeople, mailerFor, log }, { sendTime })
// ONLY an explicit  dryRun: false  in the settings really sends. Without it the whole email is built and checked but nothing is sent (the safe way round).
// The log holds numbers and words only: never an address, a name, an id or a password.

const { dayOf, getLimits } = require("./engine");
const { previousDay, windowStart, shiftDay } = require("./report");
const { buildReport, uidsToLookUp } = require("./digest");
const { renderEmail } = require("./email");
const { isAddress } = require("./mailer");

const KEEP_DAYS = 45;   // problem records older than this are removed

// The settings, checked. The messages point at the document, and never repeat what was typed.
function settingsFrom(config) {
  const to = config && typeof config.to === "string" ? config.to.trim() : "";
  if (!isAddress(to)) throw new Error("config/report: 'to' is missing or is not an email address (type it in the Firebase console: Firestore, collection config, document report)");
  let from = to;
  if (config.from !== undefined && config.from !== null && config.from !== "") {
    if (typeof config.from !== "string" || !isAddress(config.from.trim())) throw new Error("config/report: 'from' is not an email address");
    from = config.from.trim();
  }
  const alert = config.alertUsd;
  return { to, from, dryRun: config.dryRun !== false, alertUsd: typeof alert === "number" && Number.isFinite(alert) && alert >= 0 ? alert : 0.5 };
}

// { uid: { email } | { deleted: true } } from Firebase Authentication (auth = admin getAuth()). It asks for at most 100 people at a time.
async function peopleFromAuth(auth, uids) {
  const people = {};
  for (let i = 0; i < uids.length; i += 100) {
    const r = await auth.getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
    for (const u of r.users || []) people[u.uid] = { email: typeof u.email === "string" ? u.email : "" };
    for (const n of r.notFound || []) people[n.uid] = { deleted: true };
  }
  return people;
}

async function runDailyReport(deps, opts) {
  const sendTime = (opts && opts.sendTime) || "08:00";
  const cfg = settingsFrom(await deps.db.getReportConfig());
  const day = previousDay(dayOf(deps.now()));

  const prior = await deps.db.getReportRun(day);
  if (prior && prior.status === "sent") {
    deps.log("daily report", JSON.stringify({ day, status: "already-sent" }));
    return { day, status: "already-sent" };
  }

  const from = windowStart(day);
  const usage = await deps.db.usageBetween(from, day);
  const incidents = await deps.db.incidentsBetween(from, day);
  let people = {};
  const uids = uidsToLookUp(day, incidents);
  if (uids.length) {
    try { people = await deps.lookUpPeople(uids); }
    catch (e) { deps.log("daily report: could not look up the names"); }   // the report goes on, with "Unknown user"; the error's own text is not logged
  }
  const limits = await getLimits(deps.db);

  const model = buildReport({ day, usage, incidents, people, limits, levelUsd: cfg.alertUsd });
  const email = renderEmail(model, { sendTime });
  const message = { to: cfg.to, subject: email.subject, html: email.html, text: email.text };
  const mailer = deps.mailerFor({ user: cfg.from });
  const status = cfg.dryRun ? "dry-run" : "sent";
  if (cfg.dryRun) await mailer.dryRun(message); else await mailer.send(message);   // a failed send throws: the scheduler tries again and the log shows it

  const errors = model.tiles.errors.n, summary = { day, status, errors, rows: model.rows.length, htmlBytes: Buffer.byteLength(email.html) };
  try { await deps.db.putReportRun(day, { status, at: deps.now(), errors, subject: email.subject }); }
  catch (e) { deps.log("daily report: could not save the run note"); }   // the email WAS sent: the job must not fail now, a retry would send it again
  if (!cfg.dryRun) {
    try { await deps.db.deleteIncidentsBefore(shiftDay(day, -KEEP_DAYS)); }
    catch (e) { deps.log("daily report: could not remove old problem records"); }
  }
  deps.log("daily report", JSON.stringify(summary));
  return { ...summary, subject: email.subject };
}

module.exports = { runDailyReport, peopleFromAuth, settingsFrom, KEEP_DAYS };
