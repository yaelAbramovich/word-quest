#!/usr/bin/env node
"use strict";
// Measures how often the AI writes a story that passes the app's OWN checks, for different "effort" levels. (Not part of the site.)
// Why: on 19 and 27 December 2026 the story button often failed ("לא הצלחנו להכין תשובה טובה"). The server log showed stories with 13 to 22 words,
// words missing, or one Hebrew sentence with English letters, on both tries. The docs of the AI say the default effort of this model is "high" and that
// a lower effort "checks its work less"; the app asked for "medium" (the first run of this script, 27 December, decided to use "high" and 3 tries). This script tests that on the same word groups, with the REAL prompt, the REAL
// answer shape and the REAL checks of the server (functions/src), so the numbers say what users will get.
//
//   node scripts/story-probe.js --dry-run                      shows the plan and the highest cost it could have (no key, no AI, no cost)
//   node scripts/story-probe.js [--variants medium,high] [--runs N] [--attempts 3] [--yes]
//
// The key is read from the environment variable ANTHROPIC_API_KEY (the AI library does that). It is never printed and never saved. In the Terminal:
//   read -rs ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY      (type or paste the key, nothing is shown, press Enter)
// Every story is tried up to --attempts times like the server does (the second try is told what was wrong); a table at the end says how many stories
// passed on the first try, within two tries and within three, how long a try takes and what a story costs. The words are fixed groups of 6 (below).
const rules = require("../functions/src/rules");
const { checkStory } = require("../functions/src/checks");
const { makeClaude } = require("../functions/src/claude");

// 8 groups of 6 words: a mix of everyday words, phrases, a "something" phrase and harder words (like the ones in the app).
const GROUPS = [
  ["skim", "anchor", "deteriorate", "candle", "quiver", "pebble"],
  ["doze off", "earnestly", "antipathy", "bank", "longitude", "tumble"],
  ["take something off", "fender", "thump", "strike", "daisy chain", "ignorant"],
  ["look for someone", "wag", "hesitate", "bargain", "gloomy", "scatter"],
  ["feather", "lantern", "ribbon", "teapot", "button", "pillow"],
  ["rush", "whisper", "blossom", "sneak", "grumble", "giggle"],
  ["run out of", "glimpse", "reluctant", "stumble", "fetch", "drizzle"],
  ["skim through", "bark", "harvest", "curtsey", "wobble", "shiver"],
];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const APPROX_INPUT_TOKENS = 1000;   // the rulebook (system text) and the word list, with room for the "fix these" note

const money = (n) => "$" + n.toFixed(n < 0.1 ? 4 : 2);
// the highest possible cost: every try writes the whole allowance (max_tokens). The usual cost is far lower.
function worstCase({ variants, groups, runs, attempts }) {
  const p = rules.MODELS.story.price, perTry = (APPROX_INPUT_TOKENS * p.in + rules.MAX_TOKENS.story * p.out) / 1e6;
  return variants.length * groups.length * runs * attempts * perTry;
}

// one story, up to `attempts` tries, exactly like functions/src/engine.js askChecked (the next try is told which checks failed)
async function oneStory(claude, words, attempts, log) {
  const tries = [];
  let feedback = "";
  for (let n = 1; n <= attempts; n++) {
    const t0 = Date.now();
    let r = null, err = null;
    try { r = await claude.story({ words, topic: "" }, feedback); } catch (e) { err = e; }
    const sec = (Date.now() - t0) / 1000;
    if (err) {
      if (err.status === 401 || err.status === 403) { const e = new Error("The key was not accepted (wrong, expired or not allowed to use this model)."); e.fatal = true; throw e; }
      tries.push({ ok: false, failed: ["no answer: " + String(err.message || err).slice(0, 80)], tokens: 0, cost: 0, sec });
      feedback = "";
      log(`    try ${n}: no answer (${String(err.message || err).slice(0, 80)})`);
      continue;
    }
    const chk = checkStory(words, r.data);
    const failed = chk.checks.filter((c) => !c.pass).map((c) => c.name);
    tries.push({ ok: chk.ok, failed, tokens: r.usage.output, cost: r.usage.cost, sec, stop: r.stop });
    log(`    try ${n}: ${chk.ok ? "passes" : "FAILS: " + chk.checks.filter((c) => !c.pass).map((c) => (c.detail && !/^missing:/.test(c.detail) ? `${c.name} (${c.detail})` : c.name)).join("; ")}  [${r.stop}, ${r.usage.output} tokens, ${sec.toFixed(1)} s]`);
    if (chk.ok) break;
    feedback = chk.checks.filter((c) => !c.pass).map((c) => (c.detail ? `${c.name} (${c.detail})` : c.name)).join("; ");
  }
  return tries;
}

// the whole measurement. makeClient(): an object with messages.parse (the AI library, or a pretend one in the tests). Variants are interleaved
// (group 1 at "medium", group 1 at "high", group 2 ...) so a slow hour for the service hits both the same.
async function runProbe({ makeClient, variants, groups = GROUPS, runs = 1, attempts = 3, log = () => {} }) {
  const claude = makeClaude(makeClient());
  const keep = rules.EFFORT.story;
  const results = Object.fromEntries(variants.map((v) => [v, []]));
  try {
    for (let r = 1; r <= runs; r++) {
      for (let g = 0; g < groups.length; g++) {
        for (const v of variants) {
          rules.EFFORT.story = v;   // makeClaude reads the effort at every call
          log(`group ${g + 1}${runs > 1 ? "." + r : ""}, effort ${v}:`);
          results[v].push(await oneStory(claude, groups[g], attempts, log));
        }
      }
    }
  } finally { rules.EFFORT.story = keep; }
  return results;
}

