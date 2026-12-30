"use strict";
// The database (Firestore, Tel Aviv). It is given the Firestore object and its FieldValue, so the tests can give it an in-memory stand-in.
//   dictionary/{word}              one saved answer per word      { word, answer, model, rulesVersion, createdAt, locked? }
//   usage/{uid}_{day}              one person, one day            { uid, day, words, stories, reports, costUsd, wordsCostUsd, storiesCostUsd, wastedUsd }
//                                                                 (costUsd is the total; wordsCostUsd + storiesCostUsd add up to it; wastedUsd is the part spent on tries that failed our checks)
//   usageAll/{day}                 everybody together, one day    { day, words, stories }
//   incidents/{day}_{kind}_{uid}   one KIND of problem, one person, one day   { day, kind, uid, count, firstAt, lastAt, detail }
//                                  (see incidents.js; a call with no person has uid null and the name part "none"; it holds no word, no text and no email)
//   suggestions/{uid}__{word}      "this answer is wrong" requests { uid, email, word, note, shownTranslation, status, createdAt }
//   config/limits                  the limit numbers (optional; edited in the console)
//   config/report                  the daily report's settings, typed by the owner in the console: { to, from?, dryRun?, alertUsd? }
//   reportRuns/{day}               one note per report day: { day, status, at, errors, subject } (no names, no addresses)
// Nobody outside the server can read or write any of it (firestore.rules says no to everybody; the server's own access ignores the rules).

const incidents = require("./incidents");

function makeDb(firestore, FieldValue) {
  const col = (n) => firestore.collection(n);
  const hasAll = (kind) => kind !== "reports";   // reports have no everybody-together limit
  return {
    async getDictionary(key) {
      const s = await col("dictionary").doc(key).get();
      return s.exists ? s.data() : null;
    },
    async putDictionary(key, entry) {
      await col("dictionary").doc(key).set(entry);
    },
    async getLimits() {
      const s = await col("config").doc("limits").get();
      return s.exists ? s.data() : null;
    },
    // Count one use if the limits allow it. One transaction, so two quick presses cannot both pass the last free place.
    reserve(kind, uid, day, perPerson, all) {
      const mine = col("usage").doc(uid + "_" + day), everyone = col("usageAll").doc(day);
      return firestore.runTransaction(async (t) => {
        const a = await t.get(mine);
        const b = all === null ? null : await t.get(everyone);
        const used = (a.exists && a.data()[kind]) || 0;
        const usedAll = (b && b.exists && b.data()[kind]) || 0;
        if (used >= perPerson) return { ok: false, why: "person", used, limit: perPerson };
        if (all !== null && usedAll >= all) return { ok: false, why: "all", used: usedAll, limit: all };
        t.set(mine, { uid, day, [kind]: used + 1 }, { merge: true });
        if (all !== null) t.set(everyone, { day, [kind]: usedAll + 1 }, { merge: true });
        return { ok: true, used: used + 1, limit: perPerson };
      });
    },
    // Give one use back (never below zero).
    release(kind, uid, day) {
      const mine = col("usage").doc(uid + "_" + day), everyone = col("usageAll").doc(day);
      return firestore.runTransaction(async (t) => {
        const a = await t.get(mine);
        const b = hasAll(kind) ? await t.get(everyone) : null;
        const used = (a.exists && a.data()[kind]) || 0;
        if (used > 0) t.set(mine, { [kind]: used - 1 }, { merge: true });
        const usedAll = (b && b.exists && b.data()[kind]) || 0;
        if (b && usedAll > 0) t.set(everyone, { [kind]: usedAll - 1 }, { merge: true });
      });
    },
    // The estimated cost (in dollars) of the answers made for a person today. opts (all optional): kind "words" or "stories" (adds to wordsCostUsd / storiesCostUsd),
    // wasted (the part of usd spent on tries that failed our checks, added to wastedUsd). Without opts only the total moves.
    async addCost(uid, day, usd, opts) {
      const o = opts || {}, rec = { uid, day, costUsd: FieldValue.increment(usd) };
      if (o.kind === "words" || o.kind === "stories") rec[o.kind + "CostUsd"] = FieldValue.increment(usd);
      if (typeof o.wasted === "number" && o.wasted > 0) rec.wastedUsd = FieldValue.increment(o.wasted);
      await col("usage").doc(uid + "_" + day).set(rec, { merge: true });
    },
    // Write one problem down for the daily report: the first one of its kind (for that person, that day) makes a record, the next ones are counted in it.
    // One transaction, so problems at the same moment are all counted.
    async addIncident({ day, kind, uid, detail, at }) {
      const text = incidents.cut(detail, 200), ref = col("incidents").doc(incidents.docId(day, kind, uid, text));
      await firestore.runTransaction(async (t) => {
        const s = await t.get(ref);
        if (s.exists) t.set(ref, { count: (s.data().count || 0) + 1, lastAt: at, detail: text }, { merge: true });
        else t.set(ref, { day, kind, uid: uid || null, count: 1, firstAt: at, lastAt: at, detail: text });
      });
    },
    // All the problem records of the days from..to (both included), for the daily report.
    async incidentsBetween(from, to) {
      const s = await col("incidents").where("day", ">=", from).where("day", "<=", to).get();
      return s.docs.map((d) => d.data());
    },
    // Remove the problem records of the days BEFORE `day` (at most `limit` in one go, a safety limit). Gives back how many were removed.
    async deleteIncidentsBefore(day, limit) {
      const s = await col("incidents").where("day", "<", day).get(), docs = s.docs.slice(0, typeof limit === "number" ? limit : 500);
      for (const d of docs) await d.ref.delete();
      return docs.length;
    },
    // The daily report's settings (the document config/report, typed by the owner in the console): { to, from?, dryRun?, alertUsd? }, or null.
    async getReportConfig() {
      const s = await col("config").doc("report").get();
      return s.exists ? s.data() : null;
    },
    // One note per report day (reportRuns/{day}): { day, status: "sent" | "dry-run", at, errors, subject }. It stops a retry from sending a second email.
    async getReportRun(day) {
      const s = await col("reportRuns").doc(day).get();
      return s.exists ? s.data() : null;
    },
    async putReportRun(day, rec) {
      await col("reportRuns").doc(day).set({ day, ...rec });
    },
    // All the usage records of the days from..to (both included), for the daily report. Only the "usage" collection, never the words.
    async usageBetween(from, to) {
      const s = await col("usage").where("day", ">=", from).where("day", "<=", to).get();
      return s.docs.map((d) => d.data());
    },
    // One open request per person and word: "created", or "exists" when the last one is still waiting for the owner.
    addSuggestion(s) {
      const ref = col("suggestions").doc(s.uid + "__" + s.word);
      return firestore.runTransaction(async (t) => {
        const d = await t.get(ref);
        if (d.exists && d.data().status === "new") return "exists";
        t.set(ref, { ...s, status: "new" });
        return "created";
      });
    },
  };
}

module.exports = { makeDb };
