"use strict";
// What the AI server does with one request. It never talks to Firebase or Claude directly: it gets them as `deps`
// (deps.db: the database, deps.claude: the AI, deps.now: the clock), so the tests can use fakes and no key, card or internet is needed.
//
//   handle({ uid, email, job, data }, deps)  ->  the answer, or throws AppError(code, hebrewMessage, details)
//   jobs: "word" (fill in a word), "story" (a story from a group of words), "report" (this dictionary answer is wrong)

const rules = require("./rules");
const { checkWord, checkStory } = require("./checks");
const v = require("./validate");
const inc = require("./incidents");

class AppError extends Error {
  constructor(code, message, details) { super(message); this.code = code; this.details = details || null; }
}

// What people see (Hebrew).
const MSG = {
  signIn: "צריך להתחבר כדי להשתמש ב-AI.",
  badJob: "הבקשה לא ברורה.",
  badWord: "המילה לא תקינה. אפשר להקליד מילה או ביטוי קצר באנגלית, עד 40 תווים.",
  badWords: "לסיפור אפשר לבחור 1 עד 6 מילים באנגלית.",
  badTopic: "הנושא לא תקין. עד 40 תווים: אותיות, ספרות ורווחים.",
  badNote: "ההערה צריכה להיות באורך של 1 עד 200 תווים.",
  limit: {
    words: "הגעת למגבלה היומית של מילים עם AI. אפשר שוב מחר.",
    stories: "הגעת למגבלה היומית של סיפורים. אפשר שוב מחר.",
    reports: "שלחת היום את המספר המקסימלי של בקשות. אפשר שוב מחר.",
  },
  limitAll: "השירות הגיע היום למגבלה של כולם יחד. אפשר שוב מחר.",
  failed: "לא הצלחנו להכין תשובה טובה. אפשר לנסות שוב.",
  noEntry: "המילה הזו עוד לא במילון.",
  alreadySent: "כבר שלחת בקשה על המילה הזו. היא תיבדק.",
};

