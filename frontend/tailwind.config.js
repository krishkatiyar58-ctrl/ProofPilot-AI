/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ivory: {
          50: "#FDFCFA",
          100: "#FAF8F5",
          200: "#F2EFE9",
          300: "#E5E0D8",
          400: "#CFC8BC",
        },
        navy: {
          950: "#0D1526",
          900: "#141E30",
          800: "#1E2B44",
          700: "#2C3D5E",
        },
        cobalt: {
          50: "#EFF4FF",
          100: "#DBE7FE",
          200: "#C1D5FD",
          600: "#2563EB",
          700: "#1D4ED8",
          800: "#1E40AF",
        },
        ink: {
          DEFAULT: "#141E30",
          secondary: "#344054",
          muted: "#475467",
        },
      },
      fontFamily: {
        display: [
          "Plus Jakarta Sans",
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(20, 30, 48, 0.05), 0 4px 16px -4px rgba(20, 30, 48, 0.06)",
        elevated: "0 2px 6px rgba(20, 30, 48, 0.06), 0 18px 40px -14px rgba(20, 30, 48, 0.12)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-up": "fade-up 320ms cubic-bezier(0.16, 1, 0.3, 1) forwards",
      },
    },
  },
  plugins: [],
};
