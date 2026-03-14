import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#0F2747',
        'navy-deep': '#081A30',
        orange: '#FF7A1A',
        'orange-soft': '#FFB067',
      },
      boxShadow: {
        panel: '0 24px 60px rgba(8, 26, 48, 0.12)',
      },
    },
  },
  plugins: [],
};

export default config;
