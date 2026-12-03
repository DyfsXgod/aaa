/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0B0E13',
        panel: '#141922',
        panelAlt: '#181E28',
        line: '#232B37',
        muted: '#8A93A3',
        accent: '#3ddc84',
        accentStrong: '#22c55e',
        accentDim: '#1f6b43',
        danger: '#fb7185',
        amber: '#fbbf24',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Manrope Variable"', 'Manrope', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: 'inset 0 1px 0 rgba(255,255,255,.03), 0 18px 40px -32px rgba(0,0,0,.8)',
        glow: '0 0 28px -14px rgba(61,220,132,.35)',
        soft: '0 10px 24px -18px rgba(0,0,0,.7)',
      },
      keyframes: {
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '.5' },
        },
      },
      animation: {
        'pulse-soft': 'pulse-soft 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
