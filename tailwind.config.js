/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        stage: '#0a0a0f',
        surface: '#111119',
        muted: '#9499ad',
        brand: {
          magenta: '#ec3db8',
          cyan: '#24e2f5',
        },
        accent: {
          purple: '#ec3db8',
          cyan: '#24e2f5',
        },
      },
      fontFamily: {
        display: ['"Archivo Black"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
