#!/usr/bin/env node
"use strict";
// Fill in the EMPTY parts of every word in a Word Quest backup file (Hebrew translation, explanation, example sentences) with the AI server,
// and write a NEW backup file that you can restore on the phone. Nothing you wrote yourself is ever changed.
//
//   node scripts/fill-words.js --dry-run BACKUP.json                 count what is missing (no password, no AI, no cost)
//   node scripts/fill-words.js EMAIL BACKUP.json [--out FILE] [--max N] [--include-complete]
//
// How it works: it reads the backup (the words you added, the built-in words with your edits), finds every word that has an empty translation,
// explanation or sentence list, and asks the SAME server the app uses (job "word"), signed in as you. The password is typed in the Terminal (hidden),
// goes only to Google's sign-in address, and is never saved or printed. The server saves each answer in the shared dictionary, so a word that was
// answered once is free the next time. Daily limit: 30 NEW words per person (answers from the dictionary are free); when it is reached the script
// stops, writes everything done so far, and a later run continues where this one stopped (the answers are kept in OUT.cache.json).
//
// Files written next to the backup (or at --out): OUT (the new backup), OUT.report.txt (what was filled, what the AI did not agree with, what was skipped),
// OUT.cache.json (the AI answers, so a second run never asks twice).
// Restore the new file on the phone with Settings > backup > restore ("replaces everything"): export a fresh backup first and do not play in between.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { cleanWord } = require("../functions/src/validate.js");

const ROOT = path.join(__dirname, "..");
const OTHER = "משמעות נוספת:";   // the same label the app puts before a second meaning (fillin.js)

// ---- the built-in words (they live in the code, not in the backup) ----
function builtIn() {
  const read = (file, name) => { const c = {}; vm.runInNewContext(fs.readFileSync(path.join(ROOT, file), "utf8") + ";this.l=" + name + ";", c); return c.l; };
  return { starter: read("words.js", "words"), legacy: read("legacy-words.js", "legacyWords") };
}

const text = (v) => (typeof v === "string" ? v : "");
const empty = (v) => !String(v == null ? "" : v).trim();
const sentencesOf = (w) => (Array.isArray(w.exs) ? w.exs : w.ex ? [w.ex] : []).map(text).filter((s) => s.trim());
const parseKey = (data, k, d) => { try { const v = JSON.parse(data[k]); return v == null ? d : v; } catch (e) { return d; } };

// ---- reading a backup: every word with what it has now (built-in words include the person's edits) ----
function readBackup(textOfFile) {
  let o; try { o = JSON.parse(String(textOfFile || "").trim()); } catch (e) { o = null; }
  if (!o || o.app !== "word-quest" || !o.data || typeof o.data !== "object" || Array.isArray(o.data)) throw new Error("This is not a Word Quest backup file.");
  if (o.version > 1) throw new Error("This backup is from a newer version of the game.");
  return o;
}
function collectWords(backup, bi = builtIn()) {
  const data = backup.data, deleted = new Set(parseKey(data, "wqDeleted", [])), edits = parseKey(data, "wqEdits", {}) || {};
  const out = [], seen = new Set();
  const add = (e) => { const key = e.w.trim().toLowerCase(); if (!key || seen.has(key)) return; seen.add(key); out.push(e); };
  (data.wqPack === "legacy" ? bi.legacy : bi.starter).forEach((b) => {
    if (deleted.has(b.w)) return;
    const o = edits[b.w] || {};
    add({ w: b.w, kind: "builtin", he: text(o.he) || text(b.he), m: o.m !== undefined ? text(o.m) : text(b.m), exs: Array.isArray(o.exs) ? o.exs.map(text) : sentencesOf(b) });
  });
  const custom = parseKey(data, "wqCustom", []);
  (Array.isArray(custom) ? custom : []).forEach((c) => { if (c && typeof c.w === "string") add({ w: c.w, kind: "custom", he: text(c.he), m: text(c.m), exs: sentencesOf(c) }); });
  return out;
}
const missingOf = (e) => ({ he: empty(e.he), m: empty(e.m), exs: !e.exs.some((s) => s.trim()) });
const needsFill = (e) => { const m = missingOf(e); return m.he || m.m || m.exs; };

