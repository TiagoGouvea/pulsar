import type { InsightDescription, InsightDetailLine } from '@features/insights/describe';
import type { Insight, InsightKind } from '@features/insights/types';
import type {
  CurationAction,
  FirestoreTimestamp,
  InsightFeedbackDocument,
  InsightFeedbackInput,
  SavedInsightDocument,
  SavedInsightDraft
} from './types';

/**
 * Runtime validation and deterministic identifiers for the curation storage.
 *
 * The client validates the stored shape before writes and reads. Most size
 * limits use UTF-16 code units, matching the emulator rules `size()`.
 * Indicator references use Unicode code points, matching their bounded rules
 * regex. Detail lines use the same UTF-16 limits as the rules. Structured JSON identity and
 * template references are also checked here, beyond the rules' size checks.
 * Unknown fields are rejected on both sides, explicit zero is a legitimate
 * value and absence is only ever a missing document. All functions are pure:
 * nothing depends on the wall clock, which keeps the repository decoupled
 * from the engine's implicit clock.
 */

/** Size limits mirrored by the Firestore rules (characters, like `size()`). */
export const MAX_HYPOTHESIS_KEY_CHARS = 256;
export const MAX_EVIDENCE_VERSION_CHARS = 256;
export const MAX_CATEGORY_CHARS = 120;
export const MAX_SIGIL_CHARS = 120;
export const MAX_HEADLINE_CHARS = 800;
export const MAX_METRIC_CHARS = 200;
export const MAX_BASIS_CHARS = 400;
export const MAX_CAUTION_CHARS = 400;
export const MAX_DETAIL_LABEL_CHARS = 80;
export const MAX_DETAIL_VALUE_CHARS = 120;
/** Detail lines are stored as a list, so the rules check fixed positions. */
export const MAX_DETAIL_LINES = 16;

const INSIGHT_KINDS: readonly InsightKind[] = [
  'dayPortrait',
  'dayComparison',
  'booleanPresence',
  'ordinalDistribution',
  'trend',
  'association'
];

const CURATION_ACTIONS: readonly CurationAction[] = ['liked', 'disliked'];

const LOCAL_DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/**
 * The hypothesis key formats the deterministic engine emits. The client guard
 * mirrors the engine contract without depending on its clock or its data.
 */
const HYPOTHESIS_KEY_PATTERN =
  /^(?:portrait:day|comparison:[^:#/]+|presence:[^:#/]+|distribution:[^:#/]+|trend:[^:#/]+|association:[^:#/]+:[^:#/]+)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isFirestoreTimestamp(value: unknown): value is FirestoreTimestamp {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  );
}

function isNonEmptyStringAtMost(value: unknown, maxLength: number): boolean {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function isStringAtMost(value: unknown, maxLength: number): boolean {
  return typeof value === 'string' && value.length <= maxLength;
}

function isLocalDate(value: unknown): value is string {
  return typeof value === 'string' && LOCAL_DATE_PATTERN.test(value);
}

/** A document ID segment: no slashes, so it can never split a Firestore path. */
function isDocumentIdSegment(value: unknown, maxLength: number): boolean {
  return (
    isNonEmptyStringAtMost(value, maxLength) && typeof value === 'string' && !value.includes('/')
  );
}

/** Shared identity contract for incoming writes and stored-document reads. */
function isValidHypothesisKey(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    isDocumentIdSegment(value, MAX_HYPOTHESIS_KEY_CHARS) &&
    HYPOTHESIS_KEY_PATTERN.test(value)
  );
}

function isValidEvidenceVersion(value: unknown): value is string {
  return isDocumentIdSegment(value, MAX_EVIDENCE_VERSION_CHARS);
}

/** Collision-free composite identity; hypothesis keys cannot contain the separator. */
export function insightFeedbackDocumentId(hypothesisKey: string, evidenceVersion: string): string {
  return `fb${hypothesisKey}#${evidenceVersion}`;
}

/** Material identity takes precedence over the engine's presentation version. */
export function curationEvidenceVersion(insight: Insight): string {
  return insight.materialVersion ?? insight.evidenceVersion;
}

/** Collection-specific prefix keeps snapshot and feedback identifiers distinct. */
export function savedInsightDocumentId(hypothesisKey: string, evidenceVersion: string): string {
  return `si${hypothesisKey}#${evidenceVersion}`;
}

export function insightIndicatorIds(insight: Insight): string[] {
  if (insight.kind === 'dayPortrait')
    return [...new Set(insight.items.map(item => item.indicatorId))];
  if (insight.kind === 'association') return [insight.factorId, insight.resultId];
  return [insight.indicatorId];
}

function validIndicatorIds(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= 32 &&
    value.every(
      id =>
        typeof id === 'string' &&
        Array.from(id).length >= 1 &&
        Array.from(id).length <= 128 &&
        !id.includes('/')
    )
  );
}

