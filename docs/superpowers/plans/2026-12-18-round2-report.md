# Round 2 report (2026-12-18), branch `ui-round2`, version 68

Not deployed. Waiting for the owner's yes (hosting v68 and the AI function).

## The owner's list (10 items + 1 bug)
1. Story title centered. 2. No direction button inside a story opened from the cards summary (CSS `:has`). 3. The letter J: a 1 KB Lexend J file (`brand/fonts/lexend-j.woff2`, font-face `WqJ`, Rubik's vertical metrics so it stands on the line). 4. Cards finish line centered. 5. Removed words: icon-only restore, delete next to the speaker. 6. Crossword new-puzzle button in the top bar, icon only. 7. Cards start screen: count line removed. 8. Hangman: 12 px under the top bar. 9. Word-search chips centered. 10. Word-card buttons centered.
Bug: a garbled Hebrew line ("wags") passed the server check because I had allowed 20% English letters; now zero (needs the AI function redeployed).

## New in this round (after the list)
- Stories kept on the phone for 24 hours (key `wqStories`, max 12, nothing on a server): list on the flashcards start screen, the same words again show the saved story (no AI call, no daily story used), "סיפור חדש" replaces it (counts as a daily story).
- Hangman win dance: rope swings off, the whole man drops, three jumps with arms up, stars, ends standing with arms up. CSS only; final pose drawn by CSS (reduced motion shows it at once). Banner "יפה מאוד!" moved to the top of the drawing.

## Tests
55 files. New: `round2`, `hangman-win`, `story-saved`. Updated for the new behavior: ai-engine, ai-story-checks, brand-screens, cards-round, cards-ux, crossword-ux, start-screen, story, story-view, words-compact, words-polish, wordsearch-ux. Last full run: only story and story-view failed (they assumed nothing is saved); both fixed and rerun green.

## Measured (idea 2: many words)
Desktop Chromium, custom words with a meaning and 2 sentences: Words tab opens in 0.2 s (100 words), 0.4 s (1,000), 0.9 s (3,000), 1.7 s (6,000); 270,000 page elements at 6,000. Games start fast at any size. Phone storage: 1.7 MB at 6,000 words (limit about 5 MB).
Fix when needed: show 50 cards at a time plus a search box.

## Open
- Bulk AI fill of the owner's words (script run from the owner's Terminal; needs the owner's yes and the backup file).
- "purring": needs the owner's description or screenshot.

## Round 3 (2026-12-19), version 69, on top of the same branch (not deployed)
1. Hangman: no sentence at the end of a game. The "יפה מאוד!" banner, the "אופס!" bubble and the title lines of the info card ("ניצלת את האיש!", "המילה הייתה:") are gone; a hidden line (`#hmStatus`, role=status, `.sr-only`) tells a screen reader. 2. Word search: a found word goes down the list (not-found words stay on top in their order, found ones follow in the order found); each chip has `data-i` = the word's own number (its colour). 3. Crossword: 8 px between the top bar and the board. 4. Removed words: line 1 = משפטים + הסבר (both always; an empty one is "(0)" and disabled), line 2 = return, delete, sound; both lines and the word + translation centered (class `gone`).
Tests: new `round3`; updated hangman-ux, hangman-win, words-polish, round2, words-ux-rows, wordsearch-ux, wordsearch-colors, brand-screens, start-screen, story (version 69). Last full run: 57 files; wordsearch-colors, wordsearch-ux and brand-screens failed because they took the chip at a position as "word number n"; fixed with `data-i`, rerun green.

## Round 4, version 70, same branch (not deployed)
1. Story error with 29 words: the log showed "Uses every group word" failing twice. Likely cause (not proven, the log has no words): phrases with a stand-in ("take something off") can never appear literally. Server checks (`exactRe`, `looseRe`) and both rulebooks now treat something / someone / somebody / somewhere / sth / sb / one's / oneself as 1 to 4 real words in that place, the other words in order; the phone highlighter does the same and lets every word of a phrase bend. The failure log now says how many words were missing (a count, never the words). NEEDS the AI function redeployed.
2. Word search: a word not found yet speaks when pressed (Enter/Space too); not in the challenge mode (Hebrew list). 3. Hangman: a word is never cut: one group (.hwd) per word on one line, the row wraps only between words, letters shrink (container query units, --wn/--wg) for a long word. 4. Word search: a found word pops out over the board (word, translation, colour), then flies to its chip; found chips newest first below the unfound ones; reduced motion: no flight. 5. Flashcards summary: button to make a group from the not-known / almost-known words (or add them to the existing group); the group option appears in the list at once.
Tests: new round4, wordsearch-fly, hangman-words, cards-group; updated ai-story-checks, round3, brand, brand-screens, start-screen, story. Last full run: 61 files, only brand.test failed (the flying copy's colour rule); fixed; brand, brand-screens (waits for the flight now), wordsearch tests rerun green.

## Round 5, version 71, branch `round5` (on top of main 902ff77; not deployed, not pushed)
1. Server: at 10:44 the AI returned cut-short stories (31-51 words, 4-7 sentences, last Hebrew sentence empty, 2 of 4 words missing) on 3 of 4 tries at effort "low" (the checks passed the JSON, so it was not a parse error). Stories now use effort "medium" and max_tokens 6000 (was 3000); the failure log adds how the AI stopped and how many tokens it wrote. NEEDS the AI function redeployed. Not proven to be the cure.
2. Story screen: a back button (arrow-left, 40 px) in the top LEFT corner, in every state (also waiting and error); in a group sheet it closes the sheet. A story that arrives after the person went back is saved to the 24-hour list. 3. No `סיפור` chip on a single story (the count stays; `סיפור 1 מתוך 2` stays for a series). 4. No cheer-up sentence at the end of any game: cards (`סיימת את הסבב`, `ידעת את כולן`), crossword and word search banners removed; the confetti stays; the cards summary keeps `ידעת x מתוך y` (its marker class is now .cdsum). 5. The pink Words-tab backgrounds are group members (`.cl li.wc.ingrp`, blush-soft): answered, nothing changed.
Also: the app records its own last 8 errors (key wqErrors, common.js) and Settings shows a copy/clear box only when there are some; a screen that fails to draw shows `משהו השתבש במסך הזה` + retry. A random-tap run (6,240 actions, awkward words) found 0 errors; the stuck group story could not be reproduced in desktop Chromium.
Tests: new round5, errors-log; updated cards-ux, cards-end, cards-round, scope-quiz-hangman-cards, round2, crossword-ux, wordsearch-ux, story, ai-claude, start-screen (v71). Last full run: 63 files; only story.test failed (a saved story for the same first six words skipped a call: a flake since round 2b); fixed, rerun twice green.
