// Slay the Word — Tailwind theme extension.
// Merge into tailwind.config.js:  theme: { extend: require('./tailwind.colors.js') }
module.exports = {
  colors: {
    stw: {
      cream: "#FBF6F0",
      white: "#FFFFFF",
      blush: "#F4D9D5",
      "blush-soft": "#FAEDEA",
      rose: "#D9837E",
      "rose-deep": "#A4524D",
      sage: "#A9C2A3",
      "sage-soft": "#EEF3EB",
      "sage-deep": "#5F7F58",
      ink: "#3A3548",
      "ink-muted": "#5E5870",
      line: "#EDE3DC",
      track: "#F1E9E4",
      "wrong-border": "#E8B9B4",
    },
  },
  fontFamily: {
    display: ["Fredoka", "Rubik", "system-ui", "sans-serif"],
    body: ["Rubik", "system-ui", "sans-serif"],
  },
  borderRadius: {
    "stw-sm": "14px",
    "stw-md": "16px",
    "stw-lg": "24px",
  },
};
