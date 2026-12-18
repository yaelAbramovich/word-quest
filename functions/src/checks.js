"use strict";
// The checks that decide whether an answer from the AI may be shown. Nothing here talks to the AI.
// They come from ai-test/checks.js, made general (the test's special cases for particular words are gone).
// Every check is { name, pass, detail }. checkWord / checkStory return { checks, failed: [names of failed checks], ok }.

const HEB = /[֐-׿]/g;
const LAT = /[A-Za-z]/g;
const enWords = (s) => String(s || "").match(/[A-Za-z][A-Za-z'-]*/g) || [];
const heWords = (s) => String(s || "").match(/[֐-׿][֐-׿'"׳״-]*/g) || [];
const count = (s, re) => (String(s || "").match(re) || []).length;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A phrase may hold a stand-in ("take something off", "look for someone", "lose one's temper"): in a story or a sentence a real thing or person takes its place
// ("takes her hat off"). The stand-in matches 1 to 4 words, the other words keep their order. (Before this, such a phrase could never be found and the story always failed.)
const STANDIN = /^(?:something|someone|somebody|somewhere|sth|sb|one's|oneself)$/i;
const WILD = "[A-Za-z][A-Za-z'’-]*(?:\\s+[A-Za-z][A-Za-z'’-]*){0,3}?";
// the exact word (or phrase), as a whole word
const exactRe = (w) => new RegExp("\\b" + w.trim().split(/\s+/).map((x) => (STANDIN.test(x) ? WILD : escRe(x))).join("\\s+") + "\\b", "i");
// the word with a changed ending (quiver -> quivered, quivering; curtsey -> curtsied). Used for the story, which is allowed to bend the word.
// EVERY word of a phrase may change (doze off -> dozed off, dozing off). The stem keeps at least 3 letters (key stays key: it is not keen).
const stemOf = (w) => { const m = w.match(/^(.{3,}?)(?:ed|ey|e|y)$/i); return m ? m[1] : w; };
const looseRe = (w) => new RegExp("\\b" + w.trim().split(/\s+/).map((x) => (STANDIN.test(x) ? WILD : escRe(stemOf(x)) + "\\w*")).join("\\s+"), "i");

const finish = (checks) => {
  const failed = checks.filter((c) => !c.pass).map((c) => c.name);
  return { checks, failed, ok: failed.length === 0 };
};

function checkWord(word, r) {
  const checks = [];
  const add = (name, pass, detail) => checks.push({ name, pass: !!pass, detail: detail || "" });
  const given = String(word || "").trim().toLowerCase();
  const said = r.misspelled && r.did_you_mean ? String(r.did_you_mean).trim() : "";
  const target = said || given;
  const s = Array.isArray(r.sentences) ? r.sentences : [];

  add("input_word is the word we gave", String(r.input_word || "").trim().toLowerCase() === given, `got "${r.input_word}"`);
  const hasFix = String(r.did_you_mean || "").trim().length > 0;
  add("Spelling fields agree (misspelled needs a different did_you_mean; otherwise did_you_mean is empty)",
    r.misspelled ? hasFix && String(r.did_you_mean).trim().toLowerCase() !== given : !hasFix,
    `misspelled=${r.misspelled}, did_you_mean="${r.did_you_mean}"`);

  add("Exactly 3 sentences", s.length === 3, `got ${s.length}`);
  const missing = s.map((x, i) => (exactRe(target).test(x) ? null : i + 1)).filter(Boolean);
  add(`Every sentence uses the exact word "${target}"`, s.length > 0 && !missing.length, missing.length ? `sentence ${missing.join(", ")} does not` : "");
  const lens = s.map((x) => enWords(x).length);
  const badLen = lens.map((n, i) => (n >= 6 && n <= 12 ? null : `sentence ${i + 1} has ${n}`)).filter(Boolean);
  add("Every sentence has 6 to 12 words", s.length > 0 && !badLen.length, badLen.length ? badLen.join("; ") : `lengths: ${lens.join(", ")}`);

  const tr = String(r.translation_he || "").trim();
  add("Translation is Hebrew only", count(tr, HEB) > 0 && count(tr, LAT) === 0, count(tr, LAT) ? "has English letters" : count(tr, HEB) ? "" : "no Hebrew");
  add("Translation is 1 to 3 words", heWords(tr).length >= 1 && heWords(tr).length <= 3, `${heWords(tr).length} words`);

  const ex = String(r.explanation_he || "").trim();
  const exSentences = ex.split(/[.!?]+/).map((x) => x.trim()).filter(Boolean);
  add("Explanation is in Hebrew", count(ex, HEB) > 0 && count(ex, LAT) === 0, count(ex, LAT) ? "has English letters" : "");
  add("Explanation is 1 or 2 short sentences", exSentences.length >= 1 && exSentences.length <= 2 && exSentences.every((x) => heWords(x).length <= 20),
    `${exSentences.length} sentence(s), longest ${Math.max(0, ...exSentences.map((x) => heWords(x).length))} words`);

  const om = String(r.other_meaning_he || "").trim();
  add("Other meaning, if there is one, is Hebrew only", om === "" || (count(om, HEB) > 0 && count(om, LAT) === 0), om && count(om, LAT) ? "has English letters" : "");
  return finish(checks);
}

// The answer is { title, sentences: [{ en, he }, ...] }. This function never throws: whatever the AI sent back (a missing field,
// a text instead of a list, items that are not objects, parts that are not texts, the old { title, story_en, story_he }),
// "Has 6 to 25 sentences" fails and every check that needs the sentences fails with it.
// Comparisons of lengths use whole numbers (x * 10 >= y * 3 and not x >= y * 0.3), so the edges are exact.
function checkStory(group, r) {
  const checks = [];
  const add = (name, pass, detail) => checks.push({ name, pass: !!pass, detail: detail || "" });
  const a = r && typeof r === "object" ? r : {};
  const words = (Array.isArray(group) ? group : []).map((w) => String(w));
  const list = Array.isArray(a.sentences) ? a.sentences : null;
  const wellFormed = !!list && list.every((x) => x && typeof x === "object" && !Array.isArray(x) && typeof x.en === "string" && typeof x.he === "string");
  const S = wellFormed ? list : [];                                   // the sentences we can trust (none if the shape is wrong)
  const en = S.map((x) => x.en), he = S.map((x) => x.he);
  const enN = en.map((x) => enWords(x).length), heN = he.map((x) => heWords(x).length);
  const n = enN.reduce((p, q) => p + q, 0);                           // all English words
  const hw = heN.reduce((p, q) => p + q, 0);                          // all Hebrew words

  // the rulebook asks for 80 to 130 words; the check leaves room (70 to 140) because an AI cannot count words exactly
  add("Story is 70 to 140 words", n >= 70 && n <= 140, `${n} words`);

  add("Has 6 to 25 sentences", wellFormed && S.length >= 6 && S.length <= 25,
    wellFormed ? `${S.length} sentences` : "the answer is not a list of sentences, each with an en text and a he text");

  const missing = words.filter((w) => !en.some((x) => exactRe(w).test(x) || looseRe(w).test(x)));
  add("Uses every group word", S.length > 0 && !missing.length, missing.length ? `missing: ${missing.join(", ")}` : S.length ? "" : "no sentences");

  const longest = enN.reduce((p, q) => Math.max(p, q), 0), avg = S.length ? n / S.length : 0;
  add("Short sentences (longest 14 words or less, average 10 or less)", S.length > 0 && longest <= 14 && avg <= 10,
    S.length ? `longest ${longest}, average ${avg.toFixed(1)}` : "no sentences");

  add("Title is not empty", typeof a.title === "string" && a.title.trim().length > 0, "");

  const badEn = en.map((x, i) => (count(x, LAT) > 0 && count(x, HEB) === 0 ? null : i + 1)).filter(Boolean);
  add("Every English sentence is English only and not empty", S.length > 0 && !badEn.length,
    S.length ? (badEn.length ? `sentence ${badEn.join(", ")} is empty or has Hebrew letters` : "") : "no sentences");

  // a Hebrew sentence is Hebrew letters only: not one English letter. (An allowance of 20% let a garbled line through, a word half English
  // and half Hebrew, so the Hebrew under "wags and wags" was nonsense. Names and the group words are written in Hebrew letters.)
  const badHe = he.map((x, i) => (count(x, HEB) > 0 && count(x, LAT) === 0 ? null : i + 1)).filter(Boolean);
  add("Every Hebrew sentence is Hebrew only and not empty", S.length > 0 && !badHe.length,
    S.length ? (badHe.length ? `sentence ${badHe.join(", ")} is empty or has English letters` : "") : "no sentences");

  const badPer = heN.map((h, i) => (h * 10 >= enN[i] * 3 && h <= enN[i] * 3 ? null : `sentence ${i + 1} has ${h} Hebrew words for ${enN[i]} English words`)).filter(Boolean);
  add("Each Hebrew sentence is about as long as its English sentence", S.length > 0 && !badPer.length,
    S.length ? badPer.join("; ") : "no sentences");

  add("Hebrew translation looks complete (similar length)", n > 0 && hw * 10 >= n * 6 && hw * 10 <= n * 14, `${hw} Hebrew words for ${n} English words`);
  return finish(checks);
}

module.exports = { checkWord, checkStory, exactRe, looseRe };