/** Client-side guard for a feedback input, mirroring the rules. */
export function validateInsightFeedbackInput(input: InsightFeedbackInput): string | null {
  if (!isDocumentIdSegment(input.hypothesisKey, MAX_HYPOTHESIS_KEY_CHARS)) {
    return 'A chave da hipótese é obrigatória e deve ter até 256 caracteres.';
  }
  if (!isValidHypothesisKey(input.hypothesisKey)) {
    return 'A chave da hipótese não corresponde a uma hipótese conhecida.';
  }
  if (!isValidEvidenceVersion(input.evidenceVersion)) {
    return 'A versão da evidência é obrigatória e deve ter até 256 caracteres.';
  }
  if (!CURATION_ACTIONS.includes(input.action)) {
    return 'A avaliação deve ser curtir ou não curtir.';
  }
  return null;
}

function isValidDetailLine(value: unknown): value is InsightDetailLine {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !('label' in value) || !('value' in value)) return false;
  return (
    isNonEmptyStringAtMost(value.label, MAX_DETAIL_LABEL_CHARS) &&
    isNonEmptyStringAtMost(value.value, MAX_DETAIL_VALUE_CHARS)
  );
}

function hasValidDetailLines(value: unknown): value is InsightDetailLine[] {
  if (!Array.isArray(value) || value.length > MAX_DETAIL_LINES) return false;
  return value.every(isValidDetailLine);
}

/** Client-side guard for a snapshot draft, including checks beyond the rules. */
export function validateSavedInsightDraft(draft: SavedInsightDraft): string | null {
  if (!INSIGHT_KINDS.includes(draft.type)) {
    return 'O tipo do insight salvo não é reconhecido.';
  }
  const feedbackError = validateInsightFeedbackInput({
    hypothesisKey: draft.hypothesisKey,
    evidenceVersion: draft.evidenceVersion,
    action: 'liked'
  });
  if (feedbackError) return feedbackError;
  if (!isNonEmptyStringAtMost(draft.category, MAX_CATEGORY_CHARS)) {
    return 'A categoria do insight salvo é obrigatória.';
  }
  if (draft.sigil != null && !isStringAtMost(draft.sigil, MAX_SIGIL_CHARS)) {
    return 'O rótulo do indicador deve ter até 120 caracteres.';
  }
  if (!isNonEmptyStringAtMost(draft.headline, MAX_HEADLINE_CHARS)) {
    return 'A frase do insight salvo é obrigatória.';
  }
  if (draft.metric != null && !isStringAtMost(draft.metric, MAX_METRIC_CHARS)) {
    return 'A métrica deve ter até 200 caracteres.';
  }
  if (!isNonEmptyStringAtMost(draft.basis, MAX_BASIS_CHARS)) {
    return 'A linha de amostra e período é obrigatória.';
  }
  for (const caution of [draft.filtro, draft.limitation, draft.ressalva]) {
    if (caution != null && !isStringAtMost(caution, MAX_CAUTION_CHARS)) {
      return 'As observações do insight salvo devem ter até 400 caracteres.';
    }
  }
  if (!validIndicatorIds(draft.indicatorIds)) return 'Referências inválidas.';
  if ((draft.evidenceJson == null) !== (draft.headlineTemplate == null)) return 'Evidência inválida.';
  if (draft.evidenceJson != null && (!isValidEvidenceJson(draft.evidenceJson, draft) ||
    !isValidHeadlineTemplate(draft.headlineTemplate, draft.indicatorIds.length))) return 'Evidência inválida.';
  if (!hasValidDetailLines(draft.detail)) {
    return `O detalhe numérico aceita até ${MAX_DETAIL_LINES} linhas com rótulo e valor.`;
  }
  if (!isRecord(draft.period)) return 'O período analisado é obrigatório.';
  if (!isLocalDate(draft.period.from) || !isLocalDate(draft.period.to)) {
    return 'O período analisado deve ter datas no formato AAAA-MM-DD.';
  }
  if (draft.period.from > draft.period.to) {
    return 'O período analisado deve começar antes de terminar.';
  }
  if (
    typeof draft.sampleSize !== 'number' ||
    !Number.isInteger(draft.sampleSize) ||
    draft.sampleSize < 0 ||
    draft.sampleSize > 1000000
  ) {
    return 'A amostra do insight salvo deve ser um número inteiro não negativo.';
  }
  return null;
}

