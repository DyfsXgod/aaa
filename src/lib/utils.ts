import type { FormResult, Match, Player, PlayerAttributes, Position } from '../types'

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ')
}

export function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function ordinal(value: number) {
  const suffix = value % 100
  if (suffix >= 11 && suffix <= 13) return `${value}th`
  switch (value % 10) {
    case 1:
      return `${value}st`
    case 2:
      return `${value}nd`
    case 3:
      return `${value}rd`
    default:
      return `${value}th`
  }
}

export function positionLabel(position: Position) {
  return {
    GK: 'Goalkeeper',
    DF: 'Defender',
    MF: 'Midfielder',
    FW: 'Forward',
  }[position]
}

export function positionShort(position: Position) {
  return position
}

export function statusText(match: Match) {
  if (match.status === 'live') return `${match.minute ?? 0}'`
  if (match.status === 'halftime') return 'HT'
  if (match.status === 'finished') return 'FT'
  return match.time
}

export function statusLabel(match: Match) {
  if (match.status === 'live') return 'Live'
  if (match.status === 'halftime') return 'Half-time'
  if (match.status === 'finished') return 'Full-time'
  return 'Scheduled'
}

export function progressForMatch(match: Match) {
  if (match.status === 'finished') return 100
  if (match.status === 'halftime') return 50
  if (match.status === 'live') return Math.min(100, ((match.minute ?? 0) / 90) * 100)
  return 0
}

export function formTone(result: FormResult) {
  if (result === 'W') return 'bg-accent/15 text-accent ring-accent/20'
  if (result === 'L') return 'bg-danger/10 text-danger ring-danger/20'
  return 'bg-amber/10 text-amber ring-amber/20'
}

export function todayLabel() {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date())
}

export function longTodayLabel() {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())
}

export function clamp(value: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value))
}

export function getPlayerAttributes(player: Player): PlayerAttributes {
  const base: Record<Position, PlayerAttributes> = {
    GK: { pace: 52, shooting: 28, passing: 68, dribbling: 44, defending: 82, physical: 78 },
    DF: { pace: 70, shooting: 42, passing: 72, dribbling: 62, defending: 86, physical: 84 },
    MF: { pace: 76, shooting: 72, passing: 86, dribbling: 82, defending: 68, physical: 75 },
    FW: { pace: 86, shooting: 87, passing: 74, dribbling: 86, defending: 38, physical: 76 },
  }

  const stats = player.stats
  const ratingBoost = Math.round((stats.rating - 7) * 9)
  const attackBoost = Math.min(10, Math.round(stats.goals / 2))
  const creationBoost = Math.min(9, Math.round(stats.assists / 2))

  return {
    pace: clamp(base[player.position].pace + ratingBoost + (player.position === 'FW' ? 3 : 0)),
    shooting: clamp(base[player.position].shooting + attackBoost + ratingBoost),
    passing: clamp(base[player.position].passing + creationBoost + ratingBoost),
    dribbling: clamp(base[player.position].dribbling + creationBoost + ratingBoost),
    defending: clamp(base[player.position].defending + (player.position === 'DF' ? ratingBoost : 0)),
    physical: clamp(base[player.position].physical + Math.round(ratingBoost / 2)),
  }
}

export function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat('en-GB', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value)
}
