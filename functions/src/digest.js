"use strict";
// Daily report, step 3: the report LOGIC. Plain code: data in, a "report model" out. No network, no database, no clock, no email.
// The email of step 4 only draws this model; the real data (usage, problem records, names) is fetched in step 5.
// The words of the report are fixed here, in plain English: what happened, why, and who. The approved look is the mock at
// https://claude.ai/artifact/1tr424K1hrHa7hZgkXdubC and its three sample days are the main test (tests/ai-digest.test.js).
//
//   buildReport({ day, usage, incidents, people, limits, levelUsd })  ->  the model
//     day        the Israel day the report is about, written like "2026-12-21"
//     usage      the usage records of the days windowStart(day)..day (db.usageBetween)
//     incidents  the problem records of the same days (db.incidentsBetween)
//     people     { uid: { email } | { deleted: true } | {} } for the people in that day's problem records (see uidsToLookUp)
//     limits     { wordsPerDay, storiesPerDay, reportsPerDay }  (only used to say "all 5 stories")
//     levelUsd   the daily cost warning level (default $0.50)
//
// The model holds display names only: never a person id, never an email address.

const inc = require("./incidents");
const { shiftDay } = require("./report");

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const num = (x) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0);
const posInt = (x) => (Number.isInteger(x) && x > 0 ? x : 0);

// ---- small helpers ----
// $0.21; $0.00 for nothing; "<$0.01" for something under half a cent (a new word costs a fraction of a cent).
function money(x) {
  const v = num(x);
  if (v === 0) return "$0.00";
  if (v < 0.005) return "<$0.01";
  return "$" + v.toFixed(2);
}

// The name shown for a person: the part of the email before the "@", at most 16 characters (15 and "…" when it is longer).
function nameFromEmail(email) {
  if (typeof email !== "string") return "";
  const at = email.indexOf("@"), local = (at >= 0 ? email.slice(0, at) : email).trim();
  if (!local) return "";
  return local.length > 16 ? local.slice(0, 15) + "…" : local;
}

function displayName(uid, people) {
  if (!uid) return "Not signed in";
  const p = people && people[uid];
  if (!p) return "Unknown user";
  if (typeof p === "object" && p.deleted === true) return "Deleted user";
  return nameFromEmail(typeof p === "string" ? p : p.email) || "No email";
}