/**
 * Builds the immutable snapshot of a liked insight from the insight and its
 * rendered description. The description strings are stored as they were read,
 * so renaming or archiving an indicator later never rewrites what the user
 * saved. Pure function: no clock, no Firestore, no side effects.
 */
export function buildSavedInsightDraft(
  insight: Insight,
  description: InsightDescription,
  headlineTemplate?: string
): SavedInsightDraft {
  return {
    type: insight.kind,
    hypothesisKey: insight.key,
    evidenceVersion: curationEvidenceVersion(insight),
    indicatorIds: insightIndicatorIds(insight),
    category: description.category,
    sigil: description.sigil,
    headline: description.headline,
    metric: description.metric,
    basis: description.basis,
    filtro: description.filtro,
    limitation: description.limitation,
    ressalva: description.ressalva,
    detail: description.detail.slice(0, MAX_DETAIL_LINES).map(line => ({
      label: line.label,
      value: line.value
    })),
    period: { from: insight.period.from, to: insight.period.to },
    sampleSize: insight.orderSample,
    ...(headlineTemplate == null ? {} : { evidenceJson: JSON.stringify({ ...insight, evidenceVersion: curationEvidenceVersion(insight) }), headlineTemplate })
  };
}

function isValidHeadlineTemplate(value: unknown, referenceCount: number): boolean {
  if (!isNonEmptyStringAtMost(value, MAX_HEADLINE_CHARS) || typeof value !== 'string') return false;
  const references = [...value.matchAll(/\{\{(-?\d+)\}\}/g)];
  const remainder = value.replace(/\{\{(-?\d+)\}\}/g, '');
  return !/[{}]/.test(remainder) && references.length > 0 && references.every(match => {
    const index = Number(match[1]);
    return Number.isSafeInteger(index) && index >= 0 && index < referenceCount;
  });
}

