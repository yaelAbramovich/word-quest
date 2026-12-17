# Slay the Word — brand kit (v2)

Instructions for Claude (or any developer) applying this brand to the app.
The app teaches English vocabulary from words the user chooses, through games.
The look is soft and calm: mostly cream and white, with color only where it carries meaning.

**This version replaces any earlier brand colors, including other palettes suggested before
(beige, mushroom, greige, oat, clay, dusty sage buttons…). Use only the colors in this file.**

The target look is `screens/quiz-screen.png`. `screens/quiz-screen.html` is a static
reference of the same screen with the exact sizes and colors: match it, but build it with
the app's own components, don't paste the file into the app.

## What to do

1. Copy this whole folder into the project (for example `assets/brand/` or `public/brand/`).
2. Load the tokens: import `tokens/colors.css` once at the app root, or for Tailwind merge
   `tokens/tailwind.colors.js` into the theme. `tokens/tokens.json` has the same values for
   native apps.
3. Replace every old color in the app with the roles below. Remove colors that aren't listed.
4. Restyle the screens to match the quiz screen reference (rules under "App screens").
   Apply the same rules to the other game screens, not only the quiz.
5. Header logo: `logo/wordmark-header.svg` (logo with the small tagline), 40 px high.
6. App icon and favicons (table below).
7. Don't redraw, recolor or re-type the logo. The text in the SVGs is already shapes.

## Files

| File | Use |
|---|---|
| `logo/wordmark-header.svg` | **App header**: logo with "Say it. Play it. Slay it." tucked under it, starting just after the tail of the y. Show at 40 px high, top right (RTL) |
| `logo/wordmark.svg` / `.png` | Logo alone, on light backgrounds |
| `logo/wordmark-on-dark.svg` / `.png` | Logo alone, on dark backgrounds |
| `logo/wordmark-tagline.svg` / `.png` | Big logo with the tagline centered under it: splash screen, onboarding, landing page |
| `logo/wordmark-tagline-on-dark.svg` / `.png` | Same, on dark backgrounds |
| `icon/icon.svg`, `icon-512.png`, `icon-192.png` | App icon with rounded corners (web manifest, in-app) |
| `icon/icon-square.svg`, `icon-1024.png` | Square opaque icon for App Store / Play Store / Expo |
| `icon/apple-touch-icon.png` | 180×180, `<link rel="apple-touch-icon">` |
| `favicon/favicon.svg`, `.ico`, `-32.png`, `-16.png` | Browser tab icon (simplified bubble) |
| `screens/quiz-screen.png`, `.html` | The approved look of a game screen |

Web `<head>`:

```html
<link rel="icon" href="/brand/favicon/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/brand/favicon/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/brand/icon/apple-touch-icon.png">
<meta name="theme-color" content="#FBF6F0">
```

## Colors

| Token | Hex | Used for |
|---|---|---|
| cream | `#FBF6F0` | Page background, feedback box |
| white | `#FFFFFF` | Cards, answer buttons, tab buttons, icon buttons |
| blush | `#F4D9D5` | Active tab, main button ("לאתגר הבא") |
| blush-soft | `#FAEDEA` | Small chips (e.g. "חידון · מה פירוש המילה"), wrong-answer fill |
| rose | `#D9837E` | Progress bar fill, logo. Never for body text |
| rose-deep | `#A4524D` | ✕ mark, links, rose-colored text |
| sage | `#A9C2A3` | Correct-answer border |
| sage-soft | `#EEF3EB` | Correct-answer fill |
| sage-deep | `#5F7F58` | ✓ mark |
| ink | `#3A3548` | Main text, icons, the big English word |
| ink-muted | `#5E5870` | Secondary text, tab labels, question line, example sentence |
| line | `#EDE3DC` | Borders of tabs, answers, icon buttons |
| track | `#F1E9E4` | Empty part of the progress bar |
| wrong-border | `#E8B9B4` | Wrong-answer border |

Rules: no black, no pure grey, no saturated red or green, no gradients, no shadows.
Most of any screen is cream and white; blush, rose and sage appear only in small amounts.

## App screens (match `screens/quiz-screen.png`)

Layout is RTL (Hebrew). Page padding 16 px sides, 20 px top; 16 px between blocks.

- **Header**: `logo/wordmark-header.svg` at 40 px high on the right. On the left, round-square
  icon buttons (sound, profile): 44×44, white, 1.5 px `line` border, radius 14, ink line icon.
- **Game tabs**: one row of equal buttons, 62 px high, gap 6, radius 14, white with 1.5 px
  `line` border; line icon (20 px) above an 11 px label in ink-muted.
  Active tab: `blush` fill, no border, label ink and weight 600.
- **Icons**: thin line icons only (stroke 1.8, rounded caps, ink), e.g. Lucide.
  **No emoji and no colored icons anywhere.**
- **Card**: white, radius 24, 1 px `#F1E9E4` border, padding 20/18, gap 14.
- **Chip**: pill, `blush-soft` fill, 13 px ink text, weight 500. Question counter beside it,
  13 px ink-muted.
- **Progress bar**: 6 px high, pill, `track` background, `rose` fill.
- **Big word**: Fredoka 600, 44 px, ink, centered (English, so LTR).
- **Question line**: Rubik 500, 17 px, ink-muted, centered.
- **Answer buttons**: full width, 56 px high, radius 16, 1.5 px border, 17 px ink text,
  right-aligned; the mark (✕/✓) on the left.
  - Default: white fill, `line` border.
  - Wrong (chosen): `blush-soft` fill, `wrong-border` border, ✕ in `rose-deep`.
  - Correct: `sage-soft` fill, `sage` border, ✓ in `sage-deep`.
- **Feedback box**: `cream` fill, radius 16, padding 14/16. Title Rubik 600 15 px ink;
  example sentence 15 px italic ink-muted, LTR, left-aligned.
- **Main button** ("לאתגר הבא ←"): full width, 56 px, radius 16, `blush` fill, no border,
  Rubik 600 17 px ink text.

## Type

- **Rubik** for all UI text and anything in Hebrew (400 / 500 / 600).
- **Fredoka** only for the big English word and big numbers or scores. It has no Hebrew letters.

## Tagline

**Say it. Play it. Slay it.** In the app it lives in the header, as part of
`logo/wordmark-header.svg`; don't add it as separate text elsewhere on game screens.
On the splash screen and onboarding use `logo/wordmark-tagline.svg`.
As live text (store listing, share message) write it exactly so: three sentences, capital S/P/S,
a period after each. Styled: Rubik 500, "Say it. Play it." in ink-muted, "Slay it." in rose-deep.

## Logo rules

- Keep clear space around the logo at least the height of the bubble.
- Minimum width of the wordmark: 120 px. Below that, use the icon alone.
- Don't stretch, rotate, outline, add shadows or change its colors.