// The day (and so the daily limits) changes at midnight, Israel time.
const dayOf = (date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(date);

// The limits: the defaults in rules.js, overridden by the whole numbers in the settings record config/limits (edited in the Firebase console).
async function getLimits(db) {
  const L = { ...rules.DEFAULT_LIMITS };
  let cfg = null;
  try { cfg = await db.getLimits(); } catch (e) { /* no settings record, or it cannot be read: use the defaults */ }
  if (cfg && typeof cfg === "object") for (const k of Object.keys(L)) if (Number.isInteger(cfg[k]) && cfg[k] >= 0) L[k] = cfg[k];
  return L;
}

// Write a problem down for the daily report (see incidents.js and db.js). Best effort: it never throws and never changes what the person sees.
// The person is only an id (never an email); the detail is a short text from our own code or from the AI's error message, never a word or a story.
async function note(kind, uid, detail, deps) {
  try {
    if (!deps || !deps.db || typeof deps.db.addIncident !== "function") return;
    await deps.db.addIncident({ day: dayOf(deps.now()), kind, uid: uid || null, detail: inc.cut(detail, 150), at: deps.now() });
  } catch (e) { /* best effort */ }
}
// Something nobody planned for broke inside the server (index.js calls this from its last-resort handler).
async function noteUnexpected(req, deps, e) {
  await note("unexpected", req && req.uid, inc.cut(e && typeof e === "object" && e.message !== undefined ? e.message : e, 100), deps);
}

// Count one use (a press that really costs something) BEFORE the work, atomically, so quick double presses cannot pass the limit.
async function reserve(kind, uid, day, deps) {
  const L = await getLimits(deps.db);
  const perPerson = { words: L.wordsPerDay, stories: L.storiesPerDay, reports: L.reportsPerDay }[kind];
  const all = { words: L.allWordsPerDay, stories: L.allStoriesPerDay, reports: null }[kind];
  const r = await deps.db.reserve(kind, uid, day, perPerson, all);
  if (!r.ok) {
    await note(r.why === "all" ? "daily-limit-all" : "daily-limit", uid, kind, deps);   // the detail says which limit: words, stories or reports
    throw new AppError("limit-reached", r.why === "all" ? MSG.limitAll : MSG.limit[kind], { kind, why: r.why, limit: r.limit });
  }
  return { kind, used: r.used, limit: r.limit };
}

// Give a use back (when the failure was ours). Never throws.
async function release(kind, uid, day, deps) {
  try { await deps.db.release(kind, uid, day); } catch (e) { /* best effort */ }
}

// A saved answer, if there is a good one. Answers of an older rulebook version are ignored unless the owner locked them.
async function lookup(key, deps) {
  let e = null;
  try { e = await deps.db.getDictionary(key); } catch (x) { return null; }
  if (!e || typeof e !== "object") return null;
  if (e.locked !== true && e.rulesVersion !== rules.RULES_VERSION) return null;
  const p = rules.WordSchema.safeParse(e.answer);
  return p.success ? p.data : null;
}

// Ask the AI, check the answer in code, and ask once more (telling it what was wrong) if the check fails.
// A word is asked up to 2 times, a story up to 3 (27 December: at high effort 7 of 8 test stories passed within two tries, all 8 within three).
// A story gets a next try only if the tries so far took less than 40 s: a try at high effort takes about 12 s, and the call is stopped at 90 s,
// so a slow hour ends with the usual "try again" message (and the use given back) instead of a call that is cut off.
const TRIES = { word: 2, story: 3 };
const NO_NEW_TRY_AFTER_MS = 40000;
async function askChecked(kind, input, deps) {
  let cost = 0, wasted = 0, feedback = "";   // wasted: the part of the cost spent on tries that failed our checks
  const failedNames = [], failedChecks = [];
  const t0 = +deps.now();
  for (let attempt = 1; attempt <= TRIES[kind]; attempt++) {
    if (attempt > 1 && +deps.now() - t0 > NO_NEW_TRY_AFTER_MS) break;
    let r;
    try { r = await deps.claude[kind](input, feedback); }
    catch (x) {
      // the AI call itself broke (for example "529 Overloaded"): the tries before it already cost money and were wasted, so that cost travels with the error
      const err = x instanceof Error ? x : new Error(String(x));
      err.cost = cost; err.wasted = cost;
      throw err;
    }
    cost += r.usage.cost;
    const chk = kind === "word" ? checkWord(input, r.data) : checkStory(input.words, r.data);
    if (chk.ok) return { data: r.data, cost, wasted };
    wasted += r.usage.cost;
    for (const c of chk.checks) if (!c.pass && !failedChecks.includes(c.name)) failedChecks.push(c.name);   // the NAMES of the failed checks, for the daily report
    // for the log: the check names with their numbers; "missing: ..." is logged as a COUNT only (the words themselves hold the person's vocabulary)
    const meta = r.stop && r.usage && Number.isFinite(r.usage.output) ? `[${r.stop}, ${r.usage.output} tokens] ` : "";   // numbers and a word like end_turn: how the AI stopped, how long it wrote
    failedNames.push(meta + chk.checks.filter((c) => !c.pass).map((c) => (c.detail && !/^missing:/.test(c.detail) ? `${c.name} (${c.detail})` : /^missing:/.test(c.detail || "") ? `${c.name} (${c.detail.replace(/^missing:\s*/, "").split(",").length} of ${Array.isArray(input.words) ? input.words.length : "?"} words missing)` : c.name)).join("; "));
    // what the AI is told: the check and its detail (for example "Uses every group word (missing: strike)")
    feedback = chk.checks.filter((c) => !c.pass).map((c) => (c.detail ? `${c.name} (${c.detail})` : c.name)).join("; ");
  }
  // for a story: the NAMES of the checks that failed, in both tries (no words and no text of the story), so a failing story can be understood later
  if (kind === "story" && deps.log) deps.log("the story failed the checks: " + failedNames.join(" | "));
  const e = new AppError("failed", MSG.failed);
  e.cost = cost; e.wasted = wasted; e.failedChecks = failedChecks;
  throw e;
}

// What happens to the count and the cost when asking the AI went wrong, and the problem is written down for the daily report.
// kind: "words" or "stories". e: our own "failed the checks" error (it carries the names of the failed checks), or whatever the AI call threw.
async function giveUp(kind, uid, day, deps, e) {
  await release(kind, uid, day, deps);
  if (!(e instanceof AppError) && deps.log) deps.log("the AI call failed:", e && e.message);   // the message only: never the words, prompts or answers
  if (e && e.cost) { try { await deps.db.addCost(uid, day, e.cost, { kind, wasted: e.wasted === undefined ? e.cost : e.wasted }); } catch (x) { /* best effort */ } }
  if (e instanceof AppError) await note(inc.classifyChecks(kind === "words" ? "word" : "story", e.failedChecks), uid, (e.failedChecks || []).join("; "), deps);
  else await note(inc.classifyAiFailure(e), uid, inc.cut(e && e.message, 100), deps);
  return e instanceof AppError ? e : new AppError("failed", MSG.failed);
}

async function word(req, deps) {
  const key = v.cleanWord(req.data && req.data.word);
  if (!key) throw new AppError("invalid-input", MSG.badWord);
  const saved = await lookup(key, deps);
  if (saved) return { source: "dictionary", word: key, answer: saved };

  const day = dayOf(deps.now());
  const usage = await reserve("words", req.uid, day, deps);
  let res;
  try { res = await askChecked("word", key, deps); } catch (e) { throw await giveUp("words", req.uid, day, deps, e); }
  try { await deps.db.addCost(req.uid, day, res.cost, { kind: "words", wasted: res.wasted }); } catch (e) { /* best effort */ }
  try {
    await deps.db.putDictionary(key, { word: key, answer: res.data, model: rules.MODELS.word.id, rulesVersion: rules.RULES_VERSION, createdAt: deps.now() });
  } catch (e) { /* the person still gets the answer; it is just not saved this time */ }
  return { source: "ai", word: key, answer: res.data, usage };
}

async function story(req, deps) {
  const words = v.cleanWords(req.data && req.data.words);
  if (!words) throw new AppError("invalid-input", MSG.badWords);
  const topic = v.cleanTopic(req.data && req.data.topic);
  if (topic === null) throw new AppError("invalid-input", MSG.badTopic);

  const day = dayOf(deps.now());
  const usage = await reserve("stories", req.uid, day, deps);
  let res;
  try { res = await askChecked("story", { words, topic }, deps); } catch (e) { throw await giveUp("stories", req.uid, day, deps, e); }
  try { await deps.db.addCost(req.uid, day, res.cost, { kind: "stories", wasted: res.wasted }); } catch (e) { /* best effort */ }
  return { source: "ai", story: res.data, usage };
}

// "This dictionary answer is wrong": only stored. The dictionary changes only when the owner decides, in the Firebase console.
async function report(req, deps) {
  const key = v.cleanWord(req.data && req.data.word);
  if (!key) throw new AppError("invalid-input", MSG.badWord);
  const note = v.cleanNote(req.data && req.data.note);
  if (!note) throw new AppError("invalid-input", MSG.badNote);
  const entry = await deps.db.getDictionary(key);
  if (!entry) throw new AppError("not-found", MSG.noEntry);

  const day = dayOf(deps.now());
  await reserve("reports", req.uid, day, deps);
  const shown = entry.answer && typeof entry.answer.translation_he === "string" ? entry.answer.translation_he : "";
  let made;
  try {
    made = await deps.db.addSuggestion({ uid: req.uid, email: req.email || "", word: key, note, shownTranslation: shown, createdAt: deps.now() });
  } catch (e) { await release("reports", req.uid, day, deps); throw e; }
  if (made === "exists") { await release("reports", req.uid, day, deps); throw new AppError("already-sent", MSG.alreadySent); }
  return { ok: true };
}

async function handle(req, deps) {
  if (!req || !req.uid) {
    await note("no-sign-in", null, "", deps);   // written down for the daily report; nothing else happens (no count, no AI call)
    throw new AppError("unauthenticated", MSG.signIn);
  }
  if (req.job === "word") return word(req, deps);
  if (req.job === "story") return story(req, deps);
  if (req.job === "report") return report(req, deps);
  throw new AppError("invalid-input", MSG.badJob);
}

module.exports = { handle, AppError, MSG, dayOf, getLimits, noteUnexpected };
