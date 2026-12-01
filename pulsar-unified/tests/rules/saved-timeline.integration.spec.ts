import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, getDocs, type Firestore } from 'firebase/firestore'
import type { Insight, TrendInsight, BooleanPresenceInsight } from '@features/insights/types'
import type { InsightDescription } from '@features/insights/describe'

const state = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@lib/firebase/config', () => ({
  get db() {
    return state.db
  }
}))

import { likeInsight, subscribeSavedInsights } from '@features/curation/repository'
import { timelineSavedInsights } from '@features/curation/timeline'

/**
 * REQ-4-001: the timeline reads the snapshots written by the real repository
 * through the production Security Rules. The subscription stays inside the
 * owner UID, another authenticated account can neither read the timeline nor
 * have its own listener polluted by it, and the delivered order is the
 * deterministic newest-first timeline order.
 */

const OWNER = 'timeline-owner'
const OTHER = 'timeline-other'
let environment: RulesTestEnvironment
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '').split(':')

const trend: TrendInsight = {
  key: 'trend:ene',
  evidenceVersion: 'trend:ene#v1',
  kind: 'trend',
  insightClass: 'trend',
  quality: 'descriptive',
  noveltyDate: '2026-11-20',
  strength: 1,
  orderSample: 12,
  indicatorId: 'ene',
  rule: 'scale010',
  previous: { from: '2026-11-07', to: '2026-11-13', days: 7, mean: 6 },
  current: { from: '2026-11-14', to: '2026-11-20', days: 7, mean: 7.4 },
  difference: 1.4,
  threshold: 1,
  standardDeviation: null,
  period: { from: '2026-11-07', to: '2026-11-20' }
}

const presence: BooleanPresenceInsight = {
  key: 'presence:exe',
  evidenceVersion: 'presence:exe#v1',
  kind: 'booleanPresence',
  insightClass: 'factual',
  quality: 'descriptive',
  noveltyDate: '2026-11-20',
  strength: 0,
  orderSample: 20,
  indicatorId: 'exe',
  daysWithAnswer: 20,
  daysTrue: 12,
  period: { from: '2026-10-22', to: '2026-11-20' }
}

function descriptionOf(insight: Insight): InsightDescription {
  return {
    category: 'Categoria salva',
    sigil: 'SIG',
    headline: `Frase salva de ${insight.key}.`,
    metric: null,
    basis: `Base: ${insight.orderSample} dias`,
    filtro: null,
    limitation: null,
    ressalva: null,
    detail: [{ label: 'Amostra', value: String(insight.orderSample) }]
  }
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

function waitForTimeline(uid: string): Promise<ReturnType<typeof timelineSavedInsights>> {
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

describe('saved conclusions timeline against Security Rules', () => {
  it('delivers only the owner snapshots, newest first, through the real repository', async () => {
    // Two likes of different hypotheses, in a known chronological order.
    await likeInsight(OWNER, presence, descriptionOf(presence), '{{0}}')
    await likeInsight(OWNER, trend, descriptionOf(trend), '{{0}}')

    const database = state.db as Firestore
    const stored = await getDocs(collection(database, 'users', OWNER, 'savedInsights'))
    expect(stored.size).toBe(2)

    const timeline = await waitForTimeline(OWNER)
    expect(timeline).toHaveLength(2)
    // Newest like first: the trend was liked after the presence snapshot.
    expect(timeline[0].hypothesisKey).toBe(trend.key)
    expect(timeline[1].hypothesisKey).toBe(presence.key)
    for (const item of timeline) {
      expect(new Date(item.likedAt).getTime()).not.toBeNaN()
      expect(item.headline).toBe(`Frase salva de ${item.hypothesisKey}.`)
      expect(item.detail).toEqual([{ label: 'Amostra', value: String(item.sampleSize) }])
    }
    // The order matches the server commit time of each snapshot.
    const commits = stored.docs
      .map(document => ({ key: document.data().hypothesisKey, likedAt: document.data().likedAt.toMillis() }))
      .sort((left, right) => right.likedAt - left.likedAt)
    expect(timeline.map(item => item.hypothesisKey)).toEqual(commits.map(item => item.key))
  })

  it('rejects a timeline read of another account and keeps both timelines isolated', async () => {
    await likeInsight(OWNER, trend, descriptionOf(trend), '{{0}}')

    // The owner reads the saved snapshot through the rules.
    const ownerTimeline = await waitForTimeline(OWNER)
    expect(ownerTimeline).toHaveLength(1)
    expect(ownerTimeline[0].hypothesisKey).toBe(trend.key)

    // Another authenticated account cannot read the owner timeline.
    state.db = environment.authenticatedContext(OTHER).firestore()
    await expect(waitForTimeline(OWNER)).rejects.toThrow()
    // The other account starts with an empty timeline of its own.
    const otherTimeline = await waitForTimeline(OTHER)
    expect(otherTimeline).toHaveLength(0)

    // Direct cross reads keep being denied, while the owner still reads them.
    await assertFails(
      getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))
    )
    state.db = environment.authenticatedContext(OWNER).firestore()
    expect((await getDocs(collection(state.db as Firestore, 'users', OWNER, 'savedInsights'))).size).toBe(1)
  })
})