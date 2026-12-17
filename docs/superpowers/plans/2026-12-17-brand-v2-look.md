# Slay the Word brand v2: the new look Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every screen of the app look like the approved reference `brand/screens/quiz-screen.png`, using only the colors, fonts, icons, logo and rules of the brand kit v2 (`brand/BRAND.md`), without changing how any game works.

**Architecture:** Static site, no build step. All colors live in one `:root` block of `style.css` (the kit's `--stw-*` tokens); every other rule uses `var(--stw-…)`. Emoji are replaced by thin line icons from one small file, `icons.js` (`window.wqIcon(name,size)` returns an inline SVG string); static markup in `index.html` carries the same SVGs inline. The brand fonts are local files in `brand/fonts/`. Tests guard the colors, fonts, logo, icons, the quiz-screen geometry (compared with the reference HTML rendered in the same browser) and "no emoji anywhere".

**Tech Stack:** plain HTML/CSS/JS, Node + Playwright Chromium (`tests/helpers.js`), Firebase Hosting staging script `scripts/stage-site.js`.

**Spec:** `brand/BRAND.md` (kit v2, "App screens" section), `brand/screens/quiz-screen.png` (the look) and `brand/screens/quiz-screen.html` (exact sizes and colors). The user's own instructions for this work (2026-12-17, verbatim):
1. Replace all app colors with the tokens in `tokens/colors.css`. Remove any color that isn't listed there.
2. Restyle the quiz screen to match `screens/quiz-screen.png` exactly, following the "App screens" rules in BRAND.md.
3. Apply the same style to all the other game screens (crossword, word search, hangman, flashcards, word list).
4. Replace the emoji icons with thin line icons, as described in BRAND.md.
5. Use `logo/wordmark-header.svg` in the header, 40 px high, top right.
6. Set the app icon and favicon from the kit.
7. When done, show a screenshot of the quiz screen next to `screens/quiz-screen.png` so they can compare.
The user also said the v2 colors REPLACE every palette suggested earlier in this conversation (rose and mushroom, sage mist, oat and clay, sage and butter, dusk blue, terracotta): none of those may appear.

**What this plan replaces:** the 2026-12-16 plan `2026-12-16-brand-new-look.md`. Its Task 1 (tests first, commit 4d8f0fa) and Task 2 (kit files, fonts, icons, head, manifest, staging; commits 988f911 and 16ecdd8) are DONE and stay. Everything in it about the palette, the approved color list, the `:root` variable names, the header and Tasks 3-5 is replaced by this plan.

## Global Constraints

- Branch `brand-new-look` (stacked on `firebase-fill-in`). Never merge, never push, never deploy. Commit on the branch only.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Hebrew UI text keeps neutral forms (no gendered forms). No game logic changes. No `localStorage` key changes (`wq*`). The AI fill-in, sign-in and backup features keep working exactly as they do today.
- The logo files, icon and favicon are used byte for byte (never redrawn, recolored, stretched, shadowed). Header logo: `brand/logo/wordmark-header.svg`, **40 px high**, width auto, at the **right** edge (RTL start). Never add the tagline anywhere else on game screens (it is inside the header logo).
- No black, no pure grey, no saturated red or green, no gradients, no shadows (`box-shadow` is `none`, no `filter: drop-shadow`, no `text-shadow`). A modal backdrop may use `rgba(58,53,72,α)`.
- No `opacity` tricks to fake a color (disabled controls use token colors).
- Run shell snippets with `bash -c` (default shell is zsh). There is no `timeout` command on this Mac.
- The machine can be very slow (load average 50+) or asleep: test runs can take many minutes. Start long runs in the background with a log file, wait with an `until grep -q "^exit=" log` loop, and report from the log itself (read it, check its modification time). Never start a second copy of a run that is still going. A browser that fails to launch or a "browser has been closed" crash under load is not a code failure: rerun that one file alone and say so plainly.
- Never put keys, tokens or passwords anywhere. Never commit scratch files, a `private/` folder or anything from `Downloads`. Add files by exact path (never `git add -A` / `.`).
- Scratch folder `$S` = `/private/tmp/claude-502/-Users-yael-a-codeProjects/e769f773-6f88-46c4-8a73-b36430621f68/scratchpad` (kit v2 unpacked read-only at `$S/brand-kit-v2/slay-the-word-brand/`; the repo copy is `brand/`).

## The approved colors (the test enforces exactly these)

From `brand/tokens/colors.css`, copied into `style.css` `:root` with the SAME names (without the Google Fonts `@import` line):

| Token | Hex |
|---|---|
| `--stw-cream` | `#FBF6F0` |
| `--stw-white` | `#FFFFFF` |
| `--stw-blush` | `#F4D9D5` |
| `--stw-blush-soft` | `#FAEDEA` |
| `--stw-rose` | `#D9837E` |
| `--stw-rose-deep` | `#A4524D` |
| `--stw-sage` | `#A9C2A3` |
| `--stw-sage-soft` | `#EEF3EB` |
| `--stw-sage-deep` | `#5F7F58` |
| `--stw-ink` | `#3A3548` |
| `--stw-ink-muted` | `#5E5870` |
| `--stw-line` | `#EDE3DC` |
| `--stw-track` | `#F1E9E4` |
| `--stw-wrong-border` | `#E8B9B4` |

Plus the kit's semantic roles (`--stw-bg`, `--stw-surface`, `--stw-text`, `--stw-text-muted`, `--stw-border`, `--stw-tab-active`, `--stw-button`, `--stw-on-button`, `--stw-progress`, `--stw-progress-track`, `--stw-chip`, `--stw-feedback`, `--stw-correct-bg`, `--stw-correct-border`, `--stw-correct-mark`, `--stw-wrong-bg`, `--stw-wrong-border-color`, `--stw-wrong-mark`, `--stw-link`), the fonts (`--stw-font-display`, `--stw-font-body`) and the radii (`--stw-radius-sm:14px`, `-md:16px`, `-lg:24px`, `-pill:999px`) exactly as in the kit file. **No other color anywhere** (no derived tints, no `#F1E9E4` written as a hex outside `:root`: use `var(--stw-track)`). Colored text may only use ink, ink-muted, rose-deep (✕, links, error words) or sage-deep (✓). The card border is `1px solid var(--stw-track)`.

## The look (applies to EVERY screen; the quiz is the reference)

Layout RTL. Page: background cream, padding `20px 16px` (top plus the safe-area inset), 16 px between blocks, max width 680 px centred (as today).

- **Header**: `img.wordmark` (`brand/logo/wordmark-header.svg`, `height:40px;width:auto`, alt text `slay the word. Say it. Play it. Slay it.`) at the right; at the left two icon buttons (sound `#mute`, profile `#acct` when shown): 44x44, white, `1.5px solid var(--stw-line)`, radius 14, gap 8, ink line icon 22 px. The old `.logo` box, the visible `h1` and the subtitle are gone. Keep a visually hidden `h1.sr-only` "Slay the Word".
- **Game tabs** (6): one row of equal buttons, 62 px high, gap 6, radius 14, white, `1.5px solid var(--stw-line)`, a 20 px line icon above an 11 px Rubik 500 label in ink-muted. Active tab: blush fill, no border, label ink, weight 600. Icons: crossword, search, hangman, quiz, cards, list (exact SVGs below).
- **Card**: white, radius 24, `1px solid var(--stw-track)`, padding `20px 18px`, gap 14 between its blocks.
- **Chip**: pill, `blush-soft` fill, 13 px ink text weight 500, padding `5px 12px`. Counter beside it: 13 px ink-muted.
- **Progress bar** (every progress bar in the app): 6 px high, pill, `track` background, `rose` fill.
- **Big English word** (`.word`): Fredoka 600, 44 px, line-height 1.1, ink, centred, LTR.
- **Question line**: Rubik 500, 17 px, ink-muted, centred.
- **Answer buttons**: full width, 56 px high, radius 16, `1.5px` border, 17 px ink text, right aligned, the mark (✕/✓ text glyph, 18 px, `aria-hidden`) on the left. Default: white fill, `line` border. Wrong (chosen): `blush-soft` fill, `wrong-border` border, ✕ in rose-deep. Correct: `sage-soft` fill, `sage` border, ✓ in sage-deep.
- **Feedback box**: `cream` fill, radius 16, padding `14px 16px`; title Rubik 600 15 px ink; the example sentence 15 px italic ink-muted, LTR, left aligned.
- **Main button** (next, save, start, add, check, send): full width, 56 px, radius 16, `blush` fill, no border, Rubik 600 17 px ink.
- **Secondary button**: white fill, `1.5px solid var(--stw-line)`, radius 16 (14 for small ones), Rubik 500, ink; min height 44 px. **Disabled**: `track` fill, ink-muted text, no opacity.
- **Inputs / textareas / selects**: white, `1.5px solid var(--stw-line)`, radius 14, Rubik 16 px ink; focus: `outline:2px solid var(--stw-rose-deep);outline-offset:2px` (no shadow).
- **Success / error / info boxes**: success = sage-soft fill + sage border + ✓ sage-deep; error = blush-soft fill + wrong-border + ✕ rose-deep; info/note = cream fill. Radius 16. A state is never shown by color alone (keep the mark or text).
- **Sheets and dialogs** (sign-in, report, backup, prompts): white, radius 24, `1px solid var(--stw-track)`, backdrop `rgba(58,53,72,.4)`.
- **Type**: Rubik for all UI and Hebrew (400/500/600). Fredoka only for the big English word (`.word`), the revealed letters of hangman and big numbers/scores. Every Fredoka rule lists Rubik after it.
- **Screens**:
  - Crossword: cells white with `1.5px solid var(--stw-line)`, radius 10, Rubik 600 letters; cells of the chosen word: `blush-soft`; the current cell: `blush` with a 2 px `rose` border; correct: `sage-soft` + `sage` border; wrong: `blush-soft` + `wrong-border` border and a rose-deep letter, dashed border (not color alone); hinted: `sage-soft` + dashed `sage`. Clue box: cream, radius 16.
  - Word search: cells cream, Rubik 600 letters, radius 8; selecting: `blush` fill + rose border; found words (ALL of them, no per-word colors): `sage-soft` fill + `sage` border; hint pulse blush-soft to blush; word chips: white + line border, found = `sage-soft` + sage border + ✓ (sage-deep). The seven pastel colors `.f0`..`.f6` are removed.
  - Hangman: gallows ink strokes, the man in `rose`; lives as heart line icons (kept = solid ink outline, lost = dotted outline); letter blanks with a `rose` underline, revealed letters Fredoka; keyboard keys white + line border, hit = `sage-soft` + sage border, miss = `blush-soft` + `wrong-border` + rose-deep text with line-through.
  - Flashcards: the card like the quiz card; the three answer buttons: "didn't know" in the wrong style, "almost" in the default (white) style, "knew it" in the correct style; the summary uses chips, the progress bar and a main button.
  - Words tab (word list + add form): rows are white cards with the card border and radius 24 (inner rows radius 16), toggles are secondary buttons, badges are chips, the add-form rows use inputs as above, group cards the same; the meter (`addwords.js` line about `col`) uses sage / rose / rose-deep as FILL colors only.
  - Celebration rain: no emoji; small round and rounded-square shapes (inline SVG or CSS) in `rose`, `blush` and `sage`.
- **Pronunciation buttons** (the speaker next to words) stay, as 44x44 icon buttons (white, line border, radius 14, sound icon in ink); they are an app feature the reference does not show: keep them out of the way and do not change the reference parts of the quiz layout above them.

## Quiz screen decisions (added 2026-12-17 after the tests-first report; they fill the gaps between the reference and the real game)

The real quiz is endless, has four question types, and keeps its settings (word group, "?" help, the four type buttons) at the top of the card, and its "next" button inside the card. The reference has a counter, a progress bar and the main button below the card. To match the reference WITHOUT changing the game:
1. **Chip**: class `qchip`, text `חידון · ` plus the label of the current type: meaning = `מה פירוש המילה`, context = `השלמת משפט`, reverse = `איזו מילה באנגלית`, listen = `האזנה`. **Counter**: class `qcount`, text `שאלה N מתוך 10`, where N is the number of the question in this visit to the tab modulo 10 (1, 2, ... 10, then 1 again). **Progress bar**: class `qprogress`, its first child is the rose fill, width `N*10%`. The quiz stays endless; there is no end-of-round screen and no new game rule.
2. **Question line**: class `prompt`, Rubik 500 17 px ink-muted, centred. For the meaning type the text is `מה פירוש המילה?` (the word is shown big above it). The other types keep their existing prompt text (including the sentence block of the context type) in the same style. The line "לחצי כדי לשמוע את ההגייה" under the word is removed (tapping the word still speaks it; the sound button stays).
3. **Main button below the card**: add `<div id="belowCard"></div>` right after the card (`#view`) in `index.html`. The quiz puts its main button `#next` ("לאתגר הבא ←", same id, same behavior, disabled until an answer is chosen: disabled look = `track` fill, ink-muted text) and its SETTINGS (the four type buttons and the word-group select with its "?" help, styled as small secondary buttons / select) into `#belowCard`, settings under the main button. `#belowCard` is emptied whenever the tab changes (and when the quiz re-renders) and stays empty on all other screens. The card top is then: chip row, progress bar, big word, sound button, question line, answers, feedback.
4. **Answers**: the app keeps its four options (the reference shows three); the extra one has the default style. The feedback box keeps the app's two messages (right / wrong) in the reference's style.
5. The pronunciation button sits centred under the big word, 44x44, white, line border, radius 14, `sound` icon (aria-label `השמעת מילה`).
6. Existing Hebrew UI copy that is gendered (for example `לחצי`, `בחרי`) is NOT changed in this work; only the strings named above change.

Test selectors the implementer must use (the tests look for these): `.qchip`, `.qcount`, `.qprogress` (first child = fill), `#qgame .word`, `#qgame .prompt`, `#qgame .answer`, `#feedback`, `#next`, `#belowCard`.

## The icons

`icons.js` (new, loaded first, before `common.js`, with the same `?v=` tag) defines `window.wqIcon(name,size)` returning `<svg class="ic" width="S" height="S" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">…</svg>` (default size 20) and `window.wqIconNames`. Icons take their color from CSS `color` (ink by default: `.ic{color:inherit}` and buttons are ink). Icon-only buttons keep or get an `aria-label`.

The **kit's own 8 icons** (paths exactly as in `brand/screens/quiz-screen.html`, copy them from there, do not retype):
`sound` (`M4 9h4l5-4v14l-5-4H4z` + `M17 9c1.5 1.5 1.5 4.5 0 6`), `profile`, `crossword`, `search`, `hangman`, `quiz`, `cards`, `list`.

**All other icons**: Lucide-style, same stroke, vendored as path data from the pinned package `lucide-static@0.469.0` (ISC license; fetch the SVG files from `https://cdn.jsdelivr.net/npm/lucide-static@0.469.0/icons/<name>.svg`; if that version does not exist, use `npm view lucide-static versions` and pick a version at least a month old, and write the version you used in the header comment of `icons.js` together with the ISC notice). Needed names: `volume-x` (as `sound-off`), `plus`, `trash-2` (as `trash`), `pencil`, `undo-2` (as `undo`), `save`, `lightbulb` (as `hint`), `eye`, `rotate-ccw` (as `refresh`), `arrow-down`, `arrow-right`, `play`, `hourglass`, `flag`, `sparkles`, `camera`, `upload`, `download`, `link`, `file-text`, `message-square`, `check`, `x`, `triangle-alert` (as `alert`), `book-open` (as `book`), `target`, `star`, `trophy`, `heart`.

**Emoji to icon (or text) mapping** (every one of these in `index.html`, `account.js`, `addwords.js`, `backup.js`, `cards.js`, `common.js`, `crossword.js`, `fillin.js`, `hangman.js`, `quiz.js`, `wordsearch.js`):

| Emoji | Becomes |
|---|---|
| 🔊 🗣️ | `sound` icon |
| 🔇 | `sound-off` |
| 👤 | `profile` |
| 🧩 🔎 🪢 🧠 🃏 📋 as tab icons | `crossword`, `search`, `hangman`, `quiz`, `cards`, `list` |
| 🔎 inside a search field or title | `search` |
| 💾 | `save` |
| ➕ ＋ | `plus` |
| 🗑 | `trash` |
| ✏️ | `pencil` |
| ↩ | `undo` |
| 💡 | `hint` |
| 👁 | `eye` |
| 🔄 🔁 ♻️ | `refresh` |
| ⬇ ➡ | `arrow-down`, `arrow-right` |
| ▶ | `play` |
| ⏳ | `hourglass` |
| 🚩 | `flag` |
| ✨ | `sparkles` |
| 📷 | `camera` |
| 📤 📥 | `upload`, `download` |
| 🔗 | `link` |
| 📝 📋 (in a title/summary) | `file-text` |
| 💬 | `message-square` |
| ✅ ❌ | `check`, `x` (ink; the state is also shown by the box style) |
| ⚠️ | `alert` |
| 📖 | `book` |
| 🎯 | `target` |
| ⭐ | `star` |
| 🏆 | `trophy` |
| ❤️ 🖤 (lives) | `heart` line icons: kept = solid outline, lost = dotted outline |
| 🎉 🎊 😢 🔥 🌱 🐢 🐇 | removed; keep the text. If one was the ONLY label of a control, give the control a Hebrew text label or an `aria-label` that says what it did (e.g. slow / normal speed) and use a fitting icon from the list |

`✓ ✕ ← ↩ ＋` that are plain text marks (answer marks, "next ←") stay as text. The test rule is `\p{Extended_Pictographic}`: none allowed in the UI, markup or app source (word data files `words.js` and `legacy-words.js` are exempt).

## File structure

- Create: `icons.js`, `tests/brand-screens.test.js`.
- Modify: `index.html` (header, tabs, `icons.js` tag first, versions), `style.css` (rewritten rules, same layout logic), `quiz.js`, `cards.js`, `common.js`, `hangman.js`, `crossword.js`, `wordsearch.js`, `addwords.js`, `backup.js`, `fillin.js`, `account.js`, `tests/brand.test.js`, and every existing test that matches an emoji text.
- Unchanged: `brand/` (already v2), `manifest.json`, `scripts/stage-site.js` (it already stages `icons.js` because `index.html` references it).

---

### Task 1: Tests first for v2 (they must FAIL now)

**Files:** Modify `tests/brand.test.js`; Create `tests/brand-screens.test.js`.

**Interfaces:** consumes `check`, `done`, `openApp` from `tests/helpers.js` and the scanners already in `tests/brand.test.js`. Produces the checks below. `node tests/run.js` picks the new file up by its name.

- [ ] **Step 1: `tests/brand.test.js` to v2.**
  - The approved list is exactly the 14 kit colors plus white (`#FFF`/`#FFFFFF`); delete the derived tints (`#E9F0E6 #EBC9C4 #F4EBE4 #4A6644` and the seven word-search tints) and the old variable-name check. Translucent colors: only `rgba(58,53,72,α)` or `rgba(255,255,255,α)` (as now).
  - New `:root` check: it defines every `--stw-*` color token with EXACTLY the hex of `brand/tokens/colors.css` (parse that file in the test; compare name by name), plus the radii and fonts tokens; hex colors appear only inside `:root`; every other rule uses `var(--stw-…)`. Rename the old checks 42/43 accordingly.
  - Fingerprints: keep the nine, add `brand/logo/wordmark-header.svg` = `3cc6bb60f144`, `brand/screens/quiz-screen.png` = `f0d8dea7db29`, `brand/screens/quiz-screen.html` = `fb7d2a4b97d7`, `brand/tokens/colors.css` = `d0b7385ff892`.
  - Header checks: `header img.wordmark` has `src` ending `brand/logo/wordmark-header.svg`, `alt` exactly `slay the word. Say it. Play it. Slay it.`, rendered height 40 px (±0.5), rendered width at least 120 px, its right edge within 1 px of (viewport width minus the 16 px page padding); the header buttons `#mute` and `#acct` (un-hidden for the measurement, as now) are 44x44, white, border `1.5px` in `--stw-line`, radius 14, and sit to the LEFT of the logo. Delete the old `120 px wide` / `kit file wordmark.svg` checks that name `wordmark.svg`.
  - Fonts: keep, plus "Fredoka only on `.word`, the revealed hangman letters and big numbers" (assert no `Fredoka` in the computed font of the tab labels, answer buttons, chips and inputs); the body font is Rubik; weights 400/500/600 are used (no 700).
  - Contrast scan: skip elements with `aria-hidden="true"` (decorative marks and icons) and `:disabled` controls (WCAG exempts inactive controls); keep `EXCEPTIONS` empty. Raise the hard watchdog from 4 to 15 minutes and print a progress line per state. Everything else in the scan stays (13 states, plus the new ones from `brand-screens.test.js` are NOT repeated here).
- [ ] **Step 2: `tests/brand-screens.test.js`** (house style like the other tests; `openApp` at 390x844):
  1. **Quiz against the reference.** Render `brand/screens/quiz-screen.html` in a second page of the same browser at 390x844 (abort the Google Fonts request so the test never needs the network; fixed-size boxes do not depend on the font). Put the app's quiz in the same state as the reference (a question with one wrong answer chosen and then the correct one shown; read how `tests/` do it). For each of these pairs read the geometry and computed style from BOTH pages and require equality within 1 px / exact colors: logo height; the two icon buttons (size, border width and color, radius, background); the 6 tabs (count, height 62, gap 6, radius 14, border 1.5 px line color, background white; the active one blush, no border); the card (left, width, radius 24, border 1 px track, background white, padding); the chip (height, radius, background); the progress bar (height 6, track and fill colors); the big word (font-family starts with Fredoka, weight 600, size 44, color ink); the question line (Rubik 500 17 px ink-muted); the three answers (height 56, radius 16, border 1.5 px, the three state colors exactly as in the reference, the marks' colors); the feedback box (background cream, radius 16, padding, title weight 600 15 px, sentence italic 15 px ink-muted); the main button (height 56, radius 16, blush, no border, Rubik 600 17 px ink). Vertical positions are compared only for the header, tabs, card top, chip, progress bar and word (the app adds a pronunciation button and has its own text lengths); say so in a comment.
  2. **No emoji anywhere.** Source scan: `index.html` and every non-test root `.js` except `words.js` and `legacy-words.js` contain no `\p{Extended_Pictographic}`; list every hit with file:line. Screen scan: on the 6 tabs and the states used by `brand.test.js`, no element text, `aria-label`, `title`, `placeholder` or `alt` has one.
  3. **Icons.** `window.wqIcon` exists and `wqIconNames` contains all names listed above; every `svg.ic` in every scanned state has `stroke-width` 1.8, `fill` none, round caps and joins, `stroke` `currentColor`, size 20 or 22 (24 allowed only where the plan says so); the computed color of an icon is ink or ink-muted; every `button` with no visible text has a non-empty `aria-label`; the 8 kit icons' `innerHTML` equals the kit's paths from `brand/screens/quiz-screen.html`.
  4. **The other screens follow the same rules.** With computed styles (find the real selectors by reading the app code and the existing tests): every progress bar is 6 px high with track and rose colors; the main buttons (`.next`, `.primary`, the flashcard summary button, the save button) are blush, 56 px, radius 16, Rubik 600 17 px ink; word-search found cells are `sage-soft` with a `sage` border and found chips too; the seven `.f0`..`.f6` rules are gone; crossword cell states (word, current, correct, wrong, hinted) have the fills, borders and dashes from "The look"; hangman keys (hit, miss) and the man's color; flashcard answer buttons use the wrong / default / correct styles; the Words tab cards have radius 24 and the card border; inputs have `1.5px` line borders, radius 14 and the focus outline; no element on any scanned screen has a non-`none` `box-shadow`, `text-shadow` or gradient background; no element has `opacity` between 0 and 1 except the transition states listed in an `OPACITY_OK` array that starts empty.
