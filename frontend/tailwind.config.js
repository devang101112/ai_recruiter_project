/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0f5ff",
          100: "#dce8ff",
          200: "#b3ccff",
          300: "#80a8ff",
          400: "#4d7bff",
          500: "#2952f5",
          600: "#1c3ed6",
          700: "#1830ab",
          800: "#152882",
          900: "#111f61",
        },
        surface: {
          light: "#f7f8fb",
          dark: "#0d1017",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui"],
      },
    },
  },
  plugins: [],
};
