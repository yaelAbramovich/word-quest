// Slay the Word — Tailwind theme extension.
// Merge into tailwind.config.js:  theme: { extend: require('./tailwind.colors.js') }
module.exports = {
  colors: {
    stw: {
      cream: "#FBF6F0",
      blush: "#F4D9D5",
      rose: "#D9837E",
      "rose-deep": "#A4524D",
      sage: "#A9C2A3",
      ink: "#3A3548",
      "ink-muted": "#5E5870",
      border: "#E8DDD6",
    },
  },
  fontFamily: {
    display: ["Fredoka", "Rubik", "system-ui", "sans-serif"],
    body: ["Rubik", "system-ui", "sans-serif"],
  },
  borderRadius: {
    "stw-sm": "10px",
    "stw-md": "16px",
    "stw-lg": "24px",
  },
};
