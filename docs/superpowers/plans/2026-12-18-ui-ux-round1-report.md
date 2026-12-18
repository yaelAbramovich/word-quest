# UI/UX Round 1: morning report (filled in during the night)

Branch `ui-round1` (from `splash-start`). Plan: `2026-12-18-ui-ux-round1.md`.

## Progress

| Task | What | Status | Commit |
|---|---|---|---|
| 1 | Header, Settings panel, shared top bar | done | 7410176 |
| 2 | Words screen | done | e961222 |
| 3 | Flashcards | done | b77d5ac |
| 4 | Quiz | done | 62c26dd |
| 5 | Hangman | done | ff92bfa |
| 6 | Word search | done | a45a5e7 |
| 7 | Crossword | done | 3c6c518 |
| 8 | Text pass | done (8a games, 8b rest) | 6b5663d, c5690a7 |
| 9 | Version, full suite, screenshots, deploy | done, DEPLOYED | 9948d6c |

## Decisions taken where the list left room
- Task 8b: the long explanations went from 471 to 204 words in 18 places (statistics paragraph 72 to 25, backup text 38 to 12, reset text 25 to 11, restore question 64 to 23...). The daily limit stays written in all four story places (summary, group form, story screen, limit message). Gendered forms became neutral; the AI fill-in button now says מילוי עם AI. The AI server own Hebrew messages (for example its limit message) are unchanged because the AI function is not redeployed.
- Task 8: Text pass 8a: the five game help windows went from 340 to 106 Hebrew words (3 short lines or fewer each); messages, toasts and labels of the games shortened; gendered forms turned neutral (for example 'גלי מילה' became 'חשיפת מילה'). Words screen, settings, stories, sign-in texts are in 8b.
- Task 7: Crossword: the show-the-word button already existed (the eye, text 'גלי מילה'); it is now icon-only next to the clue, both are next to ?; the finish text was 'התשבץ הושלם!' / 'פתרת את כל התשבץ!' before and is now the banner 'מצאת את כל המילים!' on the board as you asked (it covers one row of the board). The J rule was applied to the crossword grid letters too.
- Task 6: Word search: the clue is an icon next to ?; the found-word title 'מצאת!', the 'מוצגות x מתוך y' line and the second finish line were removed; the voice button sits in the top-left corner of each chip; 'מצאת את כל המילים!' is a banner centered over the grid (it covers some letters, as asked: 'on the crossword').
- Task 6: The J: the letter J (only J) in the word search grid and in the hangman and crossword keyboards now uses the Fredoka font through an @font-face with unicode-range U+004A (a round curl); the other letters are pixel-identical. Needed a narrow change in brand-screens: the grid font stack starts with WqJ then Rubik.
- Task 5: Hangman lose animation: the rope swings loose, the figure drops onto a blush cushion, bounces twice and sits dizzy with three small stars and an 'אופס!' bubble; then the word shows big on a soft backdrop and the letters the player missed pop in one by one in rose (no motion with reduced motion).
- Task 5: Hangman win: the 'יפה מאוד!' banner is inside the drawing at the figure's feet; celebrate() with no message now draws only confetti (calls with a message are unchanged).
- Task 5: Known limit: at 320px wide the word-list select in the shared top bar is squeezed (three items in a row); fine from 375px up.
- Task 4: Quiz: controls are inside the white card above the question (next challenge, list and ?, the 4 game buttons); the pencil in the feedback of meaning/reverse/listen stays (you asked to remove it only in the context game); HELP.quiz one word changed (below the card -> above), the rest of the text is left for the text pass.
- Task 3: Flashcards bug root cause: the 'answer shown' flag was reset only when moving to the next card, so redrawing the same card (switching direction with the answer open) left it true and Show answer returned early; fixed by resetting it at the start of card().
- Task 3: Flashcards: the counter x/y shows the number of the current card; the small sentence-sound button was kept and sits with the pencil in a column at the left of the sentence; the direction button is one slim 40px row.
- Task 2: Words card: statistics are one 12px line joined by a bullet; cards are 36-62px shorter; the image button is a real button that opens the hidden file input; Save is hidden until a row exists.
- Task 1: Settings is a full-screen sheet built from addwords.js (voice, backup, reset moved there); header order is settings, profile, sound, all 40px; the settings icon is three sliders.

## Skipped or not finished, and why

## Final result
ALL DONE and DEPLOYED (hosting only) as you asked, after the whole suite passed: 52 test files, 1693 checks, 0 failures (log: scratchpad/ui1/t9/suite-final.log). Version 66. Live check on https://slay-the-word.web.app: all screens OK, no page errors, nothing sent to the AI server. The AI function was not touched.

Branches (not merged into main): story-buttons, then splash-start, then ui-round1 (this one, the live one). Merge in that order, only when you say so.

Deliberate-break spot checks: 7 of 7 caught (settings button removed; flashcards show-answer bug back; Save always shown; list taller than ?; hangman fall off; word-search banner in the list; crossword reveal button gone).