// ---- what an answer adds: ONLY empty fields (the same rule as the app's sparkles button) ----
function patchFor(e, answer) {
  const m = missingOf(e), p = {};
  if (m.he && !empty(answer.translation_he)) p.he = answer.translation_he.trim();
  if (m.m && !empty(answer.explanation_he)) p.m = answer.explanation_he + (answer.other_meaning_he ? "\n" + OTHER + " " + answer.other_meaning_he : "");
  if (m.exs && Array.isArray(answer.sentences) && answer.sentences.length) p.exs = answer.sentences.slice();
  return p;
}
// a loose comparison of two Hebrew translations: the same when one holds the other (ignoring brackets, quotes and spaces)
const norm = (s) => String(s || "").replace(/[()"'״׳.,;:!?\-–]/g, " ").replace(/\s+/g, " ").trim();
const sameMeaning = (a, b) => { const x = norm(a), y = norm(b); if (!x || !y || x === y) return true; const [s, l] = x.length <= y.length ? [x, y] : [y, x]; return s.length >= 2 && l.includes(s); };

// ---- writing the new backup: only wqCustom and wqEdits change, every other key is copied as it was ----
function buildOutput(backup, patches, now = new Date()) {
  const o = JSON.parse(JSON.stringify(backup)), data = o.data;
  const custom = parseKey(data, "wqCustom", []), edits = parseKey(data, "wqEdits", {}) || {};
  let touchedCustom = false, touchedEdits = false;
  for (const [w, p] of Object.entries(patches)) {
    const c = Array.isArray(custom) ? custom.find((x) => x && x.w === w) : null;
    if (c) {
      if (p.he !== undefined) c.he = p.he;
      if (p.m !== undefined) c.m = p.m;
      if (p.exs !== undefined) { c.exs = p.exs; c.ex = p.exs[0] || ""; }
      touchedCustom = true;
    } else {
      const e = edits[w] || (edits[w] = {});
      Object.assign(e, p);   // a built-in word: its fields go into wqEdits, where the app keeps edits of built-in words
      touchedEdits = true;
    }
  }
  if (touchedCustom) data.wqCustom = JSON.stringify(custom);
  if (touchedEdits) data.wqEdits = JSON.stringify(edits);
  o.saved = now.toISOString();
  return o;
}

// ---- the server ----
const SITE = "https://slay-the-word.web.app";
const SIGN_IN = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword";
const SERVER = "https://me-west1-slay-the-word.cloudfunctions.net/askAI";
async function getApiKey(fetchFn) {
  const r = await fetchFn(SITE + "/__/firebase/init.json"); const j = await r.json();
  if (!r.ok || !j.apiKey) throw new Error("Could not read the project settings from " + SITE);
  return j.apiKey;
}
async function signIn(fetchFn, apiKey, email, password) {
  const r = await fetchFn(SIGN_IN + "?key=" + encodeURIComponent(apiKey), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.idToken) throw new Error("Sign-in failed: " + ((j.error && j.error.message) || r.status));
  return j.idToken;
}
// resolves {ok:true,result} or {ok:false,status,message}
async function callServer(fetchFn, idToken, data) {
  let r; try { r = await fetchFn(SERVER, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + idToken }, body: JSON.stringify({ data }) }); }
  catch (e) { return { ok: false, status: "NETWORK", message: String(e && e.message || e) }; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) return { ok: false, status: (j.error && j.error.status) || String(r.status), message: (j.error && j.error.message) || "" };
  return { ok: true, result: j.result };
}

