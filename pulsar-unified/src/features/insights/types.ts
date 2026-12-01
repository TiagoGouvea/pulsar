import type { DailyAggregate, Entry } from '@features/entries/types';
import type { Indicator } from '@features/indicators/types';

/**
 * Deterministic statistical engine for REQ-3-001.
 *
 * Every insight is produced by pure functions from the current indicators and
 * entries. Nothing here talks to Firebase, keeps mutable state or rewrites
 * saved snapshots: the caller subscribes to data and recomputes on every
 * create/replace/delete and on the opening of a new day (architecture doc,
 * sections 5.1 and 7).
 */

/** Fixed V1 analysis window: the last 30 calendar days, inclusive. */
export const ANALYSIS_WINDOW_DAYS = 30;

export type InsightKind =
  | 'dayPortrait'
  | 'dayComparison'
  | 'booleanPresence'
  | 'ordinalDistribution'
  | 'trend'
  | 'association';

/** Coarse card class used by the five-slot dashboard budget. */
export type InsightClass = 'factual' | 'trend' | 'association';

/**
 * Language levels suggested by the architecture doc (5.5). "consistentSignal"
 * would require repeated historical evidence and stays reserved for a later
 * stage; the deterministic engine only emits the two levels below.
 */
export type InsightQuality = 'descriptive' | 'exploratory';

export interface InsightPeriod {
  from: string;
  to: string;
}

interface InsightCommon {
  /** Stable hypothesis key, e.g. `association:factorId:resultId`. */
  key: string;
  kind: InsightKind;
  insightClass: InsightClass;
  quality: InsightQuality;
  /**
   * Latest local date contributing evidence to this insight. Drives the
   * "novelty" ordering without persisting any history.
   */
  noveltyDate: string;
  /**
   * Effect size measured in units of its own display threshold (factual
   * insights have none and stay at 0). Only used for ordering, never for
   * eligibility, which is decided by the fixed thresholds.
   */
  strength: number;
  /** Primary sample size in days (day portrait: records of the day). */
  orderSample: number;
  /**
   * Deterministic fingerprint of the evidence behind the insight. Two calls
   * with the same data produce the same version; materially new evidence
   * produces a new one, which later stages can use to re-present dismissed
   * hypotheses.
   */
  evidenceVersion: string;
  /** Curation identity derived from the actual daily evidence, when available. */
  materialVersion?: string;
  /** Original engine fingerprint, for exact matches with pre-material feedback. */
  legacyEvidenceVersion?: string;
}

export interface DayPortraitItem {
  indicatorId: string;
  aggregate: DailyAggregate;
}

export interface DayPortraitInsight extends InsightCommon {
  kind: 'dayPortrait';
  day: string;
  /** Total entries recorded on the day, across every indicator. */
  entryCount: number;
  /** Aggregated values of the day for the active (non-archived) indicators. */
  items: DayPortraitItem[];
  period: InsightPeriod;
}

export interface DayComparisonInsight extends InsightCommon {
  kind: 'dayComparison';
  indicatorId: string;
  previous: { day: string; aggregate: DailyAggregate };
  current: { day: string; aggregate: DailyAggregate };
  /** current - previous for scale/numeric indicators; null otherwise. */
  numericDelta: number | null;
  period: InsightPeriod;
}

export interface BooleanPresenceInsight extends InsightCommon {
  kind: 'booleanPresence';
  indicatorId: string;
  /** Days in the window with an explicit answer (true or false) for this indicator. */
  daysWithAnswer: number;
  /** Days in the window with an explicit `true`. */
  daysTrue: number;
  period: InsightPeriod;
}

export interface OrdinalDistributionInsight extends InsightCommon {
  kind: 'ordinalDistribution';
  indicatorId: string;
  daysWithAnswer: number;
  /** Counts per option, ordered as the indicator declares its options. */
  counts: Array<{ optionId: string; count: number }>;
  period: InsightPeriod;
}

export type TrendRule = 'scale010' | 'freeNumeric';

export interface TrendWindowStat {
  from: string;
  to: string;
  /** Days with a valid value inside the calendar window. */
  days: number;
  mean: number;
}

export interface TrendInsight extends InsightCommon {
  kind: 'trend';
  indicatorId: string;
  rule: TrendRule;
  previous: TrendWindowStat;
  current: TrendWindowStat;
  /** current.mean - previous.mean (signed). */
  difference: number;
  /** Minimum absolute difference required by the rule (1 point or 0.8 stdev). */
  threshold: number;
  /** Sample (n-1) standard deviation of the pooled valid series; null for the scale rule. */
  standardDeviation: number | null;
  period: InsightPeriod;
}

export type AssociationRule =
  | 'booleanFactorScale010Result'
  | 'booleanFactorFreeNumericResult'
  | 'numericFactorNumericResult'
  | 'booleanFactorBooleanResult';

interface AssociationCommon extends InsightCommon {
  kind: 'association';
  factorId: string;
  resultId: string;
  /** Days in the window where both the factor and the result have a valid daily value. */
  pairedDays: number;
  period: InsightPeriod;
}

export interface BooleanNumericAssociationInsight extends AssociationCommon {
  rule: 'booleanFactorScale010Result' | 'booleanFactorFreeNumericResult';
  /** Paired days where the factor is explicitly `true`. */
  trueDays: number;
  /** Paired days where the factor is explicitly `false`. */
  falseDays: number;
  trueResultMean: number;
  falseResultMean: number;
  /** trueResultMean - falseResultMean (signed). */
  difference: number;
  /** Minimum absolute difference required by the rule (1.5 points or 0.8 stdev). */
  threshold: number;
  /** Sample (n-1) stdev of the result on the paired days; null for the scale rule. */
  standardDeviation: number | null;
}

export interface NumericAssociationInsight extends AssociationCommon {
  rule: 'numericFactorNumericResult';
  /** Spearman rho computed with average ranks for ties; signed. */
  rho: number;
  distinctFactorValues: number;
  distinctResultValues: number;
}

export interface BooleanAssociationInsight extends AssociationCommon {
  rule: 'booleanFactorBooleanResult';
  trueDays: number;
  falseDays: number;
  /** Proportion of result `true` days among factor `true` days. */
  trueResultRate: number;
  /** Proportion of result `true` days among factor `false` days. */
  falseResultRate: number;
  /** (trueResultRate - falseResultRate) * 100, in percentage points. */
  differencePP: number;
}

export type AssociationInsight =
  | BooleanNumericAssociationInsight
  | NumericAssociationInsight
  | BooleanAssociationInsight;

export type Insight =
  | DayPortraitInsight
  | DayComparisonInsight
  | BooleanPresenceInsight
  | OrdinalDistributionInsight
  | TrendInsight
  | AssociationInsight;

export interface SelectedInsights {
  today: string;
  /** The 30 calendar days analyzed, ascending. */
  windowDays: string[];
  /** Display-ordered insights; at most MAX_INSIGHT_CARDS. */
  insights: Insight[];
}

export interface InsightEngineInput {
  indicators: Indicator[];
  entries: Entry[];
  /** Current local date in `YYYY-MM-DD`; drives the rolling window. */
  today: string;
}
