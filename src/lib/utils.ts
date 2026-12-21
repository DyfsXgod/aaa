import type { FormResult, Match, Player, PlayerAttributes, PlayerStats, Position } from '../types'
import i18n from '../i18n'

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
  const key: Record<Position, string> = { GK: 'goalkeeper', DF: 'defender', MF: 'midfielder', FW: 'forward' }
  return i18n.t(`position.${key[position]}`)
}

export function positionShort(position: Position) {
  return i18n.t(`position.${position}`)
}

export function statusText(match: Match) {
  if (match.status === 'live') return `${match.minute ?? 0}'`
  if (match.status === 'halftime') return i18n.t('status.ht')
  if (match.status === 'finished') return i18n.t('status.ft')
  return match.time
}

export function statusLabel(match: Match) {
  if (match.status === 'live') return i18n.t('status.live')
  if (match.status === 'halftime') return i18n.t('status.halfTime')
  if (match.status === 'finished') return i18n.t('status.fullTime')
  return i18n.t('status.scheduled')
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
  return new Intl.DateTimeFormat(i18n.language, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date())
}

export function longTodayLabel() {
  return new Intl.DateTimeFormat(i18n.language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())
}

export function clamp(value: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value))
}

export function hasPlayerStat(player: Player, key: keyof PlayerStats): boolean {
  if (player.statCoverage && player.statCoverage[key] === false) return false
  return Number.isFinite(player.stats[key])
}

export function playerStatValue(player: Player, key: keyof PlayerStats): number | null {
  return hasPlayerStat(player, key) ? player.stats[key] : null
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
  return new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value)
}

export function formatDate(value: string | Date, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat(i18n.language, { ...options, timeZone: 'UTC' }).format(date)
}

export function matchHasScore(match: Match): match is Match & { homeScore: number; awayScore: number } {
  return (
    match.homeScore !== null &&
    match.awayScore !== null &&
    Number.isFinite(match.homeScore) &&
    Number.isFinite(match.awayScore)
  )
}

export function formatMatchDateLabel(label: string) {
  if (label === 'Today') return i18n.t('common.today')
  if (label === 'Tomorrow') return i18n.t('common.tomorrow')
  const parsed = label.match(/^[A-Za-z]{3} (\d{1,2}) ([A-Za-z]{3})$/)
  if (!parsed) return label
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const month = months.indexOf(parsed[2])
  if (month < 0) return label
  // Date labels omit the year (e.g. "Mon 04 Jan" in a 2026/27 season).
  // Pick the year closest to today so January dates resolve to 2027 in December.
  const now = new Date()
  const currentMonth = now.getUTCMonth()
  let year = now.getUTCFullYear()
  if (currentMonth - month > 6) year += 1
  else if (month - currentMonth > 6) year -= 1
  return new Intl.DateTimeFormat(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month, Number(parsed[1]))))
}

const regionCodes: Record<string, string> = {
  ARG: 'AR', BEL: 'BE', BRA: 'BR', CZE: 'CZ', ECU: 'EC', EGY: 'EG', ESP: 'ES',
  FRA: 'FR', GEO: 'GE', GER: 'DE', GUI: 'GN', ITA: 'IT', JPN: 'JP', KOS: 'XK',
  NED: 'NL', NGA: 'NG', NOR: 'NO', POL: 'PL', POR: 'PT', SEN: 'SN', SRB: 'RS',
  SVN: 'SI', SWE: 'SE', TUR: 'TR', USA: 'US',
}

export function localizeCountry(code: string, fallback: string) {
  if (code === 'ENG') return i18n.t('country.england')
  if (code === 'SCO') return i18n.t('country.scotland')
  if (code === 'UEFA') return i18n.t('country.europe')
  const region = regionCodes[code]
  if (!region) return fallback
  return new Intl.DisplayNames([i18n.language], { type: 'region' }).of(region) ?? fallback
}

export function localizeLeagueDescription(id: string, fallback: string) {
  const key = `leagueCopy.${id}`
  return i18n.exists(key) ? i18n.t(key) : fallback
}

const eventDetailKeys: Record<string, string> = {
  'Tactical foul': 'tacticalFoul',
  'Left-footed strike from the edge of the box': 'leftFootedStrike',
  'Curled finish into the far corner': 'curledFinish',
  'Late challenge': 'lateChallenge',
  'Stopped a counter': 'stoppedCounter',
  'Header saved at the near post': 'headerSaved',
  Penalty: 'penalty',
  'Low drive from the edge of the area': 'lowDrive',
  'Counter-attack finish': 'counterFinish',
  'Header from a corner': 'headerCorner',
  'Solo run and finish': 'soloRun',
  'Second bookable offence': 'secondYellow',
  'Converted from the penalty spot': 'penaltyConverted',
  'Close-range finish': 'closeRange',
  'Free-kick': 'freeKick',
  'Header from a cross': 'headerCross',
  'First-time finish': 'firstTime',
  'Breakaway goal': 'breakaway',
  'Shot from outside the box': 'outsideShot',
}

export function localizeEventDetail(detail: string) {
  if (detail.startsWith('Assist: ')) return i18n.t('eventDetail.assist', { player: detail.slice(8) })
  if (detail.startsWith('Replaced by ')) return i18n.t('eventDetail.replacedBy', { player: detail.slice(12) })
  const key = eventDetailKeys[detail]
  return key ? i18n.t(`eventDetail.${key}`) : detail
}

export function formatTime(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }).format(date)
}
