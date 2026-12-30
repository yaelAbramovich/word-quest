"use strict";
// The daily report. This file is plain code: no network, no clock, no Firebase. It gets plain data and gives back numbers.
// (The parts that touch the real world, the logs, the database and the mail, are connected in index.js.)
// A day is text like "2026-12-16": an Israel day, the same as the day in the usage records (see dayOf in engine.js).

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function needDay(day) {
  if (typeof day !== "string" || !DAY.test(day) || Number.isNaN(Date.parse(day + "T00:00:00Z")) || new Date(day + "T00:00:00Z").toISOString().slice(0, 10) !== day) {
    throw new Error("a day must be written like 2026-12-16");
  }
  return day;
}

// "2026-12-16", -13 -> "2026-12-03". The date math is done on the text in UTC, so winter and summer time cannot move a day.
function shiftDay(day, n) {
  const d = new Date(needDay(day) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// "2026-12-16" -> "2026-12-15".
function previousDay(day) {
  return shiftDay(day, -1);
}

// The first day the daily report must read: the start of the month (for "this month") or 13 days back (for the 14-day charts), whichever is earlier.
function windowStart(day) {
  const monthStart = needDay(day).slice(0, 8) + "01";
  const back = shiftDay(day, -13);
  return back < monthStart ? back : monthStart;
}

// The first day to read from the database: the start of the month, or the day before when that is earlier (on the 1st).
function rangeStart(day) {
  const monthStart = needDay(day).slice(0, 8) + "01";
  const before = previousDay(day);
  return before < monthStart ? before : monthStart;
}

// A usable number from a record: a finite number that is not negative. Anything else counts as 0 (a wrong record must not break the report).
const num = (x) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0);

const empty = () => ({ costUsd: 0, words: 0, stories: 0, reports: 0 });
function add(total, r) {
  total.costUsd += num(r.costUsd);
  total.words += num(r.words);
  total.stories += num(r.stories);
  total.reports += num(r.reports);
}

// One day, the month so far, and the day before, from the usage records ({ uid, day, words, stories, reports, costUsd }).
// Gives numbers only: no person ids leave this function.
// opts.alertUsd: when the day costs more than this, overBudget is true.
function costSummary(rows, day, opts) {
  needDay(day);
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r === "object" && typeof r.day === "string");
  const before = previousDay(day), monthKey = day.slice(0, 7);
  const today = empty(), month = empty(), previous = empty();
  const people = new Set(), monthDays = new Set();
  for (const r of list) {
    if (r.day === day) { add(today, r); if (typeof r.uid === "string" && r.uid) people.add(r.uid); }
    if (r.day === before) add(previous, r);
    if (r.day.slice(0, 7) === monthKey && r.day <= day) { add(month, r); monthDays.add(r.day); }
  }
  const alert = opts && opts.alertUsd;
  return {
    day, ...today, people: people.size,
    month: { ...month, days: monthDays.size },
    previous: { day: before, costUsd: previous.costUsd },
    overBudget: typeof alert === "number" && Number.isFinite(alert) && alert >= 0 && today.costUsd > alert,
  };
}

module.exports = { costSummary, previousDay, rangeStart, shiftDay, windowStart };
