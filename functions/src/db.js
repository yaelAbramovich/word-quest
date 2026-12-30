"use strict";
// The database (Firestore, Tel Aviv). It is given the Firestore object and its FieldValue, so the tests can give it an in-memory stand-in.
//   dictionary/{word}              one saved answer per word      { word, answer, model, rulesVersion, createdAt, locked? }
//   usage/{uid}_{day}              one person, one day            { uid, day, words, stories, reports, costUsd }
//   usageAll/{day}                 everybody together, one day    { day, words, stories }
//   suggestions/{uid}__{word}      "this answer is wrong" requests { uid, email, word, note, shownTranslation, status, createdAt }
//   config/limits                  the limit numbers (optional; edited in the console)
// Nobody outside the server can read or write any of it (firestore.rules says no to everybody; the server's own access ignores the rules).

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
    // The estimated cost (in dollars) of the answers made for a person today
    async addCost(uid, day, usd) {
      await col("usage").doc(uid + "_" + day).set({ uid, day, costUsd: FieldValue.increment(usd) }, { merge: true });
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