const sum = (a) => a.reduce((p, q) => p + q, 0);
function summarize(results, attempts = 3) {
  const out = {};
  for (const [v, stories] of Object.entries(results)) {
    const tries = stories.flat(), failedNames = {};
    tries.filter((t) => !t.ok).forEach((t) => t.failed.forEach((f) => { const k = f.replace(/\s*\(.*$/, ""); failedNames[k] = (failedNames[k] || 0) + 1; }));
    const within = (k) => stories.filter((s) => s.slice(0, k).some((t) => t.ok)).length;
    out[v] = {
      stories: stories.length, ok1: within(1), ok2: within(2), ok3: within(Math.min(3, attempts)),
      avgTokens: tries.length ? Math.round(sum(tries.map((t) => t.tokens)) / tries.length) : 0,
      avgSec: tries.length ? sum(tries.map((t) => t.sec)) / tries.length : 0,
      costPerStory: stories.length ? sum(tries.map((t) => t.cost)) / stories.length : 0,
      failedNames,
    };
  }
  return out;
}
function format(sm) {
  const pad = (s, n) => String(s).padEnd(n), lines = [];
  lines.push(pad("effort", 9) + pad("stories", 9) + pad("first try", 11) + pad("within 2", 10) + pad("within 3", 10) + pad("tokens/try", 12) + pad("sec/try", 9) + "cost/story");
  for (const [v, s] of Object.entries(sm)) {
    const pc = (k) => `${s[k]}/${s.stories}`;
    lines.push(pad(v, 9) + pad(s.stories, 9) + pad(pc("ok1"), 11) + pad(pc("ok2"), 10) + pad(pc("ok3"), 10) + pad(s.avgTokens, 12) + pad(s.avgSec.toFixed(1), 9) + money(s.costPerStory));
  }
  for (const [v, s] of Object.entries(sm)) {
    const names = Object.entries(s.failedNames).sort((a, b) => b[1] - a[1]);
    lines.push("", `checks that failed at effort ${v}: ` + (names.length ? names.map(([k, n]) => `${k} x${n}`).join("; ") : "none"));
  }
  return lines.join("\n");
}

// ---- the command line ----
function parseArgs(argv) {
  const o = { dry: false, yes: false, variants: ["medium", "high"], runs: 1, attempts: 3 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") o.dry = true;
    else if (a === "--yes") o.yes = true;
    else if (a === "--variants") o.variants = String(argv[++i] || "").split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--runs") o.runs = parseInt(argv[++i], 10);
    else if (a === "--attempts") o.attempts = parseInt(argv[++i], 10);
    else throw new Error("I do not know the option " + a);
  }
  if (!o.variants.length || o.variants.some((v) => !EFFORTS.includes(v))) throw new Error("--variants must be a list of: " + EFFORTS.join(", "));
  if (!Number.isInteger(o.runs) || o.runs < 1 || o.runs > 5) throw new Error("--runs must be 1 to 5");
  if (!Number.isInteger(o.attempts) || o.attempts < 1 || o.attempts > 3) throw new Error("--attempts must be 1 to 3");
  return o;
}

async function main(argv, env, out) {
  let o;
  try { o = parseArgs(argv); } catch (e) { out(e.message); return 2; }
  const plan = { variants: o.variants, groups: GROUPS, runs: o.runs, attempts: o.attempts };
  const stories = o.variants.length * GROUPS.length * o.runs;
  const worst = worstCase(plan);
  out(`Plan: ${stories} stories (${GROUPS.length} groups of 6 words x ${o.variants.length} efforts: ${o.variants.join(", ")}${o.runs > 1 ? ", " + o.runs + " rounds" : ""}), up to ${o.attempts} tries each, model ${rules.MODELS.story.id}.`);
  out(`Cost: usually well under ${money(worst / 5)}; the highest it could ever be is ${money(worst)} (every try writing the longest allowed answer).`);
  if (o.dry) { out("Dry run: nothing was asked, no key needed, no cost."); return 0; }
  if (!env.ANTHROPIC_API_KEY) {
    out("There is no key. In this Terminal window run:  read -rs ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY\n(paste the key, nothing is shown, press Enter), then run this again.");
    return 2;
  }
  if (!o.yes) {
    const rl = require("readline/promises").createInterface({ input: process.stdin, output: process.stdout });
    const ans = await rl.question("Type yes to start: "); rl.close();
    if (ans.trim().toLowerCase() !== "yes") { out("Stopped. Nothing was asked."); return 1; }
  }
  const Anthropic = require("../functions/node_modules/@anthropic-ai/sdk");
  let results;
  try { results = await runProbe({ makeClient: () => new Anthropic(), variants: o.variants, runs: o.runs, attempts: o.attempts, log: out }); }
  catch (e) { out(e.fatal ? e.message : "Stopped by an error: " + String(e && e.message || e).slice(0, 200)); return 1; }
  out("\n" + format(summarize(results, o.attempts)));
  return 0;
}

module.exports = { GROUPS, worstCase, runProbe, summarize, format, parseArgs, main };
if (require.main === module) main(process.argv.slice(2), process.env, (s) => console.log(s)).then((c) => process.exit(c));
