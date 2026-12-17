# Slay the Word brand: new look Implementation Plan

> **SUPERSEDED IN PART (2026-12-17):** the palette, the approved color list, the `:root` variable names, the header and Tasks 3 to 5 of this plan are replaced by `2026-12-17-brand-v2-look.md` (brand kit v2). Tasks 1 and 2 below are done and stay.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the "Slay the Word" brand kit (colors, fonts, logo, app icon, favicon, app name) to the whole app, without changing how any game works.

**Architecture:** The app is a static site with no build step. All colors live in `style.css` (about 60 purple-based colors, one `:root` block), three colors in `addwords.js` line 194, and one `theme-color` tag in `index.html`. We replace the palette with the brand palette, add the brand fonts as local files (no request to Google), swap the header logo, icon and favicon files, and rename the app. A new test file guards the result (approved color list, fonts, logo, icons, contrast).

**Tech Stack:** plain HTML/CSS/JS, Node + Playwright Chromium tests (`tests/helpers.js`), Firebase Hosting staging script `scripts/stage-site.js`.

**Spec:** the brand kit `BRAND.md` (unpacked read-only at `$S/brand-kit/slay-the-word-brand/`, where `$S` is the session scratch folder) and the approved mockups (private Design Artifact https://claude.ai/artifact/AHva9GQk34qGditmTuXWKW, four screens). The user approved the design in chat on 2026-12-16 ("ok", plus "I am not sure I love the colors", so the colors must be easy to change later: all of them go through the variables in the `:root` block).

## Global Constraints

- Branch `brand-new-look`, stacked on `firebase-fill-in` (46b279a). Never merge, never push `main`, never deploy, never push at all. Commit on the branch only.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Hebrew UI text keeps neutral forms (no gendered forms). No game logic changes. No `localStorage` key changes (`wq*` stays).
- Do not redraw, recolor, re-type, stretch or add shadows to the logo; use the kit files byte for byte. Minimum wordmark width 120 px.
- No gradients. No harsh shadows. Corner radius 10 / 16 / 24 px. Wrong answer = Rose deep (never harsh red). Correct answer = Sage with Ink text.
- Never put keys, tokens or passwords anywhere. Never commit scratch files, the `private/` folder or anything from `Downloads`.
- Run shell snippets with `bash -c` (the default shell is zsh).
- Version tags: `?v=60` becomes `?v=61` on all 13 script/css tags in `index.html`.

## The approved color list (the test enforces it)

Brand (from the kit): `#FBF6F0` cream, `#F4D9D5` blush, `#D9837E` rose (decoration only, never text), `#A4524D` rose deep, `#A9C2A3` sage, `#3A3548` ink, `#5E5870` ink muted, `#E8DDD6` border, `#FFFFFF` white surface.

Derived, soft tints (allowed, named in `:root`): `#E9F0E6` sage-soft (feedback box), `#EBC9C4` blush-press (pressed buttons), `#F4EBE4` cream-soft (bar tracks), `#4A6644` sage-ink (green TEXT only, 6:1 on cream).

Word-search found-word tints (7 different ones so found words can be told apart): `#CFE0CA`, `#F4D9D5`, `#F1E3C8`, `#D6E3EA`, `#E4DCEB`, `#F9DCC4`, `#D3E6E0`.

Overlay scrim and any translucent color: `rgba(58,53,72,α)` (ink) or `rgba(255,255,255,α)` only.

Any other color in `style.css`, `index.html` or the app's `.js` files is a test failure.

## Old color to new color (how to translate `style.css`)

| Old meaning | Old colors | New |
|---|---|---|
| page background | `#f7f7fb` | cream `#FBF6F0` |
| cards, inputs | `#fff` | white with a 1 px `#E8DDD6` border, radius 24 (cards) / 10 (inputs), no shadow |
| main text | `#22223b` | ink `#3A3548` |
| secondary / muted text, `#999`, `#73738a` | | ink muted `#5E5870` |
| main purple (buttons, progress, hangman underline, tags) | `#6c5ce7`, `#a29bfe`, `#5644c5` | buttons: rose deep bg + cream text; progress fill: sage on cream-soft track; tags/chips: blush bg + rose deep text; hangman underline: rose deep |
| light purple surfaces and borders | `#eeebff`, `#f0eeff`, `#efecff`, `#b9b0ff`, `#c3bdf3`, `#d6d1ff` | blush surfaces; borders rose `#D9837E`; pressed = blush-press |
| neutral buttons, tracks | `#ececf3`, `#e3e3ee`, `#f4f4fa`, `#f7f7fb` (inside cards) | blush (buttons), cream-soft (tracks), cream (soft areas) |
| other grays and lines | `#cfcfe0`, `#dcdcea`, `#eee` | border `#E8DDD6` |
| green (right) | `#1f9d62`, `#eaf8f0`, `#d9f5e6`, `#dff5e8`, `#bfeccf`, `#c9f2d9`, `#14683f`, `#1f7a4d` | fill: sage; soft box: sage-soft; text: ink on sage fills, sage-ink where text sits on a light background |
| red (wrong) | `#d64c57`, `#b3303b`, `#9b2c36`, `#fff0f1`, `#ffe1e4`, `#ffe0e3`, `#fff6f7`, `#f3c9ce` | rose deep text/outline on a blush fill. Wrong must not rely on color alone: keep the existing mark or add a dashed outline |
| yellow / amber (active cell, win bar, selection, hint) | `#fff3b0`, `#e6b800`, `#fff4cf`, `#fff1d0`, `#8a5a00`, `#ffd966`, `#5a4200`, `#ffe27a` | active crossword cell: white with a 3 px rose-deep outline; word cells: blush fill + rose border; win bar: blush; word-search selection: rose deep fill + cream text; hint pulse: blush to rose |
| word-search found words `.f0`..`.f6` | seven pastels | the seven tints above, in that order |
| keyboard keys | hit `#bfeccf`, miss `#f3c9ce` + opacity | hit: sage + ink; miss: blush + rose-deep text + line-through, no opacity trick |
| shadows | `#20203b…` | remove (`none`); a focus ring `0 0 0 3px` in rose is allowed |
| `addwords.js:194` meter colors `#1f9d62` / `#e6a100` / `#d64c57` | | if used as a fill: sage / rose / rose deep. If used as TEXT: sage-ink / ink muted / rose deep |
| `index.html` `theme-color` | `#6c5ce7` | `#FBF6F0` |

Fonts: **Rubik** (400/500/700) is the body font for all Hebrew and for buttons, inputs and labels. **Fredoka** (600 headings, 400-500 large text) only for English words and numbers: `.word`, hangman letters `.hl`, crossword/word-search letters `.cx` `.ws`, keyboard keys `.key`, stats numbers. Every Fredoka rule must list Rubik after it (`font-family:Fredoka,Rubik,system-ui,sans-serif`) because Fredoka has no Hebrew letters.

Fonts are kept INSIDE the app (`brand/fonts/`), not loaded from Google: the right font shows at once, and no third party gets a request. Source: the Google Fonts CSS (`https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Rubik:wght@400;500;700&display=swap`, asked with a Safari user-agent) lists variable woff2 files. Download exactly these three (one variable file per script covers every weight):
- Rubik latin, Rubik hebrew (the `/* latin */` and `/* hebrew */` blocks of the `Rubik` family)
- Fredoka latin (the `/* latin */` block of the `Fredoka` family)

Save as `brand/fonts/rubik-latin.woff2`, `brand/fonts/rubik-hebrew.woff2`, `brand/fonts/fredoka-latin.woff2`. Write `@font-face` rules in `style.css` with the same `unicode-range` values Google gives, `font-weight` as a range (Rubik `300 900`, Fredoka `300 700`), `font-display:swap`. Both families are under the SIL Open Font License; add `brand/fonts/README.md` saying so and where the files came from.

## Fingerprints of the kit files (first 12 characters of SHA-1; the test must compare the copies in `brand/` to these)

```
2243c402e95c  brand/logo/wordmark.svg
c95c81cd354a  brand/logo/wordmark-on-dark.svg
ab157e2fbe72  brand/logo/wordmark-tagline.svg
376f6ba1627e  brand/icon/icon.svg
5ca9da6d9fef  brand/icon/icon-192.png
483a5a69c4ca  brand/icon/icon-512.png
f3e03f2d1314  brand/icon/apple-touch-icon.png
53ee3506edef  brand/favicon/favicon.svg
6a16cf80c267  brand/favicon/favicon.ico
```

## File structure

- Create: `brand/` (the whole kit folder copied as it is: `BRAND.md`, `logo/`, `icon/`, `favicon/`, `tokens/`), `brand/fonts/` (3 woff2 + README.md), `tests/brand.test.js`.
- Modify: `index.html` (head, header), `manifest.json`, `style.css`, `addwords.js:194`, `scripts/stage-site.js` (also follow `url(...)` in staged `.css` files), `tests/stage-site.test.js`, `tests/helpers.js` (serve `.woff2` as `font/woff2` and `.ico` as `image/x-icon`).
- Delete (git rm): `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (replaced by `brand/icon/*`).

## New `index.html` head and header (exact)

```html
<meta name="theme-color" content="#FBF6F0">
<meta name="apple-mobile-web-app-title" content="Slay the Word">
<link rel="manifest" href="manifest.json">
<link rel="icon" href="brand/favicon/favicon.svg" type="image/svg+xml">
<link rel="icon" href="brand/favicon/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="brand/icon/apple-touch-icon.png">
<link rel="preload" href="brand/fonts/rubik-hebrew.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="brand/fonts/rubik-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="brand/fonts/fredoka-latin.woff2" as="font" type="font/woff2" crossorigin>
<title>Slay the Word</title>
```

```html
<header>
  <h1 class="sr-only">Slay the Word</h1>
  <img class="wordmark" src="brand/logo/wordmark.svg" alt="Slay the Word" width="156" height="34">
  <div class="mini"> ...the two buttons exactly as they are today... </div>
</header>
```

`.sr-only` is the usual visually-hidden rule (position absolute, 1 px, clip). The old `.logo` box, the visible `h1` and the subtitle `<p>אוצר מילים בכיף</p>` are removed. The two header buttons become 44 x 44 px.

`manifest.json`: `name` and `short_name` = `Slay the Word`, `background_color` and `theme_color` = `#FBF6F0`, icons = `brand/icon/icon-192.png` (192x192), `brand/icon/icon-512.png` (512x512), `brand/icon/icon.svg` (any). Keep everything else.

---

### Task 1: Tests first (they must FAIL now)

**Files:**
- Create: `tests/brand.test.js`
- Modify: `tests/stage-site.test.js`, `tests/helpers.js`

**Interfaces:**
- Consumes: `check`, `done`, `openApp` from `tests/helpers.js` (`openApp({script,before,storage,...})` returns `{page,errors,close,...}`; read the file to see exactly what it returns).
- Produces: `tests/brand.test.js` with the sections below. `node tests/run.js` picks it up by its name.

- [ ] **Step 1: `tests/helpers.js`**: in `serve()`'s `types` map add `".woff2":"font/woff2"` and `".ico":"image/x-icon"`.
- [ ] **Step 2: `tests/stage-site.test.js`**: change the "stylesheet, manifest and every icon" check to require these files: `style.css`, `manifest.json`, `brand/icon/icon-192.png`, `brand/icon/icon-512.png`, `brand/icon/icon.svg`, `brand/icon/apple-touch-icon.png`, `brand/favicon/favicon.svg`, `brand/favicon/favicon.ico`, `brand/logo/wordmark.svg`, `brand/fonts/rubik-latin.woff2`, `brand/fonts/rubik-hebrew.woff2`, `brand/fonts/fredoka-latin.woff2`; and add a check that the old root files (`icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) are NOT staged. In the made-up-site section add: a stylesheet containing `src:url("fonts/a.woff2")` and `url('fonts/b.woff2?x=1#y')` stages `fonts/a.woff2` and `fonts/b.woff2`; `url(data:...)`, `url(https://...)` and `url(#frag)` are ignored; a `url(missing.woff2)` stops staging and names the file.
- [ ] **Step 3: `tests/brand.test.js`** with these sections (each `check` has a clear English name):
  1. **Head and manifest** (read files, no browser): `index.html` has `theme-color` `#FBF6F0`, `apple-mobile-web-app-title` `Slay the Word`, `<title>Slay the Word</title>`, the two `rel="icon"` links and the apple-touch-icon link exactly as above, three font preloads (with `crossorigin`); every file they name exists. `manifest.json`: name, short_name, both colors, three icons exist and the PNGs really are 192x192 and 512x512 (read the PNG header: width/height at bytes 16-23); `apple-touch-icon.png` is 180x180. The old root files `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` do not exist.
  2. **Brand files are untouched**: first 12 chars of SHA-1 of the nine files equal the fingerprints above.
  3. **Approved colors only**: scan `style.css`, `index.html` and every non-test `.js` in the repo root for `#rgb`, `#rrggbb` (and 8-digit) colors and `rgb(a)/hsl(a)` functions. Every color must be on the approved list (case-insensitive; `#fff` counts as white). `rgba` only as `rgba(58,53,72,α)` or `rgba(255,255,255,α)`. The failure message lists each offending color with its file and line. Also: no `gradient` in `style.css`; every `box-shadow` is `none` or a focus ring of the form `0 0 0 Npx <approved color>`.
  4. **Fonts are local**: `style.css` has `@font-face` for `Rubik` and `Fredoka` pointing at `brand/fonts/*.woff2` (files exist, start with the bytes `wOF2`); `font-display:swap`; no `fonts.googleapis.com` or `fonts.gstatic.com` anywhere in `index.html`, `style.css` or any `.js`. Every rule that uses `Fredoka` also lists `Rubik` after it.
  5. **In the browser** (`openApp`, 390x800): the header has `img.wordmark` that loaded (`naturalWidth>0`), rendered width >= 120 px, `alt="Slay the Word"`; no element with text `WQ` and no `.logo`; a `.sr-only` `h1` with text `Slay the Word`; `document.title` is `Slay the Word`; the two header buttons are at least 44 x 44 px. `getComputedStyle(document.body).fontFamily` starts with `Rubik`. After the page settles, `document.fonts` has loaded Rubik (hebrew + latin) and Fredoka (latin) faces (`status==="loaded"`). During the load there is no request to any host other than the local test server. Open the quiz and a flashcard: the English word element (`.word`) computes to a `font-family` starting with `Fredoka`.
  6. **Contrast scan**: for each of the 6 tabs (crossword, wordsearch, hangman, quiz, cards, addwords), and for the quiz after one right and one wrong answer, check every visible element that has its own text with at least one letter or digit. Compute the text color and the effective background (walk up to the first non-transparent background, blend alpha over white), and require a ratio of at least 4.5 (3.0 when the text is 24 px or larger, or 18.66 px and bold). Skip `.sr-only`, `disabled` buttons and elements with `opacity < 1` ancestors only if listed in an explicit `EXCEPTIONS` array at the top of the file; start with that array empty. The failure message lists selector, text, ratio.
  7. **Old palette is gone**: none of the old purple/red/yellow hexes from the table (`#6c5ce7`, `#a29bfe`, `#5644c5`, `#eeebff`, `#f0eeff`, `#b9b0ff`, `#22223b`, `#f7f7fb`, `#ececf3`, `#1f9d62`, `#d64c57`, `#e6a100`) appear in `style.css`, `index.html` or `manifest.json` or the root `.js` files (this is a readable duplicate of section 3 so the failure is easy to understand).
- [ ] **Step 4: run them and show they are red**: `bash -c 'cd /Users/yael_a/codeProjects/word-quest && node tests/brand.test.js; node tests/stage-site.test.js'`. Expected: many FAIL lines for the new look, no crash, no hang. All OTHER test files still pass: `bash -c 'cd /Users/yael_a/codeProjects/word-quest && node tests/run.js 2>&1 | tail -15'` should show only `brand.test.js` and `stage-site.test.js` failing.
- [ ] **Step 5: commit** only those three test files: `git add tests/brand.test.js tests/stage-site.test.js tests/helpers.js` then `git commit` with message `Brand: tests first (they fail until the new look is in)` plus the trailer.

### Task 2: Brand files, fonts, head, manifest, staging

**Files:**
- Create: `brand/` (copy of the kit), `brand/fonts/*`
- Modify: `index.html` (head only), `manifest.json`, `scripts/stage-site.js`
- Delete: the four old root icon files

- [ ] **Step 1**: copy the kit: `cp -R "$S/brand-kit/slay-the-word-brand" brand` (where `$S` is the scratch folder). Check the nine fingerprints with `shasum -a 1`. Do NOT copy `.DS_Store` or anything not in the zip listing (27 files).
- [ ] **Step 2**: download the three font files (see "Fonts" above). Write `brand/fonts/README.md`. Check each starts with `wOF2` and is under 200 KB.
- [ ] **Step 3**: `git rm` the four old icons. Edit the `index.html` head and `manifest.json` exactly as above. Keep `?v=60` for now (Task 3 bumps it).
- [ ] **Step 4**: `scripts/stage-site.js`: after collecting references from `index.html` and the manifest, for every collected file that ends in `.css`, read it and add every `url(...)` reference (single, double or no quotes; same `OUTSIDE` rules; strip `?` and `#`; resolve relative to the CSS file's folder). Keep the existing safety rules (missing file stops staging, nothing outside the repo, no absolute paths).
- [ ] **Step 5**: run `node tests/stage-site.test.js` (expect all PASS) and `node tests/brand.test.js` (sections 1, 2 and the font-file parts of 4 pass; color, header and contrast sections still fail, which is expected).
- [ ] **Step 6: commit** with message `Brand: kit files, local fonts, icons, favicon and manifest` plus the trailer.

### Task 3: Look: colors, fonts, header, version

**Files:**
- Modify: `style.css`, `index.html` (header + version tags), `addwords.js:194`

- [ ] **Step 1**: in `style.css` add the `@font-face` rules and a `:root` block with named variables (`--cream`, `--blush`, `--blush-press`, `--rose`, `--rose-deep`, `--sage`, `--sage-soft`, `--sage-ink`, `--ink`, `--ink-muted`, `--border`, `--surface`, `--cream-soft`, `--f0`..`--f6`, `--r-sm:10px`, `--r-md:16px`, `--r-lg:24px`). Every color rule in the file then uses these variables, so one edit in `:root` can change the whole look later. Replace the old variables (`--purple`, `--dark`, `--muted`, `--bg`, `--card`, `--green`, `--red`) everywhere. (A hex may appear only inside the `:root` block; the rest of the file uses `var(--…)`.)
- [ ] **Step 2**: translate every rule using the table above. Body font `Rubik,system-ui,sans-serif`. Fredoka only where listed. Buttons and inputs get `font-family:inherit`. Tabs: inactive = blush, active = white with a 2 px ink outline and bold label. Cards: white, 1 px border, radius 24. Primary buttons (`.next`, `.primary`) = rose deep + cream text, min height 48. Remove all shadows and gradients. Keep every layout rule, size and breakpoint as it is (this task changes colors, fonts, radii and the header only).
- [ ] **Step 3**: header: replace the old markup with the new one above and write the `.wordmark` and `.sr-only` rules; the header buttons 44x44. Remove the dead `.logo` / `header p` / `.hd` rules.
- [ ] **Step 4**: `addwords.js:194`: look at how `col` is used and change the three colors as the table says (keep the logic). Change nothing else in the file.
- [ ] **Step 5**: bump `?v=60` to `?v=61` (13 places in `index.html`). `grep -c "v=61" index.html` must print 13 and `grep -c "v=60" index.html` must print 0.
- [ ] **Step 6**: run the whole suite: `bash -c 'cd /Users/yael_a/codeProjects/word-quest && node tests/run.js 2>&1 | tail -40'`. Expected: 37 test files, all PASS, 0 FAIL. If the contrast scan finds a failing pair, fix the color in `:root` or the rule (never add to `EXCEPTIONS` without asking).
- [ ] **Step 7: screenshots for review**: with Playwright at 390x800 (and 390x844, device scale 2) take PNGs of: quiz (before answering, after a wrong answer, after a right answer), cards, crossword (with a word started), word search (with one found word), hangman (a few guesses), the Words tab with the add-words form open and one row typed, and the account sheet. Save them in the scratch folder under `brand-shots/` (NOT in the repo). Report the file paths.
- [ ] **Step 8: commit** `style.css`, `index.html`, `addwords.js` with message `Brand: the new look, version 61` plus the trailer.

### Task 4: Controller review (done by the lead, not a helper)

- [ ] Verify git state (branch, clean tree, three commits on top of 46b279a), rerun the whole suite myself, `cmp` the staged `dist/` files against the repo, read every screenshot, compare with the mockups, check `scripts/stage-site.js` output (file count, fonts included).
- [ ] Mutation proof: break the new look on purpose (a purple hex back in `style.css`, a Google Fonts link, the logo file changed, a text color too light) and confirm `brand.test.js` fails each time; restore.

### Task 5: Show the user, then only on their word

- [ ] Show the screenshots and the result in simple English. The user said they are not sure they love the colors: offer to change them (every color is one variable in `:root`).
- [ ] To see it on the iPhone WITHOUT replacing the live version, the plan is a Firebase Hosting preview address (`firebase hosting:channel:deploy brand-look --expires 7d --project slay-the-word`, pinned CLI 15.36.0): needs the user's explicit "yes" at that moment (it publishes a website). Sign-in and the AI button will not work on that preview address (it is not an approved address); it is only for looking.
- [ ] Putting it on the real address (`slay-the-word.web.app`, deploy) and merging into `main` happen only on the user's explicit word, one at a time. Merge order: Step 4 (`firebase-fill-in`) first, then this branch (it is stacked, so a fast-forward). Note for the iPhone: the Home Screen icon and name only change after deleting and re-adding the Home Screen app, which can erase the saved words: make a backup in the app first, and do it after the Step 2 "still signed in" morning check.
