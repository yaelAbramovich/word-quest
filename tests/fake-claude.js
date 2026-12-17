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

// a story answer that passes every check, in the shape { title, sentences: [{ en, he }, ...] }:
// 12 sentences (more only if there are more than 6 words), about 90 to 100 English words, every group word used,
// no sentence over 14 words (the longest has 9), real Hebrew letters only in `he`, each `he` about as long as its `en`.
// Up to 6 group words, one in each "slot" sentence (every second sentence); the Hebrew of a slot sentence has no English word in it.
// `change` replaces any field of the answer.
function goodStory(words, change) {
  const plain = [
    ["Tom went to the park with his dog today.", "תום הלך לפארק עם הכלב שלו היום."],
    ["It was a sunny and warm day.", "זה היה יום שמשי וחם מאוד."],
    ["The grass was green and very soft.", "הדשא היה ירוק ורך מאוד."],
    ["Tom sat down under a big tree.", "תום התיישב על הדשא מתחת לעץ גדול."],
    ["His dog ran after a small red ball.", "הכלב שלו רץ אחרי כדור קטן ואדום."],
    ["A little bird sang a happy song.", "ציפור קטנה שרה שיר שמח מאוד."],
    ["Tom smiled and ate his sweet apple.", "תום חייך ואכל את התפוח המתוק שלו."],
    ["Then he saw something new and funny.", "אז הוא ראה משהו חדש ומצחיק."],
    ["The sky was blue and the air was clear.", "השמיים היו כחולים והאוויר היה צלול."],
    ["A cool wind moved the green leaves.", "רוח קרירה הזיזה את העלים הירוקים."],
    ["Tom felt calm and glad in the park.", "תום הרגיש רגוע ושמח מאוד בפארק."],
    ["His dog came back and they went home.", "הכלב שלו חזר אליו ושניהם הלכו הביתה."],
  ];
  const slot = [1, 3, 5, 7, 9, 11];
  const sentences = plain.map(([en, he]) => ({ en, he }));
  words.forEach((w, i) => {
    const s = { en: `Tom saw a ${w} near the old tree.`, he: "תום ראה משהו מוזר ליד העץ הישן." };
    if (i < slot.length) sentences[slot[i]] = s; else sentences.push(s);
  });
  return { title: "A Day in the Park", sentences, ...(change || {}) };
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
