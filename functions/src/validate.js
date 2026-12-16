"use strict";
// Cleaning and checking what the app sends. Each function returns the cleaned value, or null if the input is not acceptable.

// letters, with single spaces, hyphens or apostrophes between parts: "quiver", "daisy chain", "well-known", "don't"
const WORD_RE = /^[A-Za-z]+(?:[ '-][A-Za-z]+)*$/;
const CONTROL = /[\u0000-\u001f\u007f]/g;

// a word or short phrase: trimmed, single spaces, lower case, at most 40 characters
function cleanWord(x) {
  if (typeof x !== "string") return null;
  const w = x.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
  if (!w || w.length > 40 || !WORD_RE.test(w)) return null;
  return w;
}

// the words of a story: 1 to 6 words, each acceptable; a word given twice counts once
function cleanWords(arr) {
  if (!Array.isArray(arr) || arr.length < 1 || arr.length > 6) return null;
  const out = [];
  for (const x of arr) {
    const w = cleanWord(x);
    if (!w) return null;
    if (!out.includes(w)) out.push(w);
  }
  return out;
}

// the optional topic of a story: "" when there is none; at most 40 characters of Hebrew or English letters, digits, spaces and . , ' -
// (no quotation marks, so it can never break out of the quoted line in the prompt)
function cleanTopic(x) {
  if (x === undefined || x === null || x === "") return "";
  if (typeof x !== "string") return null;
  const t = x.normalize("NFC").replace(CONTROL, " ").trim().replace(/\s+/g, " ");
  if (t.length > 40 || !/^[֐-׿A-Za-z0-9 ',.-]*$/.test(t)) return null;
  return t;
}

// the note of a "this answer is wrong" request: 1 to 200 characters of any text
function cleanNote(x) {
  if (typeof x !== "string") return null;
  const t = x.normalize("NFC").replace(CONTROL, " ").trim().replace(/\s+/g, " ");
  if (t.length < 1 || t.length > 200) return null;
  return t;
}

module.exports = { cleanWord, cleanWords, cleanTopic, cleanNote };
