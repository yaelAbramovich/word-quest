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

// the exact word (or phrase), as a whole word
const exactRe = (w) => new RegExp("\\b" + w.trim().split(/\s+/).map(escRe).join("\\s+") + "\\b", "i");
// the word with a changed ending (quiver -> quivered, quivering). Used for the story, which is allowed to bend the word.
const looseRe = (w) => {
  const p = w.trim().split(/\s+/);
  p[p.length - 1] = p[p.length - 1].replace(/(ed|e|y)$/i, "");
  return new RegExp("\\b" + p.map(escRe).join("\\s+") + "\\w*", "i");
};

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

function checkStory(group, r) {
  const checks = [];
  const add = (name, pass, detail) => checks.push({ name, pass: !!pass, detail: detail || "" });
  const text = String(r.story_en || "");
  const n = enWords(text).length;
  add("Story is 80 to 130 words", n >= 80 && n <= 130, `${n} words`);

  const found = group.map((w) => {
    if (exactRe(w).test(text)) return { w, ok: true };
    return { w, ok: looseRe(w).test(text) };
  });
  const missing = found.filter((f) => !f.ok).map((f) => f.w);
  add("Uses every group word", !missing.length, missing.length ? `missing: ${missing.join(", ")}` : "");

  const sentences = text.split(/[.!?]+/).map((x) => x.trim()).filter(Boolean).map((x) => enWords(x).length);
  const longest = Math.max(0, ...sentences), avg = sentences.length ? sentences.reduce((a, b) => a + b, 0) / sentences.length : 0;
  add("Short sentences (longest 14 words or less, average 10 or less)", longest <= 14 && avg <= 10, `longest ${longest}, average ${avg.toFixed(1)}`);

  add("Title is not empty", String(r.title || "").trim().length > 0, "");
  const he = String(r.story_he || "");
  const h = count(he, HEB), l = count(he, LAT);
  add("Hebrew translation is Hebrew only", h > 0 && l === 0, l ? `${l} English letters` : h ? "" : "no Hebrew");
  const hw = heWords(he).length;
  add("Hebrew translation looks complete (similar length)", n > 0 && hw >= n * 0.6 && hw <= n * 1.4, `${hw} Hebrew words for ${n} English words`);
  return finish(checks);
}

module.exports = { checkWord, checkStory, exactRe, looseRe };
