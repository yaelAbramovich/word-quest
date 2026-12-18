# Fonts of the app (kept inside the app, not loaded from Google)

Both families are licensed under the SIL Open Font License 1.1 (https://openfontlicense.org).
The three files are Google Fonts' variable versions: Rubik with the weight axis `wght` from 300 to 900, and Fredoka with `wght` from 300 to 700. One file per script covers every weight.

The files are served from the app itself, so the right font shows at once and no third party gets a request.

Downloaded on 2026-12-17 from the Google Fonts CSS
`https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Rubik:wght@400;500;700&display=swap`
asked with a Safari user-agent (the same file is listed there for every weight of a family and script).

| File | Family and script | Source URL |
|---|---|---|
| `rubik-latin.woff2` | Rubik, `/* latin */` | https://fonts.gstatic.com/s/rubik/v31/iJWKBXyIfDnIV7nBrXyw023e.woff2 |
| `rubik-hebrew.woff2` | Rubik, `/* hebrew */` | https://fonts.gstatic.com/s/rubik/v31/iJWKBXyIfDnIV7nDrXyw023e1Ik.woff2 |
| `fredoka-latin.woff2` | Fredoka, `/* latin */` | https://fonts.gstatic.com/s/fredoka/v17/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWu89XgHPyh.woff2 |
| `lexend-j.woff2` | Lexend (OFL 1.1), only the letter J | made from https://fonts.gstatic.com/s/lexend/v26/wlpwgwvFAVdoq2_v-6QU82RHaA.woff2 with `pyftsubset --unicodes=U+004A --flavor=woff2` (1 KB) |

The `unicode-range` that Google gives for each file (use exactly these in the `@font-face` rules of `style.css`):

- `rubik-latin.woff2`:
  `U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD`
- `rubik-hebrew.woff2`:
  `U+0307-0308, U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F`
- `fredoka-latin.woff2`:
  `U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD`

Font weights in `@font-face`: Rubik `300 900`, Fredoka `300 700`. Use `font-display: swap`.

`lexend-j.woff2` is used by the `@font-face` named `WqJ` with `unicode-range: U+004A`. The letter grids and keyboards (word search, crossword, hangman keys) list `WqJ` before Rubik, so only the capital J comes from Lexend: a full-height J with a top bar and a clear hook. Every other letter stays Rubik. (The Fredoka J used in round 1 was small, sat low and had no top bar.)
