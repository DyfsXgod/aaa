import type { CSSProperties } from 'react'

export const chartColors = {
  accent: '#3ddc84',
  accentSoft: 'rgba(61,220,132,0.16)',
  blue: '#60a5fa',
  amber: '#fbbf24',
  rose: '#fb7185',
  violet: '#a78bfa',
  cyan: '#22d3ee',
}

export const chartTooltipStyle: CSSProperties = {
  background: '#141922',
  border: '1px solid #232B37',
  borderRadius: 12,
  boxShadow: '0 18px 40px -20px rgba(0,0,0,.9)',
  color: '#e7efea',
  fontSize: 12,
  padding: '10px 12px',
}

export const chartTooltipLabelStyle: CSSProperties = {
  color: '#8A93A3',
  fontSize: 10,
  textTransform: 'uppercase',
  letterSpacing: '0.12em',
  marginBottom: 4,
}

export const chartTooltipItemStyle: CSSProperties = {
  color: '#e7efea',
  fontSize: 12,
}

export const axisTickStyle = {
  fill: '#8A93A3',
  fontSize: 11,
}

export const gridStroke = 'rgba(255,255,255,0.06)'