function isValidEvidenceJson(value: unknown, identity: { hypothesisKey: string; evidenceVersion: string; type: InsightKind; indicatorIds?: readonly string[]; period?: { from: string; to: string }; sampleSize?: number }): boolean {
  if (!isNonEmptyStringAtMost(value, 32768) || typeof value !== 'string') return false;
  try {
    const evidence: unknown = JSON.parse(value);
    if (!isRecord(evidence) || evidence.key !== identity.hypothesisKey ||
      evidence.evidenceVersion !== identity.evidenceVersion || evidence.kind !== identity.type) return false;
    if (!identity.indicatorIds) return true;
    const ids = evidence.kind === 'dayPortrait'
      ? Array.isArray(evidence.items) ? [...new Set(evidence.items.map(item => isRecord(item) ? item.indicatorId : null))] : []
      : evidence.kind === 'association' ? [evidence.factorId, evidence.resultId] : [evidence.indicatorId];
    if (ids.length !== identity.indicatorIds.length ||
      !ids.every((id, index) => id === identity.indicatorIds?.[index]) ||
      !isRecord(evidence.period) || evidence.period.from !== identity.period?.from ||
      evidence.period.to !== identity.period?.to || evidence.orderSample !== identity.sampleSize) return false;
    const numbers = (...keys: string[]) => keys.every(key => typeof evidence[key] === 'number' && Number.isFinite(evidence[key]));
    const aggregate = (item: unknown, id: unknown) => {
      if (!isRecord(item) || item.indicatorId !== id || !isLocalDate(item.localDate) || !isRecord(item.value) ||
        typeof item.count !== 'number' || !Number.isInteger(item.count) || item.count < 1) return false;
      const value = item.value;
      return Object.keys(value).length === 1 && (
        item.valueType === 'boolean' ? typeof value.boolean === 'boolean' :
        item.valueType === 'scale' || item.valueType === 'numeric' ? typeof value.number === 'number' && Number.isFinite(value.number) :
        item.valueType === 'ordinal' && typeof value.optionId === 'string' && value.optionId.length > 0
      );
    };
    switch (evidence.kind) {
      case 'dayPortrait': return isLocalDate(evidence.day) && numbers('entryCount') && Array.isArray(evidence.items) &&
        evidence.items.every(item => isRecord(item) && aggregate(item.aggregate, item.indicatorId));
      case 'dayComparison': return isRecord(evidence.previous) && isRecord(evidence.current) &&
        isLocalDate(evidence.previous.day) && isLocalDate(evidence.current.day) &&
        aggregate(evidence.previous.aggregate, evidence.indicatorId) && aggregate(evidence.current.aggregate, evidence.indicatorId) &&
        (evidence.numericDelta === null || typeof evidence.numericDelta === 'number' && Number.isFinite(evidence.numericDelta));
      case 'booleanPresence': return numbers('daysWithAnswer', 'daysTrue');
      case 'ordinalDistribution': return numbers('daysWithAnswer') && Array.isArray(evidence.counts) &&
        evidence.counts.every(item => isRecord(item) && typeof item.optionId === 'string' && typeof item.count === 'number' && Number.isFinite(item.count));
      case 'trend': return (evidence.rule === 'scale010' || evidence.rule === 'freeNumeric') && numbers('difference', 'threshold') &&
        [evidence.previous, evidence.current].every(item => isRecord(item) && isLocalDate(item.from) && isLocalDate(item.to) &&
          typeof item.days === 'number' && Number.isFinite(item.days) && typeof item.mean === 'number' && Number.isFinite(item.mean)) &&
        (evidence.standardDeviation === null || typeof evidence.standardDeviation === 'number' && Number.isFinite(evidence.standardDeviation));
      case 'association':
        if (!numbers('pairedDays')) return false;
        if (evidence.rule === 'numericFactorNumericResult') return numbers('rho', 'distinctFactorValues', 'distinctResultValues');
        if (evidence.rule === 'booleanFactorBooleanResult') return numbers('trueDays', 'falseDays', 'trueResultRate', 'falseResultRate', 'differencePP');
        return (evidence.rule === 'booleanFactorScale010Result' || evidence.rule === 'booleanFactorFreeNumericResult') &&
          numbers('trueDays', 'falseDays', 'trueResultMean', 'falseResultMean', 'difference', 'threshold') &&
          (evidence.standardDeviation === null || typeof evidence.standardDeviation === 'number' && Number.isFinite(evidence.standardDeviation));
      default: return false;
    }
  } catch {
    return false;
  }
}

/**
 * Parses the structured evidence of a snapshot into the insight it
 * preserved, validated against the same identity and shape contract the
 * rules enforce. A legacy snapshot (or an invalid payload) yields `null`:
 * the historical read then falls back to the stored texts and never depends
 * on the current data.
 */
export function parseSnapshotEvidence(snapshot: {
  evidenceJson?: string;
  headlineTemplate?: string;
  hypothesisKey: string;
  evidenceVersion: string;
  type: InsightKind;
  indicatorIds: readonly string[];
  period: { from: string; to: string };
  sampleSize: number;
}): Insight | null {
  if (snapshot.evidenceJson == null || snapshot.headlineTemplate == null) return null;
  if (
    !isValidEvidenceJson(snapshot.evidenceJson, {
      hypothesisKey: snapshot.hypothesisKey,
      evidenceVersion: snapshot.evidenceVersion,
      type: snapshot.type,
      indicatorIds: snapshot.indicatorIds,
      period: snapshot.period,
      sampleSize: snapshot.sampleSize
    })
  ) {
    return null;
  }
  try {
    const evidence: unknown = JSON.parse(snapshot.evidenceJson);
    return isRecord(evidence) ? (evidence as unknown as Insight) : null;
  } catch {
    return null;
  }
}