// ---- the whole job. `ask(word)` -> the callServer answer; injected so the tests can run it without a network ----
// cache: { word: answer } from an earlier run. Returns { patches, report, stopped }.
async function runFill({ backup, ask, cache = {}, max = Infinity, includeComplete = false, log = () => {}, bi, sleep = () => Promise.resolve() }) {
  const all = collectWords(backup, bi), todo = [], complete = [];
  for (const e of all) (needsFill(e) || includeComplete ? todo : complete).push(e);
  const R = { total: all.length, complete: complete.length, filled: [], differs: [], misspelled: [], refused: [], failed: [], notDone: [], fromDictionary: 0, fromAi: 0, fromCache: 0, stopped: "" };
  const patches = {};
  let asked = 0;
  for (let i = 0; i < todo.length; i++) {
    const e = todo[i];
    const key = cleanWord(e.w);
    if (!key) { R.refused.push({ w: e.w, why: "the server does not accept this word (letters, spaces, ' and - only, up to 40 characters)" }); continue; }
    if (asked >= max && !cache[e.w]) { R.notDone.push(e.w); continue; }
    let res = cache[e.w] ? { ok: true, result: { source: "cache", answer: cache[e.w] } } : null;
    if (!res) {
      for (let attempt = 0; attempt < 3; attempt++) {
        res = await ask(e.w); asked++;
        if (res.ok || !["NETWORK", "UNAVAILABLE", "INTERNAL", "DEADLINE_EXCEEDED"].includes(res.status)) break;
        await sleep(1500 * (attempt + 1));
      }
      if (!res.ok && res.status === "RESOURCE_EXHAUSTED") { R.stopped = res.message || "the daily limit was reached"; R.notDone.push(e.w, ...todo.slice(i + 1).map((x) => x.w)); break; }
      if (!res.ok && res.status === "UNAUTHENTICATED") { R.stopped = "the sign-in ran out"; R.notDone.push(e.w, ...todo.slice(i + 1).map((x) => x.w)); break; }
      if (!res.ok) { R.failed.push({ w: e.w, why: `${res.status}${res.message ? " - " + res.message : ""}` }); continue; }
      cache[e.w] = res.result.answer;
      if (res.result.source === "dictionary") R.fromDictionary++; else R.fromAi++;
      await sleep(300);
    } else R.fromCache++;
    const a = res.result.answer;
    if (a.misspelled && a.did_you_mean) { R.misspelled.push({ w: e.w, suggestion: a.did_you_mean }); continue; }
    if (!empty(e.he) && !sameMeaning(e.he, a.translation_he)) R.differs.push({ w: e.w, yours: e.he, ai: a.translation_he });
    const p = patchFor(e, a);
    if (Object.keys(p).length) { patches[e.w] = p; R.filled.push({ w: e.w, fields: Object.keys(p) }); }
    log(`${i + 1}/${todo.length} ${e.w}`);
  }
  return { patches, report: R, cache };
}

function reportText(R, outName) {
  const L = [];
  const part = (title, rows) => { if (rows.length) { L.push("", title); rows.forEach((r) => L.push("  " + r)); } };
  L.push("Word Quest: fill the empty parts of your words", "=".repeat(48));
  L.push(`Words in the backup: ${R.total}.  Already complete: ${R.complete}.  Filled now: ${R.filled.length}.`);
  L.push(`Answers: ${R.fromAi} new from the AI, ${R.fromDictionary} from the shared dictionary (free), ${R.fromCache} from an earlier run.`);
  if (R.stopped) L.push("", `STOPPED EARLY: ${R.stopped}. ${R.notDone.length} words are not done yet. Run the same command again later (or after the limit is raised): it continues from here.`);
  part("Filled (what was empty and is now filled):", R.filled.map((f) => `${f.w}: ${f.fields.map((x) => ({ he: "translation", m: "explanation", exs: "sentences" })[x]).join(", ")}`));
  part("The AI's translation is NOT like yours (yours was kept; look and decide):", R.differs.map((d) => `${d.w}\n      yours: ${d.yours}\n      AI:    ${d.ai}`));
  part("The AI thinks the spelling is wrong (nothing was filled for these):", R.misspelled.map((m) => `${m.w}  ->  did you mean "${m.suggestion}"?`));
  part("Not accepted by the server:", R.refused.map((r) => `${r.w}: ${r.why}`));
  part("Failed (try again later):", R.failed.map((r) => `${r.w}: ${r.why}`));
  part("Not done yet:", R.notDone);
  L.push("", `To use the new file: Settings > backup > restore from a file, and pick ${outName}.`, "A restore REPLACES everything on the phone with the file, including your progress: export a fresh backup first, run this script on it, and do not play before you restore.");
  return L.join("\n") + "\n";
}

