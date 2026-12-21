/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  future: {
    hoverOnlyWhenSupported: true,
  },
  safelist: [
    'btn-ghost',
    'btn-icon',
    'field-input',
    'field-label',
    'segmented',
    'segmented-item',
    'tab-list',
    'tab-trigger',
    'badge-accent',
    'badge-cyan',
    'notification-surface',
    'has-tooltip',
    'table-shell',
    'data-table',
  ],
  theme: {
    extend: {
      colors: {
        ink: '#070B0F',
        inkSoft: '#0B1118',
        panel: '#101923',
        panelAlt: '#14202B',
        elevated: '#14202B',
        line: '#1B2A36',
        lineStrong: '#2A4050',
        muted: '#8997A7',
        accent: '#00FF66',
        accentStrong: '#28FF82',
        accentDim: '#0A7F46',
        cyan: '#22D3EE',
        teal: '#2DD4BF',
        danger: '#FB7185',
        amber: '#FBBF24',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Manrope Variable"', 'Manrope', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: 'inset 0 1px 0 rgba(255,255,255,.035), 0 24px 52px -36px rgba(0,0,0,.92)',
        soft: 'inset 0 1px 0 rgba(255,255,255,.03), 0 16px 34px -24px rgba(0,0,0,.9)',
        glow: '0 14px 34px -16px rgba(0,255,102,.55)',
        cyanGlow: '0 14px 34px -18px rgba(34,211,238,.5)',
        neon: '0 0 0 1px rgba(0,255,102,.18), 0 22px 52px -26px rgba(0,255,102,.42)',
        neonCyan: '0 0 0 1px rgba(34,211,238,.18), 0 22px 52px -26px rgba(34,211,238,.38)',
        dropdown: '0 32px 84px -28px rgba(0,0,0,.96), 0 0 0 1px rgba(154,196,184,.05)',
      },
      keyframes: {
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '.5' },
        },
        'ambient-float': {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(0, -8px, 0) scale(1.04)' },
        },
      },
      animation: {
        'pulse-soft': 'pulse-soft 2.4s ease-in-out infinite',
        'ambient-float': 'ambient-float 9s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
