import { lazy } from 'react'

const loadChartBlocks = () => import('./ChartBlocks')

export const GoalsByMatchdayChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.GoalsByMatchdayChart })))
export const GoalSourcesChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.GoalSourcesChart })))
export const GoalsPerCompetitionChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.GoalsPerCompetitionChart })))
export const XgVsGoalsChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.XgVsGoalsChart })))
export const TopScorersChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.TopScorersChart })))
export const DisciplineChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.DisciplineChart })))
export const LeagueGoalsByClubChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.LeagueGoalsByClubChart })))
export const PlayerSeasonOutputChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.PlayerSeasonOutputChart })))
export const TeamAttackChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.TeamAttackChart })))
export const TeamDefenseChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.TeamDefenseChart })))
export const TeamFormChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.TeamFormChart })))
export const TeamContributorsChart = lazy(() => loadChartBlocks().then((m) => ({ default: m.TeamContributorsChart })))
