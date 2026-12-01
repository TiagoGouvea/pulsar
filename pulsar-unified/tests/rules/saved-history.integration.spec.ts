import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, where, type Firestore } from 'firebase/firestore'
import { privacyLabel } from '@features/entries/model'
import { describeInsight } from '@features/insights/describe'
import { associationFor, build, energyResult, exerciseFactor, factorDay, scaleDay, TODAY } from '@features/insights/fixtures'
import {
  curationEvidenceVersion,
  insightIndicatorIds,
  savedInsightDocumentId
} from '@features/curation/model'
import {
  snapshotChart,
  snapshotHeadline,
  snapshotIndicatorLabels,
  snapshotSigil
} from '@features/curation/history'
import { saveDailyEntries, deleteEntry } from '@features/entries/repository'
import { archiveIndicator, updateIndicator } from '@features/indicators/repository'
import type { SavedInsight } from '@features/curation/types'
import type { Indicator } from '@features/indicators/types'
import type { Insight } from '@features/insights/types'

const state = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@lib/firebase/config', () => ({ get db() { return state.db } }))

import { likeInsight, subscribeSavedInsights } from '@features/curation/repository'
import { timelineSavedInsights } from '@features/curation/timeline'

/**
 * REQ-4-001 (curation-history): the historical detail of a saved conclusion
 * opens by its persisted identity through the real repository and the
 * production Security Rules. Editing and deleting records after the like,
 * renaming and archiving the indicators and changing the current desired
 * direction never rewrite the snapshot; the reload delivers the same
 * evidence, and another account can never read it.
 */

const OWNER = 'history-owner'
const OTHER = 'history-other'
let environment: RulesTestEnvironment
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '').split(':')

const factor = exerciseFactor()
const result = energyResult()
const indicators: Indicator[] = [factor, result]
const entries = Array.from({ length: 16 }, (_, index) => [
  factorDay(factor.id, index + 1, index % 2 === 0),
  scaleDay(result.id, index + 1, index % 2 === 0 ? 8 : 4)
]).flat()
const association = associationFor(build(indicators, entries), factor.id, result.id)!
const byId = new Map(indicators.map(indicator => [indicator.id, indicator]))

const description = describeInsight(
  association,
  byId,
  id => {
    const indicator = byId.get(id)
    return indicator ? privacyLabel(indicator, false) : id
  },
  TODAY
)
const template = describeInsight(
  association,
  byId,
  id => `{{${insightIndicatorIds(association).indexOf(id)}}}`,
  TODAY
).headline
const snapshotId = savedInsightDocumentId(association.key, curationEvidenceVersion(association))

/** Seeds a valid indicator document, as the other rules specs do, without
 * going through the create rules: the historical snapshot is the object under
 * test, not the indicator creation contract. */
async function seedIndicator(indicator: Indicator) {
  await environment.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'users', OWNER, 'indicators', indicator.id), {
      group: indicator.group,
      name: indicator.name,
      abbreviation: indicator.abbreviation,
      emoji: indicator.emoji,
      valueType: indicator.valueType,
      frequency: indicator.frequency,
      sortOrder: indicator.sortOrder,
      ...(indicator.numeric ? { numeric: indicator.numeric } : {}),
      ...(indicator.scale ? { scale: indicator.scale } : {}),
      ...(indicator.options ? { options: indicator.options } : {}),
      ...(indicator.desiredDirection ? { desiredDirection: indicator.desiredDirection } : {}),
      ...(indicator.idealRange ? { idealRange: indicator.idealRange } : {}),
      ...(indicator.dailyAggregation ? { dailyAggregation: indicator.dailyAggregation } : {}),
      firstEntryAt: null,
      archivedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    })
  })
}

function waitForTimeline(uid: string): Promise<SavedInsight[]> {
  return new Promise((resolve, reject) => {
    const unsubscribe = subscribeSavedInsights(
      uid,
      insights => {
        unsubscribe()
        resolve(timelineSavedInsights(insights))
      },
      error => {
        unsubscribe()
        reject(error)
      }
    )
  })
}

beforeAll(async () => {
  if (!host || !port) throw new Error('Run with the local Firestore emulator')
  environment = await initializeTestEnvironment({
    projectId: 'demo-pulsar-codex',
    firestore: {
      host,
      port: Number(port),
      rules: readFileSync(fileURLToPath(new URL('../../firestore.rules', import.meta.url)), 'utf8')
    }
  })
})

beforeEach(async () => {
  await environment.clearFirestore()
  state.db = environment.authenticatedContext(OWNER).firestore()
  await seedIndicator(factor)
  await seedIndicator(result)
})

afterAll(async () => {
  await environment?.cleanup()
})

