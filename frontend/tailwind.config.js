/** @type {import('tailwindcss').Config} */

// H-02 Design-Tokens: die bisher verwendeten App-Farben werden als eigene
// Skalen gebuendelt (primary/danger/success/warning). Die Hex-Werte sind
// 1:1 die bislang genutzten Tailwind-Default-Farben (blue/red/green/amber) -
// es aendert sich nur der Name, nicht das Bild (kein visueller Umbruch).
// "secondary"/"neutral" bleibt die gray-Skala (Tailwind gray-*), Grau ist
// bereits die neutrale Farbe der App.
// Dark Mode: es existiert bisher kein Theme-Toggle/CSS-Variablen-Setup
// (tailwind darkMode-Default = "media", nur 2 Komponenten nutzen dark:).
// Die Skalen enthalten daher alle Shadings 50-900, damit dark:-Varianten
// spaeter ohne neue Hex-Werte auskommen (H-03/Dark-Theme).
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'], // Alle relevanten Dateien für Tailwind
  theme: {
    extend: {
      colors: {
        // Brand/Primär-Aktionen - vormals bg-blue-* / text-blue-*
        primary: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
        },
        // Destruktive Aktionen - vormals bg-red-* / text-red-*
        danger: {
          50: '#fef2f2',
          100: '#fee2e2',
          200: '#fecaca',
          300: '#fca5a5',
          400: '#f87171',
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
          800: '#991b1b',
          900: '#7f1d1d',
        },
        // Erfolg/Meldungen - vormals bg-green-* / text-green-*
        success: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
        },
        // Warnungen - vormals bg-amber-* (z. B. Hinweisflaeche LegalPage)
        warning: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
        },
      },
    },
  },
  plugins: [],
};