- [ ] **Step 3: run them and show they are red.** `brand.test.js` and `brand-screens.test.js` must FAIL on the missing new look and not crash or hang (a crash under load: rerun that file once, alone). All OTHER test files still pass: `node tests/run.js` in the background, read the log itself, and list which files fail.
- [ ] **Step 4: commit** only the two test files: `Brand v2: tests first (they fail until the new look is in)` plus the trailer.

### Task 2: Tokens, header, tabs, the quiz screen, the icon file (the style foundation)

**Files:** Create `icons.js`; Modify `index.html`, `style.css`, `quiz.js` (only what the quiz screen needs).

- [ ] **Step 1: `icons.js`** with the icon set above (kit 8 copied from the reference; the others vendored from the pinned Lucide version; header comment with source, version and ISC notice). `window.wqIcon` and `window.wqIconNames` as specified. Add `<script src="icons.js?v=60">` FIRST among the app scripts in `index.html`.
- [ ] **Step 2: `style.css`**: add the `:root` block (kit tokens, same names) and the `@font-face` rules for Rubik (latin + hebrew, weights `300 900`) and Fredoka (latin, `300 700`) using the files in `brand/fonts/` with the `unicode-range` lines from `brand/fonts/README.md` and `font-display:swap`. Then rewrite EVERY rule of the file to use `var(--stw-…)` colors and the look above (same selectors and layout logic; only colors, borders, radii, type, sizes and the header/tab styles change). Remove all gradients, shadows, opacity fades, the `.f0`..`.f6` rules and every color that is not a token. Replace the old variable names everywhere. Use CSS to give each state its look (the app's JS keeps adding the same classes).
- [ ] **Step 3: `index.html`**: new header (the wordmark `<img class="wordmark">`, the `h1.sr-only`, the two icon buttons with inline `sound` and `profile` SVGs and their `aria-label`s) and the 6 tab buttons with their inline kit SVGs above the label; keep `data-tab` values, ids and the `?v=60` tags for now (Task 6 bumps them). Keep the existing `<title>`, preloads and icons from Task 2 of the old plan.
- [ ] **Step 4: quiz**: make the quiz screen match the reference (markup classes may change in `quiz.js` only as far as needed: chip row with counter, progress bar, big word, question line, answers with the mark on the left, feedback box, main button; replace the emoji of `quiz.js` by `wqIcon`; the pronunciation button becomes the 44x44 icon button described above). Existing quiz tests that matched emoji text are updated to the new accessible names (`aria-label`) with the same meaning.
- [ ] **Step 4b: staging test.** `tests/stage-site.test.js` line 16 still requires `brand/logo/wordmark.svg` (written for the old header). The header now loads `brand/logo/wordmark-header.svg`, so change that name in the `need` list (this is the only edit to that file) and confirm `node tests/stage-site.test.js` ends `ALL PASS`. `brand/logo/wordmark.svg` is no longer staged and that is right.
- [ ] **Step 5: gates**: `node tests/brand-screens.test.js` section 1 (quiz against the reference) and the color/font/header/`:root` sections of `tests/brand.test.js` pass; every test file that was passing before still passes (run the whole suite in the background; fix or update only tests whose expectation is an emoji text or an old color/size, say which). Take 390x844 screenshots of the quiz (before answering, after wrong, after right) into `$S/brand-shots/` (never the repo).
- [ ] **Step 6: commit** `Brand v2: tokens, header, tabs, icons and the quiz screen` plus the trailer.

### Task 3: Emoji to icons, group A: `common.js`, `cards.js`, `hangman.js` (and the rest of `quiz.js`)

- [ ] Replace every emoji in these files using the mapping table (celebration emoji removed, confetti rain as shapes, lives as heart icons, speaker buttons as icon buttons). Restyle whatever markup these files build so it follows "The look" for flashcards (+ summary) and hangman (gallows, man, blanks, keys, lives). Update the existing tests of these screens (matching by `aria-label` or text without the emoji) and keep their meaning. Gate: the matching sections of `brand-screens.test.js` for flashcards and hangman pass, the whole suite passes, screenshots of flashcards (question, answer shown, summary) and hangman (start, a hit and a miss, win, loss) in `$S/brand-shots/`. Commit `Brand v2: flashcards, hangman and shared parts without emoji`.

### Task 4: Emoji to icons, group B: `crossword.js`, `wordsearch.js`

- [ ] Same method for these two games (cell states, clue box, hint and reveal and restart buttons as icons with labels, direction arrows, found-word chips with ✓, no per-word colors). Update their existing tests. Gate: crossword and word-search sections of `brand-screens.test.js`, whole suite, screenshots of both (start, selecting, found, hint) in `$S/brand-shots/`. Commit `Brand v2: crossword and word search`.

### Task 5: Emoji to icons, group C: `addwords.js`, `backup.js`, `fillin.js`, `account.js`

- [ ] Same method for the Words tab, the add-words form (rows, AI button with the `sparkles` icon and the `flag`, the "did you mean" bar as an error box, the report sheet), the backup window (export / import / restore buttons with `upload` `download` `save`) and the sign-in sheet. The AI fill-in, sign-in and backup behavior must not change; only look and icons. Update their existing tests (`fillin.test.js`, `account.test.js`, the add-form tests, backup tests). Gate: the Words tab sections of `brand-screens.test.js`, the whole suite, screenshots of the Words tab (list, a group, the add form with a row, an AI fill state, "did you mean", the report sheet, the sign-in sheet, the backup window) in `$S/brand-shots/`. Commit `Brand v2: words list, add form, backup and sign-in`.

### Task 6: Final pass

- [ ] Bump `?v=60` to `?v=61` (the 13 tags plus the new `icons.js` tag, so 14). `grep -c "v=61" index.html` prints 14 and `grep -c "v=60" index.html` prints 0. Run the whole suite and read the log itself: every file passes. Run `node scripts/stage-site.js` and check the staged list (icons.js, the header logo, the fonts, the icons). Commit `Brand v2: version 61`.

### Task 7: Lead review (not a helper)

- [ ] Git state, rerun the whole suite myself, `cmp` the staged files against the repo, read every screenshot against `brand/screens/quiz-screen.png`. Mutation proof: put a forbidden color, an emoji, a shadow, a Google Fonts link or a wrong logo height back on purpose and confirm the tests fail. Render the quiz screen of the app and the reference side by side in one image for the user.

### Task 8: Show the user, then only on their word

- [ ] Show the side-by-side quiz comparison and screenshots of the other screens in simple English, and name every choice made where the kit is silent (found-word colors, the pronunciation button, confetti, hearts for lives, Fredoka only for the big word).
- [ ] To see it on the iPhone WITHOUT replacing the live version: a Firebase Hosting preview address (`firebase hosting:channel:deploy brand-look --expires 7d --project slay-the-word`, pinned CLI 15.36.0). That publishes a website, so it needs the user's explicit yes at that moment. Sign-in and the AI button will not work there (not an approved address). Putting it on the real address and merging into `main` happen only on the user's explicit word, one at a time. Merge order: Step 4 (`firebase-fill-in`) first, then this branch. The iPhone Home-Screen icon and name only change after deleting and re-adding the Home-Screen app, which can erase saved words: make a backup in the app first.

### Task 9: Word search, one color per found word (the owner's decision, 2026-12-17)

**Decision (owner, after seeing mockups):** every found word in the word search gets its own color. The owner chose the 7 pastel colors of the OLD app's word search (their picture of the live app: tossing green, kettle blue, fling pink, giddy yellow, graze lavender, abide aqua, howl lime). These are NOT kit colors. They are allowed for the word search ONLY ("bright colors only, if needed, for this game"). This replaces the earlier choice "all found words look alike" (Task 4 and the plan's palette notes); every other screen stays on the 14 kit colors.

