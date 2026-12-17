# Splash Screen and "Open on Flashcards" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the app is opened from the iPhone Home Screen, a short branded splash (the logo with the sentence "Say it. Play it. Slay it.") fades in and out, and the app always opens on the flashcards.

**Architecture:** No new script file. A tiny inline script in `index.html`'s `<head>` decides (before the page paints) whether to show the splash: only in an installed Home-Screen app (`navigator.standalone` or `display-mode: standalone`) or when the address has `?splash`. A `#splash` element (the brand file `brand/logo/wordmark-tagline.svg` on the cream background) is drawn by CSS only (a fade animation) and removed when the animation ends. `common.js` always starts on the `cards` tab.

**Tech Stack:** plain JavaScript and CSS (no build step); Node + Playwright Chromium tests.

**Spec:** the design approved in chat on 2026-12-17 ("go ahead"), the brand guide (`brand/BRAND.md`: "On the splash screen and onboarding use `logo/wordmark-tagline.svg`") and the mockup (a private board in the session scratch folder: `splash/splash-board.png`).

## Global Constraints

- **Branch:** `splash-start`, created from `story-buttons` at `75fc106` (the Step 5 branch is what is live now, so this work must sit on top of it). Never merge, never push `main` unless the user says so. **Deploying the website** was approved by the user together with the design ("go ahead" to the question "should I deploy it as soon as it's built and verified, like we did for Step 5?"): deploy only after the assistant has verified everything itself, and say so in the report. Nothing on the AI server changes (no function deploy).
- **Brand rules still hold** (`tests/brand.test.js` must stay green): only `--stw-*` color tokens (no hex in `.js`/`.html`, none outside `:root` in the CSS), no shadows, no gradients, no emoji.
- **The splash never blocks the app:** `pointer-events:none`, so taps go through to the app underneath. It is decoration, shown for about 1.3 seconds.
- **Version:** all `?v=63` numbers in `index.html` become `?v=64` (15 tags, no new script file).
- **No new npm packages.** Tests run with Playwright from `/Users/yael_a/codeProjects/Playwright-TS-Docker/node_modules`. zsh note: wrap multi-line bash in `bash -c`; an unmatched glob aborts a zsh command; no `timeout` command; run long tests in the background with a log and wait with `until grep -q "^exit=" log`.
- **Commit messages** end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Reports to the user in simple English, "they/them".

## What the user approved

1. **Splash:** `brand/logo/wordmark-tagline.svg` centered (max 320 px wide, a little above the middle), on `--stw-cream`, nothing else. About 1.3 seconds: the cream is solid at once and the logo fades in (0.3 s), hold (about 0.7 s), the whole splash fades out (0.3 s). (Changed after the first real frames showed the app flashing through a fading-in cream.)
2. **When:** only in the installed Home-Screen app, or when the address has `?splash` (for checking on a computer). Not on every page load in Safari or on a computer.
3. **Start screen:** the app always opens on the flashcards (the `cards` tab, the screen with `התחלת סבב`). The app still saves the last tab while the person uses it (`wqTab`), but the saved tab is no longer used when the app starts.
4. **Reduced motion** (`prefers-reduced-motion: reduce`): no fade; the splash shows for 0.8 seconds and disappears.
5. **Not included:** the plain white screen iOS shows before any web app loads (needs one launch image for each iPhone size), a spinner, any text other than the logo file's own sentence, a tap to skip.

## Contract (tests and code use exactly these names)

- `index.html`: first child of `<body>`: `<div id="splash" aria-hidden="true"><img src="brand/logo/wordmark-tagline.svg" alt=""></div>`; an inline `<script>` in `<head>` that adds the class `splash-on` to `<html>` when the splash is due, removes the class and the element when the animation ends (`animationend`), and also after 1500 ms as a fallback.
- `style.css`: `#splash{display:none}`; `html.splash-on #splash{display:flex; position:fixed; inset:0; z-index:100000; background:var(--stw-cream); pointer-events:none; animation:stwSplash 1.3s ease both; ...}`; `@keyframes stwSplash` (opacity 1 from the very first frame until 77%, then 0 at 100%: the cream is solid at once, so the app never shows through) and `#splash img{animation:stwSplashLogo .3s ease both}` with `@keyframes stwSplashLogo` (opacity 0 at 0%, 1 at 100%: only the logo fades in; no animation on the image in reduced motion); `@media (prefers-reduced-motion: reduce){ html.splash-on #splash{ animation:stwSplashStatic .8s steps(1,end) both } }` with `@keyframes stwSplashStatic` (opacity 1 until the end, then 0). The image is at most 320 px wide, centered, a little above the middle.
- `common.js`: the `load` handler calls `showTab("cards")`, EXCEPT when `sessionStorage.wqStartOnce` names a tab: it is used once and removed, and a name that is not a tab is ignored (inside try/catch: if `sessionStorage` is not available the app opens on `cards`).
- `backup.js`: after a restore (the line that saves `wqTab` as `addwords`) and after a merge, also `try{ sessionStorage.setItem("wqStartOnce","addwords"); }catch(e){}` (inside its own try, so a failure there never fails the restore). Reason: after restoring a backup the app reloads and must show the Words tab, so the person sees what came back (found by the test helper; the existing backup tests pin it).

