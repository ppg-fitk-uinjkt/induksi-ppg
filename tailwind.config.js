/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        brand: {
          50: 'rgb(var(--brand-50) / <alpha-value>)',
          100: 'rgb(var(--brand-100) / <alpha-value>)',
          200: 'rgb(var(--brand-200) / <alpha-value>)',
          300: 'rgb(var(--brand-300) / <alpha-value>)',
          400: 'rgb(var(--brand-400) / <alpha-value>)',
          500: 'rgb(var(--brand-500) / <alpha-value>)',
          600: 'rgb(var(--brand-600) / <alpha-value>)',
          700: 'rgb(var(--brand-700) / <alpha-value>)',
          800: 'rgb(var(--brand-800) / <alpha-value>)',
          900: 'rgb(var(--brand-900) / <alpha-value>)',
        },
        canvas: 'rgb(var(--canvas-bg) / <alpha-value>)',
      },
      boxShadow: {
        soft: '0 2px 10px -4px rgba(15, 23, 42, 0.06), 0 12px 32px -18px rgba(76, 29, 149, 0.12)',
        card: '0 1px 3px rgba(15, 23, 42, 0.05)',
        elevated: '0 24px 60px -22px rgba(30, 27, 75, 0.22)',
      },
    },
  },
  plugins: [],
};
