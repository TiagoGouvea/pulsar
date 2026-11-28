import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, getDoc, getDocs, type Firestore } from 'firebase/firestore'
import type { Insight, DayPortraitInsight } from '@features/insights/types'
import type { InsightDescription } from '@features/insights/describe'

const state = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@lib/firebase/config', () => ({
  get db() {
    return state.db
  }
}))

import { likeInsight, dislikeInsight } from '@features/curation/repository'
import { insightFeedbackDocumentId, savedInsightDocumentId } from '@features/curation/model'
import { doc } from 'firebase/firestore'

const OWNER = 'repository-owner'
const KEY = 'association:exercise:energy'
const VERSION = `${KEY}#v1`
let environment: RulesTestEnvironment
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '').split(':')

const insight: Insight = {
  key: KEY,
  evidenceVersion: VERSION,
  kind: 'association',
  insightClass: 'association',
  quality: 'exploratory',
  noveltyDate: '2026-11-20',
  strength: 1,
  orderSample: 20,
  factorId: 'exercise',
  resultId: 'energy',
  pairedDays: 20,
  period: { from: '2026-11-01', to: '2026-11-20' },
  rule: 'booleanFactorScale010Result',
  trueDays: 10,
  falseDays: 10,
  trueResultMean: 7,
  falseResultMean: 5,
  difference: 2,
  threshold: 1.5,
  standardDeviation: null
}
const description: InsightDescription = {
  category: 'Possível associação',
  sigil: 'EXE',
  headline: 'Conclusão registrada.',
  metric: null,
  basis: '20 dias',
  filtro: null,
  limitation: null,
  ressalva: null,
  detail: [{ label: 'Valor', value: '0' }]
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
})
afterAll(async () => {
  await environment?.cleanup()
})

describe('real curation repository against Security Rules', () => {
  it('persists the exact client snapshot, restores its references and keeps repeated concurrent likes idempotent', async () => {
    await Promise.all([
      likeInsight(OWNER, insight, description),
      likeInsight(OWNER, insight, description)
    ])
    const database = state.db as Firestore
    const saved = await getDocs(collection(database, 'users', OWNER, 'savedInsights'))
    const feedback = await getDocs(collection(database, 'users', OWNER, 'insightFeedback'))
    expect(saved.size).toBe(1)
    expect(feedback.size).toBe(1)
    expect(saved.docs[0].id).toBe(savedInsightDocumentId(KEY, VERSION))
    expect(feedback.docs[0].id).toBe(insightFeedbackDocumentId(KEY, VERSION))
    expect(saved.docs[0].data().indicatorIds).toEqual(['exercise', 'energy'])
    expect(saved.docs[0].data().detail).toEqual([{ label: 'Valor', value: '0' }])
    const before = saved.docs[0].data()
    await likeInsight(
      OWNER,
      { ...insight, orderSample: 30 },
      { ...description, headline: 'Changed later' }
    )
    expect((await getDoc(saved.docs[0].ref)).data()).toEqual(before)
  })

  it('keeps both server timestamps and the snapshot when the feedback flips between dislike and like', async () => {
    await likeInsight(OWNER, insight, description)
    const reference = doc(
      state.db as Firestore,
      'users',
      OWNER,
      'insightFeedback',
      insightFeedbackDocumentId(KEY, VERSION)
    )
    const original = (await getDoc(reference)).data()
    await dislikeInsight(OWNER, insight)
    expect((await getDoc(reference)).data()?.action).toBe('disliked')
    await likeInsight(OWNER, insight, description)
    const updated = (await getDoc(reference)).data()
    expect(updated?.action).toBe('liked')
    expect(updated?.createdAt).toEqual(original?.createdAt)
    expect(
      (await getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))).size
    ).toBe(1)
  })

  it('rejects access by another session without leaving a partial snapshot or feedback', async () => {
    state.db = environment.authenticatedContext('other-user').firestore()
    await expect(likeInsight(OWNER, insight, description)).rejects.toThrow()
    state.db = environment.authenticatedContext(OWNER).firestore()
    expect(
      (await getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))).size
    ).toBe(0)
    expect(
      (await getDocs(collection(state.db as Firestore, 'users', OWNER, 'insightFeedback'))).size
    ).toBe(0)
  })
  it('persists maximum snapshot and feedback atomically under concurrent likes', async () => {
    const maximum: DayPortraitInsight = {
      key: 'portrait:day',
      evidenceVersion: 'portrait:day#maximum',
      kind: 'dayPortrait',
      insightClass: 'factual',
      quality: 'descriptive',
      noveltyDate: '2026-11-20',
      strength: 0,
      orderSample: 32,
      day: '2026-11-20',
      entryCount: 32,
      period: { from: '2026-11-20', to: '2026-11-20' },
      items: Array.from({ length: 32 }, (_, i) => ({
        indicatorId: `indicator-${i}`,
        aggregate: {
          indicatorId: `indicator-${i}`,
          localDate: '2026-11-20',
          valueType: 'boolean',
          value: { boolean: true },
          count: 1
        }
      }))
    }
    const maximumDescription: InsightDescription = {
      category: 'é'.repeat(120),
      sigil: 'é'.repeat(120),
      headline: 'é'.repeat(800),
      metric: 'é'.repeat(200),
      basis: 'é'.repeat(400),
      filtro: 'é'.repeat(400),
      limitation: 'é'.repeat(400),
      ressalva: 'é'.repeat(400),
      detail: Array.from({ length: 16 }, () => ({ label: 'é'.repeat(80), value: 'é'.repeat(120) }))
    }
    await Promise.all([
      likeInsight(OWNER, maximum, maximumDescription),
      likeInsight(OWNER, maximum, maximumDescription)
    ])
    const saved = await getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))
    const feedback = await getDocs(
      collection(state.db as Firestore, 'users', OWNER, 'insightFeedback')
    )
    expect(saved.size).toBe(1)
    expect(feedback.size).toBe(1)
    expect(saved.docs[0].data().indicatorIds).toHaveLength(32)
    expect(saved.docs[0].data().detail).toHaveLength(16)
    expect(saved.docs[0].data().headline).toBe(maximumDescription.headline)
  })

  it('persists explicit zero, null and empty detail through the real repository', async () => {
    await likeInsight(
      OWNER,
      { ...insight, orderSample: 0 },
      { ...description, sigil: null, metric: null, detail: [] }
    )
    const saved = await getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))
    expect(saved.docs[0].data().sampleSize).toBe(0)
    expect(saved.docs[0].data().sigil).toBeNull()
    expect(saved.docs[0].data().detail).toEqual([])
  })
})
