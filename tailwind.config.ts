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
        charcoal: {
          950: 'rgb(var(--bg-canvas) / <alpha-value>)',
          900: 'rgb(var(--bg-surface) / <alpha-value>)',
          800: 'rgb(var(--bg-elevated) / <alpha-value>)',
          700: 'rgb(var(--bg-border) / <alpha-value>)',
          600: 'rgb(var(--bg-border-strong) / <alpha-value>)',
        },
        bull: '#0ECB81',
        bear: '#F6465D',
        brand: '#F0B90B',
        accent: '#3B82F6',
        amber: '#F0B90B',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
