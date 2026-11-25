/**
 * Pure numeric statistics for the insights engine (architecture doc 5.3):
 * sample standard deviation with the (n-1) formula, Spearman correlation with
 * average ranks for ties and explicit rejection of constant series. Every
 * threshold below is a fixed V1 value from the specification; `>=` always
 * includes equality at the limit.
 */

export const TREND_WINDOW_DAYS = 7;
export const TREND_MIN_VALID_DAYS_PER_WINDOW = 4;
export const TREND_SCALE010_MIN_ABS_DIFF = 1;
export const TREND_FREE_NUMERIC_STDEV_FACTOR = 0.8;

export const BOOLEAN_ASSOCIATION_MIN_PAIRED_DAYS = 14;
export const BOOLEAN_ASSOCIATION_MIN_DAYS_PER_GROUP = 5;
export const BOOLEAN_SCALE010_ASSOCIATION_MIN_ABS_DIFF = 1.5;
export const FREE_NUMERIC_ASSOCIATION_STDEV_FACTOR = 0.8;

export const NUMERIC_ASSOCIATION_MIN_PAIRED_DAYS = 16;
export const NUMERIC_ASSOCIATION_MIN_DISTINCT_VALUES = 4;
export const NUMERIC_ASSOCIATION_MIN_ABS_RHO = 0.55;

export const BOOLEAN_BOOLEAN_ASSOCIATION_MIN_DIFF_PP = 25;

export const MAX_INSIGHT_CARDS = 5;
export const TARGET_ASSOCIATION_CARDS = 2;
export const TARGET_TREND_CARDS = 2;
export const TARGET_FACTUAL_CARDS = 1;

/** Minimum days with an explicit answer for frequency/distribution summaries. */
export const FACTUAL_MIN_DAYS_WITH_ANSWER = 2;

/** Arithmetic mean; null for an empty series. */
export function arithmeticMean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

/**
 * Sample standard deviation with the (n-1) formula. Null when fewer than two
 * values exist; never imputes missing days.
 */
export function sampleStandardDeviation(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = arithmeticMean(values);
  if (mean == null) return null;
  const squaredDifference = values.reduce(
    (total, value) => total + (value - mean) * (value - mean),
    0
  );
  return Math.sqrt(squaredDifference / (values.length - 1));
}

export function distinctCount(values: number[]): number {
  return new Set(values).size;
}

/**
 * Ranks with average positions for ties (Spearman requirement). Ranks are
 * 1-based.
 */
export function averageRanks(values: number[]): number[] {
  const ordered = values
    .map((value, index) => ({ value, index }))
    .sort((left, right) => left.value - right.value);
  const ranks = new Array<number>(values.length);
  let start = 0;
  while (start < ordered.length) {
    let end = start;
    while (end + 1 < ordered.length && ordered[end + 1].value === ordered[start].value) {
      end += 1;
    }
    const averageRank = (start + end + 2) / 2;
    for (let position = start; position <= end; position += 1) {
      ranks[ordered[position].index] = averageRank;
    }
    start = end + 1;
  }
  return ranks;
}

/** Pearson product-moment correlation; null when either series has zero variance. */
export function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 2) return null;
  const meanX = arithmeticMean(xs);
  const meanY = arithmeticMean(ys);
  if (meanX == null || meanY == null) return null;
  let covariance = 0;
  let squaredX = 0;
  let squaredY = 0;
  for (let index = 0; index < xs.length; index += 1) {
    const dx = xs[index] - meanX;
    const dy = ys[index] - meanY;
    covariance += dx * dy;
    squaredX += dx * dx;
    squaredY += dy * dy;
  }
  const denominator = Math.sqrt(squaredX * squaredY);
  if (denominator === 0) return null;
  return covariance / denominator;
}

/**
 * Spearman rank correlation with average ranks for ties. Returns null for
 * constant series (a constant variable carries no rank information and must
 * never produce an association) or insufficient data.
 */
