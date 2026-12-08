import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eefbf3',
          100: '#d7f5e2',
          500: '#2f9e5f',
          600: '#23824d',
          700: '#1d6b40',
        },
      },
    },
  },
  plugins: [],
};

export default config;
