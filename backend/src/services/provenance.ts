/**
 * Backend mirror of the FOOTLY provenance contract used by public player DTOs.
 * Keep this in sync with src/lib/provenance.ts (frontend and backend have
 * separate TypeScript projects/build outputs).
 */
export type DataProvenance = 'VERIFIED' | 'REAL' | 'DERIVED' | 'DEMO' | 'UNAVAILABLE'
export type DataOrigin = 'REAL' | 'DEMO' | 'MIXED'

export interface ProvenancedMetric {
  value: number | null
  status: DataProvenance
  source: string | null
  provider: string | null
  verifiedAt: string | null
  coverage: boolean
  sampleSize: number
  unavailableReason: string | null
  /** Compatibility alias for the existing frontend contract. */
  provenance: DataProvenance
  origin?: DataOrigin | null
}

export function unavailableMetric(
  reason: string = 'not_provided',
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

export function availableMetric(
  value: number | null,
  options: {
    status: Exclude<DataProvenance, 'UNAVAILABLE'>
    source?: string | null
    provider?: string | null
    verifiedAt?: string | null
    sampleSize?: number
    origin?: DataOrigin | null
    unavailableReason?: string | null
  },
): ProvenancedMetric {
  if (value === null || !Number.isFinite(value)) {
    return unavailableMetric(options.unavailableReason ?? 'not_provided', options)
  }
  const origin = options.origin ?? (options.status === 'DEMO' ? 'DEMO' : 'REAL')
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
  }
}