// A time from the database: a Date, a Firestore timestamp (an object with toDate), milliseconds, or text.
function toMs(x) {
  if (x instanceof Date) return +x;
  if (typeof x === "number") return x;
  if (x && typeof x.toDate === "function") return +x.toDate();
  if (typeof x === "string") return Date.parse(x);
  return NaN;
}
const HM = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const hhmm = (ms) => HM.format(new Date(ms));
// "15:40" for one minute, "15:02 to 18:40" for a range. Israel time (winter and summer). "" when there is no usable time.
function timeRange(first, last) {
  const a = toMs(first), b = toMs(last), ok = [a, b].filter(Number.isFinite);
  if (!ok.length) return "";
  const from = hhmm(Math.min(...ok)), to = hhmm(Math.max(...ok));
  return from === to ? from : `${from} to ${to}`;
}

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], INITIAL = ["S", "M", "T", "W", "T", "F", "S"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const weekdayOf = (day) => new Date(day + "T00:00:00Z").getUTCDay();

// ---- the words of the report ----
const withTime = (text, t) => (t ? `${text}, ${t}.` : `${text}.`);

function aiErrorWords(detail, t) {
  if (/timed out|timeout/i.test(detail)) return { what: "The AI took too long to answer", why: withTime("The request timed out", t) };
  if (/connection/i.test(detail)) return { what: "The connection to the AI failed", why: withTime("The server could not reach Anthropic", t) };
  if (/(?<![0-9])(401|403)(?![0-9])|api[- ]?key|authentication|permission/i.test(detail)) return { what: "The AI key was not accepted", why: withTime("Anthropic refused our key. Check the key in Secret Manager", t) };
  if (/cut off|not valid/i.test(detail)) return { what: "The AI's answer was cut off", why: withTime("The answer was too long or broken", t) };
  if (/declined|refus/i.test(detail)) return { what: "The AI refused a request", why: withTime("Claude declined to answer", t) };
  return { what: "The AI call failed", why: withTime(`Anthropic said: ${detail || "no message"}`, t) };
}
// The first failed check (the details of a story or word problem are the names of the failed checks, joined with "; ") in plain words.
function storyPhrase(detail) {
  const first = String(detail).split(";")[0];
  if (/70 to 140 words/.test(first)) return "The story was too short or too long";
  if (/6 to 25 sentences/.test(first)) return "The story had the wrong number of sentences";
  if (/Hebrew/i.test(first)) return "The Hebrew part of the story had a problem";
  if (/English/i.test(first)) return "An English sentence was empty or not English";
  if (/sentence has 6 to 12 words|Short sentences/i.test(first)) return "The sentences were too long or too short";
  if (/Title/i.test(first)) return "The story had no title";
  return "The story broke a quality rule";
}
function wordPhrase(detail) {
  const first = String(detail).split(";")[0];
  if (/Exactly 3 sentences/.test(first)) return "A word answer did not have exactly 3 sentences";
  if (/Translation/i.test(first)) return "The Hebrew translation did not pass";
  if (/Explanation|Other meaning/i.test(first)) return "The Hebrew explanation did not pass";
  if (/Spelling/i.test(first)) return "The spelling suggestion did not make sense";
  if (/Short sentences|sentence has 6 to 12 words/i.test(first)) return "The example sentences were too long or too short";
  return "A word answer broke a quality rule";
}
// kind + detail + the time -> { what, why }
function describe(kind, detail, t, L) {
  switch (kind) {
    case "ai-busy": return { what: "The AI was too busy to answer", why: withTime("Anthropic's servers were overloaded", t) };
    case "ai-error": return aiErrorWords(detail, t);
    case "story-missing-words": return { what: "Stories came out with missing words", why: withTime("The AI left words out on every try", t) };
    case "story-bad": return { what: "Stories failed our quality checks", why: withTime(storyPhrase(detail), t) };
    case "word-bad": return { what: "Word answers failed our checks", why: withTime(wordPhrase(detail), t) };
    case "unexpected": return { what: "Unexpected server error", why: withTime("Cause not known. Details are in the Firebase log", t) };
    case "daily-limit": {
      const why = detail === "stories" ? `They used all ${L.storiesPerDay} stories for the day. This is normal.`
        : detail === "words" ? `They used all ${L.wordsPerDay} word answers for the day. This is normal.`
        : detail === "reports" ? "They sent the most requests allowed for the day. This is normal."
        : "They reached a daily limit. This is normal.";
      return { what: "Players hit the daily limit", why };
    }
    case "daily-limit-all": return { what: "Everybody's daily limit was reached", why: `The whole service reached today's limit for ${detail === "stories" ? "stories" : detail === "words" ? "word answers" : "requests"}${t ? ", " + t : ""}. New requests were refused.` };
    case "no-sign-in": return { what: "Someone used the AI without signing in", why: withTime("The call had no sign-in, so it was refused", t) };
    default: return { what: "Something unexpected happened", why: withTime("Cause not known. Details are in the Firebase log", t) };   // a kind this code does not know is never hidden
  }
}

// the order of the rows: what needs you most first (a kind this code does not know comes before all of them)
const PRIORITY = ["unexpected", "ai-error", "story-bad", "word-bad", "story-missing-words", "daily-limit-all", "ai-busy", "no-sign-in", "daily-limit"];
const prio = (kind) => PRIORITY.indexOf(kind);
const isErrorKind = (kind) => inc.isError(kind) || !inc.KINDS.includes(kind);   // an unknown kind counts as an error (cautious)

// the summary sentence: what the errors were
const ALL = {
  "ai-busy": (n) => (n === 1 ? "The AI was too busy once." : `The AI was too busy ${n} times.`),
  "ai-error": (n) => (n === 1 ? "The AI call failed once." : `The AI call failed ${n} times.`),
  "story-missing-words": (n) => `${n} ${n === 1 ? "story had" : "stories had"} missing words.`,
  "story-bad": (n) => `${n} ${n === 1 ? "story" : "stories"} failed our checks.`,
  "word-bad": (n) => `${n} ${n === 1 ? "word answer" : "word answers"} failed our checks.`,
  unexpected: (n) => `${n} unexpected server ${n === 1 ? "error" : "errors"}.`,
  other: (n) => `${n} unrecognised ${n === 1 ? "problem" : "problems"}.`,
};
const MOST = { "ai-busy": "the AI being too busy", "ai-error": "AI errors", "story-missing-words": "stories with missing words", "story-bad": "stories failing our checks", "word-bad": "word answers failing our checks", unexpected: "unexpected server errors", other: "unrecognised problems" };
function errorSentence(byKind, total) {
  if (total === 0) return "No errors.";
  const list = [...byKind].sort((a, b) => b[1] - a[1]), [topKind, topN] = list[0];
  if (list.length === 1) return ALL[topKind](topN);
  if (topN * 2 > total) return `Mostly ${MOST[topKind]}.`;
  return `${total} errors of different kinds.`;
}

// ---- the money ----
const DEFAULT_LIMITS = { wordsPerDay: 30, storiesPerDay: 5, reportsPerDay: 5 };
const hasSplit = (r) => typeof r.storiesCostUsd === "number" || typeof r.wordsCostUsd === "number";
function sumCost(rows) {
  let total = 0, stories = 0, words = 0;
  for (const r of rows) { total += num(r.costUsd); stories += num(r.storiesCostUsd); words += num(r.wordsCostUsd); }
  const unsplit = Math.max(0, total - stories - words);
  return { total, stories, words, unsplit: unsplit < 1e-9 ? 0 : unsplit };
}
const splitOf = (s) => ({ stories: money(s.stories), words: money(s.words), storiesUsd: s.stories, wordsUsd: s.words, unsplitUsd: s.unsplit, partial: s.unsplit > 0.005 });

// the ids that must be looked up (Firebase Authentication) to name the people in a day's problem records
function uidsToLookUp(day, incidents) {
  const set = new Set();
  for (const r of Array.isArray(incidents) ? incidents : []) if (r && typeof r === "object" && r.day === day && posInt(r.count) && typeof r.uid === "string" && r.uid) set.add(r.uid);
  return [...set];
}

function buildReport(input) {
  const { day, usage, incidents, people, limits, levelUsd } = input || {};
  shiftDay(day, 0);   // refuses a day that is not written like 2026-12-21
  const level = typeof levelUsd === "number" && Number.isFinite(levelUsd) && levelUsd >= 0 ? levelUsd : 0.5;
  const L = { ...DEFAULT_LIMITS };
  for (const k of Object.keys(L)) if (limits && Number.isInteger(limits[k]) && limits[k] >= 0) L[k] = limits[k];

  const uRows = (Array.isArray(usage) ? usage : []).filter((r) => r && typeof r === "object" && typeof r.day === "string" && DAY.test(r.day));
  const iRows = (Array.isArray(incidents) ? incidents : []).filter((r) => r && typeof r === "object" && typeof r.day === "string" && DAY.test(r.day) && typeof r.kind === "string" && posInt(r.count));

  // the day and the month
  const dayCost = sumCost(uRows.filter((r) => r.day === day));
  const monthRows = uRows.filter((r) => r.day.slice(0, 7) === day.slice(0, 7) && r.day <= day);
  const monthCost = sumCost(monthRows);
  const since = monthRows.filter(hasSplit).map((r) => r.day).sort()[0] || null;
  const month = { ...splitOf(monthCost), since };

  // the problems of the day, grouped by kind (and for some kinds by the start of the detail), with who and when
  const groups = new Map();
  for (const r of iRows.filter((x) => x.day === day)) {
    const key = r.kind + "|" + (inc.BY_DETAIL.includes(r.kind) ? inc.cut(r.detail, 24) : "");
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { kind: r.kind, n: 0, first: NaN, last: NaN, detail: "", detailAt: -Infinity, byUid: new Map() }));
    g.n += r.count;
    const a = toMs(r.firstAt), b = toMs(r.lastAt);
    if (Number.isFinite(a) && !(a >= g.first)) g.first = a;
    if (Number.isFinite(b) && !(b <= g.last)) g.last = b;
    const at = Number.isFinite(b) ? b : -1;
    if (at >= g.detailAt) { g.detail = inc.cut(r.detail, 150); g.detailAt = at; }
    const who = r.uid || null;
    g.byUid.set(who, (g.byUid.get(who) || 0) + r.count);
  }
  const rows = [...groups.values()].map((g) => {
    const byName = new Map();
    for (const [uid, c] of g.byUid) { const nm = displayName(uid, people); byName.set(nm, (byName.get(nm) || 0) + c); }
    const names = [...byName].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map((x) => x[0]);
    const who = names.slice(0, 3).join(", ") + (names.length > 3 ? ` +${names.length - 3} more` : "");
    const words = describe(g.kind, g.detail, timeRange(g.first, g.last), L);
    return { kind: g.kind, n: g.n, what: words.what, why: words.why, who, names };
  }).sort((x, y) => prio(x.kind) - prio(y.kind) || y.n - x.n || (x.what < y.what ? -1 : 1));

  // the errors: of the day, by kind, and per day for the chart
  const byKind = new Map();
  let errors = 0;
  for (const r of iRows.filter((x) => x.day === day)) if (isErrorKind(r.kind)) { const k = inc.KINDS.includes(r.kind) ? r.kind : "other"; byKind.set(k, (byKind.get(k) || 0) + r.count); errors += r.count; }

  // the status
  const cost = dayCost.total, over = cost > level;
  const status = over || errors >= 10 ? "action" : errors >= 1 ? "check" : "ok";
  const tag = { ok: "OK", check: "CHECK", action: "ACTION" }[status], word = { ok: "ALL GOOD", check: "CHECK", action: "ACTION NEEDED" }[status];
  const costWords = over ? `Cost is over your ${money(level)} level.` : cost < level * 0.25 ? "Cost is low." : "Cost is normal.";
  const sentence = `${errorSentence(byKind, errors)} ${costWords}`;
  const wd = WEEKDAY[weekdayOf(day)], dom = +day.slice(8), mon = MONTH[+day.slice(5, 7) - 1];
  const subject = `[${tag}] Slay the Word · ${wd} ${dom} ${mon} · ${errors} ${errors === 1 ? "error" : "errors"} · ${money(cost)}`;

  // the 14 days of the charts (the oldest first, the report day last)
  const days = [];
  for (let i = -13; i <= 0; i++) {
    const d = shiftDay(day, i), c = sumCost(uRows.filter((r) => r.day === d));
    let e = 0; for (const r of iRows) if (r.day === d && isErrorKind(r.kind)) e += r.count;
    days.push({ day: d, initial: INITIAL[weekdayOf(d)], costUsd: c.total, storiesUsd: c.stories, wordsUsd: c.words, unsplitUsd: c.unsplit, errors: e, isReport: i === 0 });
  }

  return {
    day, status, tag, word, subject, sentence,
    tiles: {
      errors: { value: String(errors), n: errors, red: errors > 0 },
      cost: { value: money(cost), usd: cost, red: over },
      month: { value: money(monthCost.total), usd: monthCost.total },
    },
    split: { day: splitOf(dayCost), month },
    rows,
    charts: { days },
    level: { usd: level, text: money(level) },
  };
}

module.exports = { buildReport, money, nameFromEmail, timeRange, uidsToLookUp };