## File structure

| File | Change |
|---|---|
| `index.html` | the `#splash` element, the inline script, `?v=64` (15 tags) |
| `style.css` | the splash rules and the two keyframes (tokens only) |
| `common.js` | start on `cards`, unless `wqStartOnce` asks for another tab (once) |
| `backup.js` | after a restore or merge: also set `wqStartOnce` (2 places) |
| `tests/start-screen.test.js` | create |
| `tests/story.test.js` | the version check (L): `?v=63` becomes `?v=64` |
| `tests/stage-site.test.js` | the list of files that must be staged gets `brand/logo/wordmark-tagline.svg` |

### Task 1: Tests first (they must fail)

- [ ] `tests/start-screen.test.js` (same style as the other tests: `openApp`, `check`, `done`), with these checks: (a) the app opens on the flashcards even when `wqTab` was saved as `quiz` (tab button `[data-tab=cards]` has the class `active`, `#cdStart` is shown), and again after the person switched to `quiz` and reloaded; (b) the last tab is still saved while using the app (`wqTab` is `quiz` right after clicking the quiz tab); (c) in a normal browser there is no splash: `#splash` exists but is not displayed (`display:none`), `html` has no `splash-on` class, and the page is not covered; (d) in an installed app (a test init script that sets `navigator.standalone` to true): `html` has `splash-on`, `#splash` is displayed, covers the whole viewport, its background is cream (`rgb(251, 246, 240)`), `pointer-events` is `none`, `aria-hidden="true"`, it holds one `img` whose `src` ends with `brand/logo/wordmark-tagline.svg` and which has `alt=""`, the image is at most 320 px wide and the file really loaded (naturalWidth above 0), the animation name is `stwSplash` and the duration is `1.3s`; (e) tapping a tab button works while the splash is still showing; (f) the splash is gone about 1.5 seconds later: the element is removed and the class is gone, and the flashcards are visible; (g) `?splash` in a normal browser shows the splash too, and also removes it; (h) with reduced motion emulated (`page.emulateMedia({reducedMotion:"reduce"})`) the animation name is `stwSplashStatic` and the duration is `0.8s`; (i) no page errors in any of these; (j) `index.html` has 15 `?v=64` tags and no other number; the splash image path is in the staged files list of `scripts/stage-site.js`'s output for the real site.
- [ ] `tests/story.test.js` (check L) says `64`; `tests/stage-site.test.js` needs `brand/logo/wordmark-tagline.svg`.
- [ ] Run them, show they fail for the right reason, commit: `Tests first: splash and start screen`.

### Task 2: Build it

- [ ] `index.html`, `style.css`, `common.js` as in the contract. All of `tests/start-screen.test.js`, `tests/story.test.js`, `tests/stage-site.test.js`, `tests/brand.test.js`, `tests/brand-screens.test.js`, `tests/core.test.js` and `tests/starter-words.test.js` pass. Commit.

### Task 3: Lead review and deploy (the assistant)

- [ ] The whole suite from a fresh log (every file, 0 FAIL); deliberate breaks on a copy (splash shown in a normal browser; splash blocks taps; the start tab ignored; a hex color in the CSS; the old version number); real-app screenshots of the splash frame and the flashcards; staged site identical to the repo; deploy hosting only (`npx --yes firebase-tools@15.36.0 deploy --only hosting --project slay-the-word --non-interactive`); live check; report to the user. Merge only on the user's word "merge it" (Step 5's branch first, then this one).

---

## Revision 2 (2026-12-18): "three beats" (the user found the splash too sudden and chose version B of a motion demo)

- **Structure:** `<div id="splash" aria-hidden="true"><img class="sp-logo" src="brand/logo/wordmark.svg" alt=""><div class="sp-tag"><span class="sp-t1">Say it.</span><span class="sp-t2">Play it.</span><span class="sp-t3">Slay it.</span></div></div>`. (Not the single file with the sentence inside: the sentence is live text in the brand's own style, Rubik 500, "Say it. Play it." in `--stw-ink-muted`, "Slay it." in `--stw-rose-deep`.)
- **Motion (2.9 s in all):** the cream is solid at once; the logo `stwRise` .7s (after .1s) fades in and rises 14px, scale .96 to 1; `.sp-t1` `stwBeat` .45s after .8s; `.sp-t2` `stwBeat` .45s after 1.1s; `.sp-t3` `stwPop` .5s after 1.4s (scale 1.18 to 1); the whole `#splash` `stwSplash` 2.9s: opacity 1 until 83%, then 0 at 100%. Reduced motion: no animation on the logo or the sentence (visible at once), the splash shows .8s.
- **Fallback timer** in the head script: 3400 ms. **Version** `?v=65`.
