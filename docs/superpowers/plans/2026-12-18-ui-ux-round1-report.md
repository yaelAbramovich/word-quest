# UI/UX Round 1: morning report (filled in during the night)

Branch `ui-round1` (from `splash-start`). Plan: `2026-12-18-ui-ux-round1.md`.

## Progress

| Task | What | Status | Commit |
|---|---|---|---|
| 1 | Header, Settings panel, shared top bar | done | 7410176 |
| 2 | Words screen | done | e961222 |
| 3 | Flashcards | done | b77d5ac |
| 4 | Quiz | done | 62c26dd |
| 5 | Hangman | pending | |
| 6 | Word search | pending | |
| 7 | Crossword | pending | |
| 8 | Text pass | pending | |
| 9 | Version, full suite, screenshots, deploy | pending | |

## Decisions taken where the list left room
- Task 4: Quiz: controls are inside the white card above the question (next challenge, list and ?, the 4 game buttons); the pencil in the feedback of meaning/reverse/listen stays (you asked to remove it only in the context game); HELP.quiz one word changed (below the card -> above), the rest of the text is left for the text pass.
- Task 3: Flashcards bug root cause: the 'answer shown' flag was reset only when moving to the next card, so redrawing the same card (switching direction with the answer open) left it true and Show answer returned early; fixed by resetting it at the start of card().
- Task 3: Flashcards: the counter x/y shows the number of the current card; the small sentence-sound button was kept and sits with the pencil in a column at the left of the sentence; the direction button is one slim 40px row.
- Task 2: Words card: statistics are one 12px line joined by a bullet; cards are 36-62px shorter; the image button is a real button that opens the hidden file input; Save is hidden until a row exists.
- Task 1: Settings is a full-screen sheet built from addwords.js (voice, backup, reset moved there); header order is settings, profile, sound, all 40px; the settings icon is three sliders.

## Skipped or not finished, and why

## Final result
(not finished yet)