describe('historical snapshot details against Security Rules', () => {
  it('opens by the persisted identity, survives record edits, deletions, rename, archive and reload', async () => {
    // A real like stores the snapshot and the feedback atomically.
    await likeInsight(OWNER, association, description, template)
    const database = state.db as Firestore
    const snapshotRef = doc(database, 'users', OWNER, 'savedInsights', snapshotId)
    const stored = (await getDoc(snapshotRef)).data()
    expect(stored).toBeTruthy()
    expect(stored!.headline).toBe(description.headline)

    // Opening the details resolves the snapshot by its persisted identity.
    const opened = await waitForTimeline(OWNER)
    expect(opened).toHaveLength(1)
    const detail = opened.find(item => item.id === snapshotId)!
    expect(detail.hypothesisKey).toBe(association.key)
    expect(detail.evidenceVersion).toBe(curationEvidenceVersion(association))
    expect(detail.period).toEqual(association.period)
    expect(detail.sampleSize).toBe(association.pairedDays)
    expect(detail.metric).toBe(description.metric)
    expect(detail.detail).toEqual(description.detail)
    expect(detail.headlineTemplate).toBe(template)

    // Editing records after the like: today's entries through the real
    // repository and rules.
    const saved = await saveDailyEntries(OWNER, [
      { indicator: factor, value: { boolean: true }, note: '' },
      { indicator: result, value: { number: 9 }, note: '' }
    ])
    // Deleting records after the like, including the ones just created.
    await deleteEntry(OWNER, `${factor.id}_${saved.localDate}`)
    const todaysResult = await getDocs(
      query(
        collection(database, 'users', OWNER, 'entries'),
        where('indicatorId', '==', result.id),
        where('localDate', '==', saved.localDate)
      )
    )
    expect(todaysResult.size).toBeGreaterThanOrEqual(1)
    await deleteEntry(OWNER, todaysResult.docs[0].id)

    // Renaming, archiving and changing the current desired direction.
    await updateIndicator(OWNER, factor.id, { name: 'Treino de força' })
    await updateIndicator(OWNER, result.id, { desiredDirection: 'higher' })
    await archiveIndicator(OWNER, result.id)

    // The immutable snapshot was not recalculated or rewritten.
    expect((await getDoc(snapshotRef)).data()).toEqual(stored)

    // The reload opens the same historical detail by the same identity.
    const reloaded = await waitForTimeline(OWNER)
    expect(reloaded).toHaveLength(1)
    expect(reloaded[0]).toEqual(detail)

    // The labels follow the current indicators and the privacy mode; the
    // evidence never depends on the indicators still existing.
    const renamed = new Map<string, Indicator>([
      [factor.id, { ...factor, name: 'Treino de força' }],
      [result.id, { ...result, archivedAt: '2026-11-21T00:00:00.000Z' }]
    ])
    const sigilLabels = snapshotIndicatorLabels(detail, renamed, false)
    expect(sigilLabels).toEqual(['EXE', 'ENE'])
    expect(snapshotHeadline(detail, sigilLabels)).toBe(
      `Sua ENE tende a ser maior nos dias com EXE.`
    )
    expect(snapshotSigil(detail, sigilLabels)).toBe('EXE → ENE')
    const nameLabels = snapshotIndicatorLabels(detail, renamed, true)
    expect(snapshotHeadline(detail, nameLabels)).toBe(
      `Sua Energia tende a ser maior nos dias com Treino de força.`
    )
    expect(snapshotSigil(detail, nameLabels)).toBe('Treino de força → Energia')

    // The historical chart keeps the preserved numbers of the snapshot.
    const chart = snapshotChart(detail, renamed, false)
    expect(chart).not.toBeNull()
    expect(chart!.kind).toBe('bars')
    if (chart!.kind === 'bars') {
      expect(chart.label).toBe('Média de ENE por dia com EXE')
      expect(chart.bars.map(bar => bar.value)).toEqual([
        association.trueResultMean,
        association.falseResultMean
      ])
      expect(chart.bars.map(bar => bar.display)).toEqual(['8/10', '4/10'])
    }

    // Reading the evidence never depended on the current indicator documents.
    const withoutIndicators = snapshotIndicatorLabels(detail, new Map(), false)
    expect(withoutIndicators).toEqual(['EXE', 'ENE'])
    expect(snapshotChart(detail, new Map(), true)?.kind).toBe('bars')
  })

  it('denies the historical detail to another account and keeps the timelines isolated', async () => {
    await likeInsight(OWNER, association, description, template)
    const other = environment.authenticatedContext(OTHER).firestore()

    // Another authenticated account cannot open the owner detail by identity.
    await assertFails(getDoc(doc(other, 'users', OWNER, 'savedInsights', snapshotId)))
    await assertFails(getDocs(collection(other, 'users', OWNER, 'savedInsights')))

    // The other account has its own empty timeline and no owner data.
    state.db = other
    const otherTimeline = await waitForTimeline(OTHER)
    expect(otherTimeline).toHaveLength(0)
    await expect(waitForTimeline(OWNER)).rejects.toThrow()

    // The owner still reads the same snapshot.
    state.db = environment.authenticatedContext(OWNER).firestore()
    const ownerTimeline = await waitForTimeline(OWNER)
    expect(ownerTimeline.map(item => item.id)).toEqual([snapshotId])
    const insight: Insight = association
    expect(insight.kind).toBe('association')
  })
})