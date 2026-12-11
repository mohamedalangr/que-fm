import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "../../packages/shared/src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        flame: {
          DEFAULT: "#FF5A36",
          deep: "#D9381A",
        },
        ember: "#FF2E63",
        ink: "#14121F",
        cream: "#FFF8F3",
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "var(--font-arabic)", "system-ui", "sans-serif"],
        display: ["var(--font-space)", "var(--font-arabic)", "system-ui", "sans-serif"],
        arabic: ["var(--font-arabic)", "system-ui", "sans-serif"],
      },
      // Add missing focus-visible utility
      outlineWidth: {
        0: '0px',
      },
    },
  },
  plugins: [],
};

export default config;
