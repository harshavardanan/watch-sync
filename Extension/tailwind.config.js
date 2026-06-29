/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,html}", "./public/**/*.html"],
  theme: {
    extend: {
      colors: {
        surface: { 0: "#0a0a0f", 1: "#111118", 2: "#1a1a24", 3: "#222230" },
        accent: { DEFAULT: "#7c6fff", hover: "#9b8fff" },
      },
    },
  },
  plugins: [],
};
