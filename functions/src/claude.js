"use strict";
// The AI (Claude). It is given an Anthropic client, so the tests can give it one that never touches the internet.
// The call is the one that worked in ai-test/run.js on 3 December 2026: a fixed answer shape, low effort, a hard ceiling on the length.
const { zodOutputFormat } = require("@anthropic-ai/sdk/helpers/zod");
const rules = require("./rules");

const dollars = (model, u) => (u.input_tokens * model.price.in + u.output_tokens * model.price.out) / 1e6;
// the second try tells the AI what was wrong with the first answer
const fixNote = (feedback) => (feedback ? `\nYour last answer broke these rules. Fix them: ${feedback}` : "");

function makeClaude(client) {
  async function ask(kind, system, prompt, schema) {
    const model = rules.MODELS[kind];
    const res = await client.messages.parse({
      model: model.id,
      max_tokens: rules.MAX_TOKENS[kind],
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: { effort: rules.EFFORT[kind], format: zodOutputFormat(schema) },
    });
    if (res.stop_reason === "refusal") throw new Error("The AI declined this request.");
    if (!res.parsed_output) throw new Error(`The answer was cut off or not valid (stop reason: ${res.stop_reason}).`);
    return { data: res.parsed_output, stop: res.stop_reason, usage: { input: res.usage.input_tokens, output: res.usage.output_tokens, cost: dollars(model, res.usage) } };
  }
  return {
    word: (w, feedback) => ask("word", rules.WORD_SYSTEM, rules.wordPrompt(w) + fixNote(feedback), rules.WordSchema),
    story: (s, feedback) => ask("story", rules.STORY_SYSTEM, rules.storyPrompt(s.words, s.topic) + fixNote(feedback), rules.StorySchema),
  };
}

module.exports = { makeClaude, dollars };
