"use strict";
// Daily report, step 2: sorting a problem into a KIND. Plain code: text in, text out. No network, no database, no clock.
// The server writes one small record per DAY, KIND and PERSON into the collection "incidents" (see db.js); the report (steps 3 to 5) turns the kinds into plain words.
//
//   ai-busy              the AI was overloaded, rate-limited or unavailable (529, 429, 503)
//   ai-error             any other failure of the AI call (a timeout, a lost connection, a wrong key, a cut-off answer, a refusal)
//   story-missing-words  the AI answered, but the story left out a group word (after all the tries)
//   story-bad            the story failed our checks for another reason (too short, English letters in the Hebrew, ...)
//   word-bad             a word answer failed our checks
//   unexpected           anything else that broke inside the server
//   daily-limit          a person hit their daily limit (detail: words, stories or reports)
//   daily-limit-all      the limit for everybody together was reached (detail: words or stories)
//   no-sign-in           a call without a signed-in person
// The first six are ERRORS (they count in the report's Errors number); the last three are not.

const ERROR_KINDS = ["ai-busy", "ai-error", "story-missing-words", "story-bad", "word-bad", "unexpected"];
const OTHER_KINDS = ["daily-limit", "daily-limit-all", "no-sign-in"];
const KINDS = [...ERROR_KINDS, ...OTHER_KINDS];

// These kinds are told apart by the start of their detail, so one record cannot hide another: the limit of words and of stories, a wrong-key error
// behind a harmless timeout, and so on. The others (ai-busy, story-missing-words, no-sign-in) are one record per day and person.
const BY_DETAIL = ["daily-limit", "daily-limit-all", "ai-error", "unexpected", "story-bad", "word-bad"];

const isError = (kind) => ERROR_KINDS.includes(kind);

// A short, one-line text: spaces and new lines squeezed, the ends trimmed, at most n characters. Anything that is not text becomes "".
const cut = (t, n) => (typeof t === "string" ? t.replace(/\s+/g, " ").trim().slice(0, n) : "");

// The text of an error, or of whatever was thrown.
const messageOf = (e) => (e && typeof e === "object" && typeof e.message === "string" ? e.message : e);

// 429 (too many requests), 503 (unavailable) and 529 (overloaded) are the AI being too busy. The number must stand alone ("1529" is not a 529).
const BUSY = /(?<![0-9])(429|503|529)(?![0-9])|overloaded|rate[ -]?limit|too many requests/i;
function classifyAiFailure(e) {
  const m = messageOf(e);
  return typeof m === "string" && BUSY.test(m) ? "ai-busy" : "ai-error";
}

// An answer that failed our checks. job: "word" or "story". failedChecks: the NAMES of the checks that failed (never the words or the text).
function classifyChecks(job, failedChecks) {
  if (job === "word") return "word-bad";
  return Array.isArray(failedChecks) && failedChecks.includes("Uses every group word") ? "story-missing-words" : "story-bad";
}

// Only letters, digits, "_" and "-" may be in a record name: a "/" can never open another folder.
const safe = (x) => String(x).replace(/[^A-Za-z0-9_-]/g, "_");

// The name of the record: day, kind, person ("none" when nobody is signed in), and for some kinds the first 24 characters of the detail.
function docId(day, kind, uid, detail) {
  const base = `${day}_${kind}_${uid ? safe(uid) : "none"}`;
  const d = BY_DETAIL.includes(kind) ? cut(detail, 24) : "";
  return d ? base + "_" + safe(d) : base;
}

module.exports = { KINDS, ERROR_KINDS, OTHER_KINDS, BY_DETAIL, isError, cut, classifyAiFailure, classifyChecks, docId };