export function spearmanRho(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 2) return null;
  if (distinctCount(xs) < 2 || distinctCount(ys) < 2) return null;
  return pearsonCorrelation(averageRanks(xs), averageRanks(ys));
}

/* ------------------------------------------------------------------ */
/* Eligibility predicates. Pure, exported and tested exactly at the    */
/* threshold limits (below / equal / above).                          */
/* ------------------------------------------------------------------ */

/** Two consecutive 7-day windows with at least 4 valid days each. */
export function meetsTrendCoverage(previousDays: number, currentDays: number): boolean {
  return (
    previousDays >= TREND_MIN_VALID_DAYS_PER_WINDOW &&
    currentDays >= TREND_MIN_VALID_DAYS_PER_WINDOW
  );
}

/** Scale 0-10 trend: absolute mean difference of at least 1 point. */
export function meetsScale010Trend(absoluteDifference: number): boolean {
  return absoluteDifference >= TREND_SCALE010_MIN_ABS_DIFF;
}

/**
 * Free numeric trend: absolute mean difference of at least 0.8 sample
 * standard deviations of the pooled valid series; zero deviation never
 * displays.
 */
export function meetsFreeNumericTrend(
  absoluteDifference: number,
  standardDeviation: number | null
): boolean {
  if (standardDeviation == null || standardDeviation <= 0) return false;
  return absoluteDifference >= TREND_FREE_NUMERIC_STDEV_FACTOR * standardDeviation;
}

/** Boolean factor association sample: >=14 paired days, >=5 true and >=5 false. */
export function meetsBooleanAssociationSample(
  pairedDays: number,
  trueDays: number,
  falseDays: number
): boolean {
  return (
    pairedDays >= BOOLEAN_ASSOCIATION_MIN_PAIRED_DAYS &&
    trueDays >= BOOLEAN_ASSOCIATION_MIN_DAYS_PER_GROUP &&
    falseDays >= BOOLEAN_ASSOCIATION_MIN_DAYS_PER_GROUP
  );
}

/** Boolean factor x scale 0-10 result: absolute mean difference >= 1.5 points. */
export function meetsBooleanScale010Association(absoluteDifference: number): boolean {
  return absoluteDifference >= BOOLEAN_SCALE010_ASSOCIATION_MIN_ABS_DIFF;
}

/**
 * Boolean factor x free numeric result: absolute mean difference >= 0.8
 * sample standard deviations of the result on the paired days; zero deviation
 * never displays.
 */
export function meetsBooleanFreeNumericAssociation(
  absoluteDifference: number,
  standardDeviation: number | null
): boolean {
  if (standardDeviation == null || standardDeviation <= 0) return false;
  return absoluteDifference >= FREE_NUMERIC_ASSOCIATION_STDEV_FACTOR * standardDeviation;
}

/** Numeric factor x numeric result: >=16 paired days, >=4 distinct values per variable. */
export function meetsNumericAssociationSample(
  pairedDays: number,
  distinctFactorValues: number,
  distinctResultValues: number
): boolean {
  return (
    pairedDays >= NUMERIC_ASSOCIATION_MIN_PAIRED_DAYS &&
    distinctFactorValues >= NUMERIC_ASSOCIATION_MIN_DISTINCT_VALUES &&
    distinctResultValues >= NUMERIC_ASSOCIATION_MIN_DISTINCT_VALUES
  );
}

/** Numeric factor x numeric result: abs(Spearman rho) >= 0.55. */
export function meetsNumericAssociationRho(rho: number): boolean {
  return Math.abs(rho) >= NUMERIC_ASSOCIATION_MIN_ABS_RHO;
}

/**
 * Boolean factor x boolean result: absolute difference of at least 25
 * percentage points in the result `true` rate between the factor groups.
 */
export function meetsBooleanBooleanAssociation(absoluteDifferencePP: number): boolean {
  return absoluteDifferencePP >= BOOLEAN_BOOLEAN_ASSOCIATION_MIN_DIFF_PP;
}
