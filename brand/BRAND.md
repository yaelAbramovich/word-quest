# Slay the Word — brand kit

Instructions for Claude (or any developer) applying this brand to the app.
The app teaches English vocabulary from words the user chooses, through games.
The brand is soft, calm and friendly, for all ages.

## What to do

1. Copy this whole folder into the project (for example `assets/brand/` or `public/brand/`).
2. Load the colors and fonts: import `tokens/colors.css` once at the app root,
   or for Tailwind merge `tokens/tailwind.colors.js` into the theme. `tokens/tokens.json`
   has the same values for native apps (React Native, Flutter, Swift, Kotlin).
3. Replace the app's colors with the brand roles below. Don't keep old brand colors.
4. Put the logo in the header or splash screen: `logo/wordmark.svg`
   (on dark backgrounds use `logo/wordmark-on-dark.svg`).
5. Set the app icon and favicons (table below).
6. Don't redraw, recolor or re-type the logo. Use the files as they are.
   The text in the SVGs is already converted to shapes, so they don't need the font.

## Files

| File | Use |
|---|---|
| `logo/wordmark.svg` / `.png` | Full logo "slay the word" on light backgrounds |
| `logo/wordmark-on-dark.svg` / `.png` | Full logo on ink or dark backgrounds |
| `logo/wordmark-tagline.svg` / `.png` | Logo with the tagline under it, for the splash screen, onboarding and landing page |
| `logo/wordmark-tagline-on-dark.svg` / `.png` | Logo with tagline on dark backgrounds |
| `icon/icon.svg`, `icon-512.png`, `icon-192.png` | App icon with rounded corners (web app manifest, in-app use) |
| `icon/icon-square.svg`, `icon-1024.png` | Square, opaque icon for App Store / Play Store / Expo `icon` (the store rounds the corners) |
| `icon/apple-touch-icon.png` | 180×180, `<link rel="apple-touch-icon">` |
| `favicon/favicon.svg`, `favicon.ico`, `favicon-32.png`, `favicon-16.png` | Browser tab icon. A simplified bubble, made to read at 16–32 px |

Web `<head>`:

```html
<link rel="icon" href="/brand/favicon/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/brand/favicon/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/brand/icon/apple-touch-icon.png">
<meta name="theme-color" content="#FBF6F0">
```

Web app manifest icons: `icon/icon-192.png` and `icon/icon-512.png`, `background_color` and
`theme_color` `#FBF6F0`.

## Tagline

**Say it. Play it. Slay it.**

Use the logo-with-tagline files on the splash screen, the first onboarding screen and any
landing or store page. In the app header use the plain wordmark, without the tagline.
When the tagline appears as live text (app store text, a subtitle, a share message), write it
exactly so: three short sentences, capital S/P/S, a period after each. In styled text, set it in
Rubik 500 with "Say it. Play it." in Ink muted and "Slay it." in Rose deep.

## Colors

| Name | Hex | Role |
|---|---|---|
| Cream | `#FBF6F0` | Main background |
| Blush | `#F4D9D5` | Soft surfaces, cards, highlighted areas, icon background |
| Rose | `#D9837E` | Accent: decorations, illustrations, the logo's bubble and lines. **Not for body text** (contrast 2.6:1 on cream) |
| Rose deep | `#A4524D` | Links, primary buttons, rose-colored text (5.0:1 on cream) |
| Sage | `#A9C2A3` | Secondary accent: correct answers, progress, "word learned" |
| Ink | `#3A3548` | Main text, outlines, icons (11:1 on cream) |
| Ink muted | `#5E5870` | Secondary text (6.3:1 on cream) |
| Border | `#E8DDD6` | Dividers and card borders |

Primary button: background Rose deep, text Cream. Secondary button: Blush background, Ink text.
Wrong answer feedback: Rose deep (not a harsh red). Correct answer: Sage, with Ink text on it.

## Type

- **Fredoka** (600 for headings, 400–500 for large friendly text): titles, game scores, big numbers.
  Fredoka has no Hebrew letters.
- **Rubik** (400 / 500 / 700): body text, buttons, inputs. Rubik supports Hebrew, so use it
  for any Hebrew text, including Hebrew headings.

## Style

Rounded and calm: corner radius 10 / 16 / 24 px, soft blush surfaces, thin ink outlines
(like the speech bubble). No gradients, no harsh shadows, no neon colors.
The speech bubble with three small "wow" lines is the brand's signature. It can be reused
small, in rose, to celebrate a word the user has mastered.

## Logo rules

- Keep clear space around the logo at least the height of the bubble.
- Minimum width of the full wordmark: 120 px. Below that, use the icon alone.
- Don't stretch, rotate, outline, add shadows or change the colors.
