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
