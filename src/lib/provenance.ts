/**
 * FOOTLY data-provenance contract.
 *
 * Every statistic exposed by the frontend (from local verified data, an API
 * response or a derivation) uses this shape. A missing value is always
 * `value: null` with `status: 'UNAVAILABLE'`; it is never converted to zero.
 */
export type DataProvenance = 'VERIFIED' | 'REAL' | 'DERIVED' | 'DEMO' | 'UNAVAILABLE'
export type ProvenanceStatus = DataProvenance
export type DataOrigin = 'REAL' | 'DEMO' | 'MIXED'

export type UnavailableReason =
  | 'not_provided'
  | 'not_covered'
  | 'no_season_stats'
  | 'minutes_unavailable'
  | 'minutes_zero'
  | 'source_unavailable'
  | (string & {})

export interface ProvenancedMetric extends Required<MetricProvenance> {
  value: number | null
  total?: number | null
  derived?: boolean
}

/** Common metadata used by section-level provenance objects. */
export interface MetricProvenance {
  status?: DataProvenance
  provenance: DataProvenance
  origin: DataOrigin | null
  sampleSize: number
  source?: string | null
  provider?: string | null
  verifiedAt?: string | null
  coverage?: boolean
  unavailableReason?: UnavailableReason | null
}

export interface ProvenanceOptions {
  status: Exclude<DataProvenance, 'UNAVAILABLE'>
  source?: string | null
  provider?: string | null
  verifiedAt?: string | null
  sampleSize?: number
  origin?: DataOrigin | null
  total?: number | null
  derived?: boolean
}

function originForStatus(status: DataProvenance): DataOrigin | null {
  if (status === 'VERIFIED' || status === 'REAL' || status === 'DERIVED') return 'REAL'
  if (status === 'DEMO') return 'DEMO'
  return null
}

export function unavailableMetric(
  reason: UnavailableReason = 'not_provided',
  metadata: Partial<
    Pick<ProvenancedMetric, 'source' | 'provider' | 'verifiedAt' | 'sampleSize' | 'origin'>
  > = {},
): ProvenancedMetric {
  return {
    value: null,
    status: 'UNAVAILABLE',
    provenance: 'UNAVAILABLE',
    source: metadata.source ?? null,
    provider: metadata.provider ?? null,
    verifiedAt: metadata.verifiedAt ?? null,
    coverage: false,
    sampleSize: metadata.sampleSize ?? 0,
    unavailableReason: reason,
    origin: metadata.origin ?? null,
  }
}

export function availableMetric(value: number, options: ProvenanceOptions): ProvenancedMetric {
  if (!Number.isFinite(value)) {
    return unavailableMetric('source_unavailable', options)
  }
  const origin = options.origin ?? originForStatus(options.status)
  return {
    value,
    status: options.status,
    provenance: options.status,
    source: options.source ?? null,
    provider: options.provider ?? null,
    verifiedAt: options.verifiedAt ?? null,
    coverage: true,
    sampleSize: options.sampleSize ?? 0,
    unavailableReason: null,
    origin,
    ...(options.total !== undefined ? { total: options.total } : {}),
    ...(options.derived ? { derived: true } : {}),
  }
}

export function hasMetricValue(metric: ProvenancedMetric | null | undefined): metric is ProvenancedMetric & {
  value: number
} {
  return Boolean(
    metric &&
      metric.status !== 'UNAVAILABLE' &&
      metric.value !== null &&
      Number.isFinite(metric.value),
  )
}

export function metricValue(metric: ProvenancedMetric | null | undefined): number | null {
  return hasMetricValue(metric) ? metric.value : null
}

/**
 * Per-90 conversion: metric / minutes * 90.
 * Returns UNAVAILABLE when either the source metric or minutes is missing and
 * when minutes are zero/negative.
 */
export function per90Metric(
  metric: ProvenancedMetric,
  minutes: number | null | undefined,
  metadata: Partial<
    Pick<ProvenancedMetric, 'source' | 'provider' | 'verifiedAt' | 'sampleSize' | 'origin'>
  > = {},
): ProvenancedMetric {
  if (!hasMetricValue(metric)) {
    return unavailableMetric(metric.unavailableReason ?? 'source_unavailable', {
      source: metric.source,
      provider: metric.provider,
      verifiedAt: metric.verifiedAt,
      sampleSize: metric.sampleSize,
      origin: metric.origin,
    })
  }
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return unavailableMetric('minutes_unavailable', {
      source: metric.source,
      provider: metric.provider,
      verifiedAt: metric.verifiedAt,
      sampleSize: metric.sampleSize,
      origin: metric.origin,
    })
  }
  if (minutes <= 0) {
    return unavailableMetric('minutes_zero', {
      source: metric.source,
      provider: metric.provider,
      verifiedAt: metric.verifiedAt,
      sampleSize: metric.sampleSize,
      origin: metric.origin,
    })
  }
  const origin =
    metadata.origin ?? (metric.status === 'DEMO' || metric.origin === 'DEMO' ? 'DEMO' : 'REAL')
  return availableMetric((metric.value / minutes) * 90, {
    status: 'DERIVED',
    source: metadata.source ?? metric.source,
    provider: metadata.provider ?? metric.provider,
    verifiedAt: metadata.verifiedAt ?? metric.verifiedAt,
    sampleSize: metadata.sampleSize ?? metric.sampleSize,
    origin,
    derived: true,
  })
}