/**
 * Runtime guard for a stored feedback document (defense in depth for
 * listeners: a document that does not match the rules schema is never surfaced
 * to the interface). Absent fields or unknown extra fields reject the doc.
 */
export function isInsightFeedbackDocument(data: unknown): data is InsightFeedbackDocument {
  if (!isRecord(data)) return false;
  const keys = Object.keys(data);
  if (keys.length !== 4) return false;
  for (const key of ['hypothesisKey', 'evidenceVersion', 'action', 'createdAt']) {
    if (!(key in data)) return false;
  }
  return (
    isValidHypothesisKey(data.hypothesisKey) &&
    isValidEvidenceVersion(data.evidenceVersion) &&
    (data.action === 'liked' || data.action === 'disliked') &&
    isFirestoreTimestamp(data.createdAt)
  );
}

/** Runtime guard for a stored snapshot document, mirroring the rules. */
export function isSavedInsightDocument(data: unknown): data is SavedInsightDocument {
  if (!isRecord(data)) return false;
  const keys = Object.keys(data);
  const required = [
    'type',
    'hypothesisKey',
    'evidenceVersion',
    'indicatorIds',
    'category',
    'sigil',
    'headline',
    'metric',
    'basis',
    'filtro',
    'limitation',
    'ressalva',
    'detail',
    'period',
    'sampleSize',
    'likedAt'
  ];
  if (keys.some(key => !required.includes(key) && key !== 'evidenceJson' && key !== 'headlineTemplate')) return false;
  if (('evidenceJson' in data) !== ('headlineTemplate' in data)) return false;
  for (const key of required) {
    if (!(key in data)) return false;
  }
  if (!INSIGHT_KINDS.includes(data.type as InsightKind) || !validIndicatorIds(data.indicatorIds))
    return false;
  if (!isValidHypothesisKey(data.hypothesisKey) || !isValidEvidenceVersion(data.evidenceVersion)) {
    return false;
  }
  if (!isNonEmptyStringAtMost(data.category, MAX_CATEGORY_CHARS)) return false;
  if (data.sigil != null && !isStringAtMost(data.sigil, MAX_SIGIL_CHARS)) return false;
  if (!isNonEmptyStringAtMost(data.headline, MAX_HEADLINE_CHARS)) return false;
  if (data.metric != null && !isStringAtMost(data.metric, MAX_METRIC_CHARS)) return false;
  if (!isNonEmptyStringAtMost(data.basis, MAX_BASIS_CHARS)) return false;
  for (const caution of [data.filtro, data.limitation, data.ressalva]) {
    if (caution != null && !isStringAtMost(caution, MAX_CAUTION_CHARS)) return false;
  }
  if (!hasValidDetailLines(data.detail)) return false;
  if ('evidenceJson' in data && (!isValidEvidenceJson(data.evidenceJson, {
    hypothesisKey: data.hypothesisKey as string,
    evidenceVersion: data.evidenceVersion as string,
    type: data.type as InsightKind
  }) || !isNonEmptyStringAtMost(data.headlineTemplate, MAX_HEADLINE_CHARS))) return false;
  if (
    !isRecord(data.period) ||
    Object.keys(data.period).length !== 2 ||
    !isLocalDate(data.period.from) ||
    !isLocalDate(data.period.to) ||
    data.period.from > data.period.to
  ) {
    return false;
  }
  if (
    typeof data.sampleSize !== 'number' ||
    !Number.isInteger(data.sampleSize) ||
    data.sampleSize < 0 ||
    data.sampleSize > 1000000
  ) {
    return false;
  }
  return isFirestoreTimestamp(data.likedAt);
}