| word number (its place in the list) | token (in `:root`) | hex | old class |
|---|---|---|---|
| 0 | `--stw-ws-0` | `#C9F2D9` | f0 green |
| 1 | `--stw-ws-1` | `#CFE3FF` | f1 blue |
| 2 | `--stw-ws-2` | `#FFD9E6` | f2 pink |
| 3 | `--stw-ws-3` | `#FFE9BD` | f3 yellow |
| 4 | `--stw-ws-4` | `#E2D6FF` | f4 lavender |
| 5 | `--stw-ws-5` | `#C9F0F2` | f5 aqua |
| 6 | `--stw-ws-6` | `#E6F0B8` | f6 lime |

**Rules:**
- `style.css` `:root` gets ONE labeled group of these 7 tokens (comment: word search only, owner's choice, not part of the brand kit). Hex only inside `:root`, as everywhere.
- A found cell: `background` = the token of its word, `border-color` the same token (flat look, no ring), text ink. The chip of a found word: the same background and border, ink text. The chip's ✓ mark stays `--stw-correct-mark` (sage-deep) if the contrast scan passes (a mark needs 3:1), else ink; report which.
- Class names: found cells get `found w<N>`, found chips get `done w<N>` (N = 0..6, `% 7` for safety). The cell keeps the color of the word found LAST when two words share a letter.
- The selection (`.sel`) and the wrong-guess (`.miss`) looks must still show on top of a found cell; the hint pulse is unchanged.
- Colors are remembered per puzzle (`G.colors`, a new puzzle starts empty). Nothing else in the game logic changes.
- The 7 hexes appear in NO other file and NO other CSS rule. The `.js` and `.html` scans stay strict (kit colors only). The token scope check: `--stw-ws-N` may be used only in rules whose selector is `.ws.found.wN` or `.chip.done.wN` (and the matching `::before`).
- Version `?v=61` becomes `?v=62` on all 14 tags.

**Steps (helper, tests first):**
- [ ] **Step 1: tests first.** Update `tests/brand.test.js` (a narrow, explicit exception: the approved list for `style.css` is the kit's 14 plus exactly these 7 hexes, only as the `--stw-ws-0..6` tokens in `:root`; the "nothing but the kit's tokens" and "outside :root uses kit tokens" checks accept exactly those 7 names; new checks for the scope rule above; add self-checks that an 8th unlisted color or a ws token used in another rule is refused). Update `tests/brand-screens.test.js` (the word search section currently expects ONE found look: change it to the new rule). Add `tests/wordsearch-colors.test.js`: in the real app, find all 7 words by real drags; every word's cells and its chip have the computed background of its token (compare as rgb of the hexes above), the 7 are all different, ink text on each is at least 4.5:1, a shared letter has the later word's color, a new puzzle starts with no colors, a cell of a found word that is dragged over again still shows the selection. Run these: they must FAIL for the right reason (print which checks fail). Commit `Tests first: word search colors` plus the trailer.
- [ ] **Step 2: implement** in `wordsearch.js` and `style.css` (and version 62 in `index.html`) so the tests pass. Commit `Word search: one color for each found word` plus the trailer.
- [ ] **Step 3: gates.** The three test files above pass; then the WHOLE suite (`node tests/run.js`, in the background with a log, read the log itself) passes with 0 FAIL; `git status` clean; staged site check (`node scripts/stage-site.js` then compare with the repo) unchanged except version.

### Task 10: Lead review of Task 9 (not a helper)

- [ ] Git state, rerun the three files and the whole suite myself, mutation proof on a copy (one ws hex off by one digit, a ws token used in `.answer.correct`, an 8th color in `:root`, a ws hex written in `wordsearch.js`: all must be caught), screenshots of the REAL app with all 7 words found, compared with the owner's picture. Then show the user; deploy or preview only on their explicit yes.
