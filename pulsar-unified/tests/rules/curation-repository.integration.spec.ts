import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, getDoc, getDocs, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore'
import type { Insight, DayPortraitInsight } from '@features/insights/types'
import type { InsightDescription } from '@features/insights/describe'

const state = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@lib/firebase/config', () => ({
  get db() {
    return state.db
  }
}))

import { likeInsight, dislikeInsight, subscribeInsightFeedback, subscribeSavedInsights } from '@features/curation/repository'
import { buildSavedInsightDraft, insightFeedbackDocumentId, savedInsightDocumentId, validateSavedInsightDraft } from '@features/curation/model'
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
      likeInsight(OWNER, insight, description, '{{0}} e {{1}}'),
      likeInsight(OWNER, insight, description, '{{0}} e {{1}}')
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
      { ...description, headline: 'Changed later' },
      '{{0}} e {{1}}'
    )
    expect((await getDoc(saved.docs[0].ref)).data()).toEqual(before)
  })

  it('keeps both server timestamps and the snapshot when the feedback flips between dislike and like', async () => {
    await likeInsight(OWNER, insight, description, '{{0}} e {{1}}')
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
    await likeInsight(OWNER, insight, description, '{{0}} e {{1}}')
    const updated = (await getDoc(reference)).data()
    expect(updated?.action).toBe('liked')
    expect(updated?.createdAt).toEqual(original?.createdAt)
    expect(
      (await getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))).size
    ).toBe(1)
  })

  it('rejects access by another session without leaving a partial snapshot or feedback', async () => {
    state.db = environment.authenticatedContext('other-user').firestore()
    await expect(likeInsight(OWNER, insight, description, '{{0}} e {{1}}')).rejects.toThrow()
    state.db = environment.authenticatedContext(OWNER).firestore()
    expect(
      (await getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))).size
    ).toBe(0)
    expect(
      (await getDocs(collection(state.db as Firestore, 'users', OWNER, 'insightFeedback'))).size
    ).toBe(0)
  })
  it('allows a structured retry after a rejected write without leaving an orphan', async () => {
    state.db = environment.authenticatedContext('other-user').firestore()
    await expect(likeInsight(OWNER, insight, description, '{{0}} e {{1}}')).rejects.toThrow()
    state.db = environment.authenticatedContext(OWNER).firestore()
    const database = state.db as Firestore
    expect((await getDocs(collection(database, 'users', OWNER, 'savedInsights'))).size).toBe(0)
    expect((await getDocs(collection(database, 'users', OWNER, 'insightFeedback'))).size).toBe(0)
    await likeInsight(OWNER, insight, description, '{{0}} e {{1}}')
    const saved = await getDocs(collection(database, 'users', OWNER, 'savedInsights'))
    const feedback = await getDocs(collection(database, 'users', OWNER, 'insightFeedback'))
    expect(saved.size).toBe(1)
    expect(feedback.size).toBe(1)
    expect(saved.docs[0].data().headlineTemplate).toBe('{{0}} e {{1}}')
    expect(JSON.parse(saved.docs[0].data().evidenceJson)).toEqual(insight)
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
      likeInsight(OWNER, maximum, maximumDescription, '{{0}}'),
      likeInsight(OWNER, maximum, maximumDescription, '{{0}}')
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

  it('stores structured evidence and indexed sentence with explicit false and zero, and restores both subscriptions', async () => {
    const portrait: DayPortraitInsight = {
      key: 'portrait:day', evidenceVersion: 'portrait:day#false-zero', kind: 'dayPortrait',
      insightClass: 'factual', quality: 'descriptive', noveltyDate: '2026-11-20', strength: 0,
      orderSample: 2, day: '2026-11-20', entryCount: 2, period: { from: '2026-11-20', to: '2026-11-20' },
      items: [
        { indicatorId: 'exercise', aggregate: { indicatorId: 'exercise', localDate: '2026-11-20', valueType: 'boolean', value: { boolean: false }, count: 1 } },
        { indicatorId: 'energy', aggregate: { indicatorId: 'energy', localDate: '2026-11-20', valueType: 'scale', value: { number: 0 }, count: 1 } }
      ]
    }
    const template = 'Hoje: {{0}} não e {{1}} 0.'
    await Promise.all([likeInsight(OWNER, portrait, description, template), likeInsight(OWNER, portrait, description, template)])
    const documents = await getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))
    expect(documents.size).toBe(1)
    expect(JSON.parse(documents.docs[0].data().evidenceJson)).toEqual(portrait)
    expect(documents.docs[0].data().headlineTemplate).toBe(template)
    expect(documents.docs[0].data().indicatorIds).toEqual(['exercise', 'energy'])
    await new Promise<void>((resolve, reject) => {
      const unsubscribe = subscribeSavedInsights(OWNER, snapshots => {
        if (!snapshots.length) return
        try {
          expect(JSON.parse(snapshots[0].evidenceJson!)).toEqual(portrait)
          expect(snapshots[0].headlineTemplate).toBe(template)
          unsubscribe(); resolve()
        } catch (error) { unsubscribe(); reject(error) }
      }, reject)
    })
    await new Promise<void>((resolve, reject) => {
      const unsubscribe = subscribeInsightFeedback(OWNER, feedback => {
        if (!feedback.length) return
        try { expect(feedback[0].action).toBe('liked'); unsubscribe(); resolve() }
        catch (error) { unsubscribe(); reject(error) }
      }, reject)
    })
  })

  it('enforces evidence and template size limits in the real repository and rules', async () => {
    const extended = { ...insight, padding: '' }
    const paddingLength = 32768 - JSON.stringify(extended).length
    const atLimit = { ...extended, padding: 'x'.repeat(paddingLength) }
    const template = '{{0}}' + 'x'.repeat(795)
    expect(JSON.stringify(atLimit)).toHaveLength(32768)
    await likeInsight(OWNER, atLimit, description, template)
    const database = state.db as Firestore
    const savedRef = doc(database, 'users', OWNER, 'savedInsights', savedInsightDocumentId(KEY, VERSION))
    expect((await getDoc(savedRef)).data()?.evidenceJson).toHaveLength(32768)
    expect((await getDoc(savedRef)).data()?.headlineTemplate).toHaveLength(800)
    const tooLong = { ...atLimit, padding: `${atLimit.padding}x` }
    await expect(likeInsight(OWNER, tooLong, description, '{{0}}')).rejects.toThrow()
    expect((await getDocs(collection(database, 'users', OWNER, 'savedInsights'))).size).toBe(1)
    expect((await getDocs(collection(database, 'users', OWNER, 'insightFeedback'))).size).toBe(1)
    const draft = buildSavedInsightDraft(insight, description, '{{0}}')
    const target = doc(database, 'users', OWNER, 'savedInsights', savedInsightDocumentId(KEY, 'invalid'))
    await assertFails(setDoc(target, { ...draft, evidenceVersion: 'invalid', evidenceJson: 'x'.repeat(32769), likedAt: serverTimestamp() }))
    await assertFails(setDoc(target, { ...draft, evidenceVersion: 'invalid', headlineTemplate: 'x'.repeat(801), likedAt: serverTimestamp() }))
    await expect(likeInsight(OWNER, { ...insight, evidenceVersion: 'bad-index' }, description, '{{2}}')).rejects.toThrow()
  })

  it('enforces the client UTF-16 detail limit and the server code point bound', async () => {
    await likeInsight(OWNER, insight, { ...description, detail: [{ label: '😀'.repeat(40), value: 'ok' }] }, '{{0}}')
    const different = { ...insight, evidenceVersion: 'too-long-detail' }
    const over = { ...description, detail: [{ label: '😀'.repeat(41), value: 'ok' }] }
    await expect(likeInsight(OWNER, different, over, '{{0}}')).rejects.toThrow()
    const database = state.db as Firestore
    const ref = doc(database, 'users', OWNER, 'savedInsights', savedInsightDocumentId(KEY, different.evidenceVersion))
    const draft = buildSavedInsightDraft(different, { ...description, detail: [{ label: '😀'.repeat(81), value: 'ok' }] }, '{{0}}')
    await assertFails(setDoc(ref, { ...draft, likedAt: serverTimestamp() }))
  })

  it('aligns client and rules for identical detail payloads around UTF-16 boundaries', async () => {
    const database = state.db as Firestore
    for (const [field, limit] of [['label', 80], ['value', 120]] as const) {
      for (const suffix of ['x', '😀']) {
        for (const delta of [-1, 0, 1]) {
          const length = limit + delta
          const text = 'x'.repeat(length - suffix.length) + suffix
          const version = `${field}-${suffix === 'x' ? 'ascii' : 'supplementary'}-${delta}`
          const item = { ...insight, evidenceVersion: version }
          const line = { label: 'ok', value: 'ok', [field]: text }
          const draft = buildSavedInsightDraft(item, { ...description, detail: [line] }, '{{0}}')
          expect(validateSavedInsightDraft(draft) === null).toBe(delta <= 0)
          const ref = doc(database, 'users', OWNER, 'savedInsights', savedInsightDocumentId(KEY, version))
          const write = setDoc(ref, { ...draft, likedAt: serverTimestamp() })
          if (delta <= 0) await assertSucceeds(write)
          else await assertFails(write)
        }
      }
    }
  })

  it('rejects mismatched structured identity, references, metrics and malformed templates before writing', async () => {
    const draft = buildSavedInsightDraft(insight, description, '{{0}} e {{1}}')
    expect(validateSavedInsightDraft({ ...draft, indicatorIds: ['energy', 'exercise'] })).not.toBeNull()
    expect(validateSavedInsightDraft({ ...draft, sampleSize: 0 })).not.toBeNull()
    expect(validateSavedInsightDraft({ ...draft, evidenceJson: JSON.stringify({ ...insight, pairedDays: null }) })).not.toBeNull()
    expect(validateSavedInsightDraft({ ...draft, headlineTemplate: '{{0}} {{bad}}' })).not.toBeNull()
    expect(validateSavedInsightDraft({ ...draft, headlineTemplate: '{{2}}' })).not.toBeNull()
  })

  it('accepts all detail positions at the supplementary Unicode limit', async () => {
    const draft = buildSavedInsightDraft(insight, {
      ...description,
      detail: Array.from({ length: 16 }, () => ({ label: '😀'.repeat(39) + 'xx', value: '😀'.repeat(59) + 'xx' }))
    }, '{{0}}')
    expect(validateSavedInsightDraft(draft)).toBeNull()
    const ref = doc(state.db as Firestore, 'users', OWNER, 'savedInsights', savedInsightDocumentId(KEY, VERSION))
    await assertSucceeds(setDoc(ref, { ...draft, likedAt: serverTimestamp() }))
  })

  it('rejects new unstructured snapshots while legacy reads remain available', async () => {
    await expect(likeInsight(OWNER, insight, description)).rejects.toThrow('curation/missing-evidence')
    const database = state.db as Firestore
    const draft = buildSavedInsightDraft(insight, description)
    const ref = doc(database, 'users', OWNER, 'savedInsights', savedInsightDocumentId(KEY, VERSION))
    await assertFails(setDoc(ref, { ...draft, likedAt: serverTimestamp() }))
    expect((await getDocs(collection(database, 'users', OWNER, 'insightFeedback'))).size).toBe(0)
    await environment.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), 'users', OWNER, 'savedInsights', savedInsightDocumentId(KEY, VERSION)), { ...draft, likedAt: serverTimestamp() })
    })
    await new Promise<void>((resolve, reject) => {
      const unsubscribe = subscribeSavedInsights(OWNER, snapshots => {
        if (!snapshots.length) return
        try { expect(snapshots[0].hypothesisKey).toBe(KEY); unsubscribe(); resolve() }
        catch (error) { unsubscribe(); reject(error) }
      }, reject)
    })
  })

  it('persists explicit zero, null and empty detail through the real repository', async () => {
    await likeInsight(
      OWNER,
      { ...insight, orderSample: 0 },
      { ...description, sigil: null, metric: null, detail: [] },
      '{{0}} e {{1}}'
    )
    const saved = await getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))
    expect(saved.docs[0].data().sampleSize).toBe(0)
    expect(saved.docs[0].data().sigil).toBeNull()
    expect(saved.docs[0].data().detail).toEqual([])
  })
})
