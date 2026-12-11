import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{js,jsx,ts,tsx}'], // Alle relevanten Dateien für Tailwind
  theme: {
    extend: {
      colors: {
        primary: colors.blue,
        danger: colors.red,
        success: colors.green,
        warning: colors.amber,
      },
    },
  },
  plugins: [],
};
