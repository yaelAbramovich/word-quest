"use strict";
// A pretend Claude for the tests: it answers from a list you give it, and writes down every question it was asked.
// It also builds answers that pass (or deliberately fail) the checks in functions/src/checks.js.

const COST = 0.0003;   // the cost of one pretend answer, in dollars

// a word answer that passes every check
function goodWord(w, change) {
  return {
    input_word: w, misspelled: false, did_you_mean: "", translation_he: "לרעוד", explanation_he: "לזוז קצת במהירות, בגלל פחד או קור.", other_meaning_he: "",
    sentences: [`I can see the ${w} in the room now.`, `She said the ${w} was very nice today.`, `We talked about the ${w} for a long time.`],
    ...(change || {}),
  };
}

// a story answer that passes every check (80 to 130 words, every group word used, short sentences, Hebrew only)
function goodStory(words, change) {
  const base = ["Tom went to the park with his dog.", "It was a sunny and warm day.", "The grass was green and soft.", "Tom sat down under a big tree.",
    "His dog ran after a small ball.", "A bird sang a happy song.", "Tom smiled and ate his apple.", "Then he saw something new.",
    "The sky was blue and clear.", "A cool wind moved the leaves.", "Tom felt calm and glad.", "His dog came back to him.",
    "They stayed there for a long time."];
  const en = base.concat(words.map((w) => `Tom saw a ${w} near the tree.`)).join(" ");
  const n = en.split(/\s+/).length;
  return { title: "A Day in the Park", story_en: en, story_he: Array(n).fill("מילה").join(" "), ...(change || {}) };
}

// script: a function (kind, input, feedback, callNumber) that returns an answer, or throws. Default: always a good answer.
function makeFakeClaude(script) {
  const calls = [];
  const pick = script || ((kind, input) => (kind === "word" ? goodWord(input) : goodStory(input.words)));
  const run = async (kind, input, feedback) => {
    calls.push({ kind, input, feedback });
    const data = await pick(kind, input, feedback, calls.length);
    return { data, usage: { input: 700, output: 300, cost: COST } };
  };
  return { word: (w, f) => run("word", w, f), story: (s, f) => run("story", s, f), calls };
}

module.exports = { makeFakeClaude, goodWord, goodStory, COST };
