import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        cream: {
          50: '#FFFDFA',
          100: '#FAF7F2',
          200: '#F3EEE5',
          300: '#E8E0D2',
          400: '#D8CDBA',
        },
        forest: {
          50: '#EEF5F1',
          100: '#D8E6DF',
          200: '#B0CEC0',
          300: '#7EAF99',
          400: '#4E8C72',
          500: '#2D6A4F',
          600: '#22543E',
          700: '#1B4332',
          800: '#143326',
          900: '#0D231A',
        },
        brass: {
          100: '#FBF2E1',
          200: '#F3DFB8',
          400: '#CFA052',
          500: '#B07D3B',
          600: '#8E622A',
        },
        terracotta: {
          100: '#FBECE8',
          500: '#B84A39',
          600: '#9A3B2C',
        },
      },
      fontFamily: {
        serif: ['Georgia', '"Palatino Linotype"', '"Book Antiqua"', 'Palatino', 'serif'],
        sans: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 12px rgba(27, 67, 50, 0.06)',
        card: '0 6px 24px rgba(27, 67, 50, 0.08)',
        elevated: '0 16px 40px rgba(20, 51, 38, 0.14)',
      },
    },
  },
  plugins: [],
};

export default config;