// ---- the command line ----
function parseArgs(argv) {
  const a = argv.slice(), flags = { dry: false, includeComplete: false, out: "", max: Infinity };
  for (let i = 0; i < a.length;) {
    if (a[i] === "--dry-run") { flags.dry = true; a.splice(i, 1); }
    else if (a[i] === "--include-complete") { flags.includeComplete = true; a.splice(i, 1); }
    else if (a[i] === "--out") { flags.out = a[i + 1] || ""; a.splice(i, 2); }
    else if (a[i] === "--max") { flags.max = parseInt(a[i + 1], 10); a.splice(i, 2); }
    else i++;
  }
  if (flags.dry && a.length === 1) return { ...flags, file: a[0] };
  if (!flags.dry && a.length === 2 && a[0].includes("@")) return { ...flags, email: a[0], file: a[1] };
  return { error: "How to use it:\n  node scripts/fill-words.js --dry-run BACKUP.json\n  node scripts/fill-words.js EMAIL BACKUP.json [--out FILE] [--max N] [--include-complete]" };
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
  const backup = readBackup(fs.readFileSync(p.file, "utf8"));
  const out = p.out || p.file.replace(/\.json$/i, "") + "-filled.json";
  const cacheFile = out + ".cache.json";
  if (p.dry) {
    const all = collectWords(backup), need = all.filter(needsFill);
    const bad = need.filter((e) => !cleanWord(e.w));
    console.log(`Words in the backup: ${all.length}. Complete: ${all.length - need.length}. With something empty: ${need.length}.`);
    console.log(`  empty translation: ${need.filter((e) => missingOf(e).he).length}, empty explanation: ${need.filter((e) => missingOf(e).m).length}, no sentences: ${need.filter((e) => missingOf(e).exs).length}`);
    if (bad.length) console.log(`  the server would not accept: ${bad.map((e) => e.w).join(", ")}`);
    console.log(`The daily limit is 30 NEW words per person (words already in the shared dictionary are free), so ${need.length} words need ${Math.ceil(need.length / 30)} day(s) unless the limit is raised.`);
    return;
  }
  let cache = {}; try { cache = JSON.parse(fs.readFileSync(cacheFile, "utf8")); } catch (e) { cache = {}; }
  const apiKey = await getApiKey(fetch), password = await askPassword();
  let token = await signIn(fetch, apiKey, p.email, password);
  console.log("Signed in. Filling the words (this takes a few minutes)...");
  const ask = async (w) => { let r = await callServer(fetch, token, { job: "word", word: w }); if (!r.ok && r.status === "UNAUTHENTICATED") { token = await signIn(fetch, apiKey, p.email, password); r = await callServer(fetch, token, { job: "word", word: w }); } return r; };
  const { patches, report } = await runFill({ backup, ask, cache, max: p.max, includeComplete: p.includeComplete, log: (s) => console.log("  " + s), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) });
  fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 1));
  fs.writeFileSync(out, JSON.stringify(buildOutput(backup, patches), null, 1));
  fs.writeFileSync(out + ".report.txt", reportText(report, path.basename(out)));
  console.log(`\nDone. Filled ${report.filled.length} words${report.stopped ? "; STOPPED EARLY (" + report.stopped + ")" : ""}.\nNew backup: ${out}\nReport:     ${out}.report.txt`);
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { builtIn, readBackup, collectWords, missingOf, needsFill, patchFor, sameMeaning, buildOutput, runFill, reportText, parseArgs, callServer };
