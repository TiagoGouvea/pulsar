// @vitest-environment jsdom
import React from 'react'
import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, type Firestore } from 'firebase/firestore'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { InsightCard as Card } from '@features/insights/useInsights'

const state = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@lib/firebase/config', () => ({ get db() { return state.db } }))
import { InsightCard } from '../../src/components/insights/InsightCard'
import { useLikes } from '@features/curation/useLikes'
import { insightFeedbackDocumentId, savedInsightDocumentId } from '@features/curation/model'
import { dislikeInsight, likeInsight } from '@features/curation/repository'

const owner = 'dislike-owner'
const card: Card = {
  insight: { kind: 'booleanPresence', key: 'presence:factor', evidenceVersion: 'v1', insightClass: 'factual', quality: 'descriptive', noveltyDate: '2026-11-20', strength: 0, orderSample: 1, indicatorId: 'factor', daysWithAnswer: 1, daysTrue: 0, period: { from: '2026-11-20', to: '2026-11-20' } },
  description: { category: 'Resumo', sigil: 'F', headline: 'Nenhum dia.', metric: null, basis: '1 dia', filtro: null, limitation: null, ressalva: null, detail: [] },
  headlineTemplate: '{{0}}: nenhum dia.', chart: null
}
const id = insightFeedbackDocumentId(card.insight.key, card.insight.evidenceVersion)
let environment: RulesTestEnvironment
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '').split(':')

function Example({ uid }: { uid: string }) {
  const curation = useLikes(uid)
  if (curation.loading) return React.createElement('span', null, 'Carregando')
  if (curation.disliked.has(id)) return null
  return React.createElement(InsightCard, { card, liked: curation.liked.has(id), pending: curation.pending.has(id), failed: curation.failed.has(id), disabled: curation.error, onDislike: () => { void curation.dislike(card) } })
}

beforeAll(async () => {
  if (!host || !port) throw new Error('Run with the local Firestore emulator')
  environment = await initializeTestEnvironment({ projectId: 'demo-pulsar-codex', firestore: { host, port: Number(port), rules: readFileSync('firestore.rules', 'utf8') } })
})
beforeEach(async () => { await environment.clearFirestore(); state.db = environment.authenticatedContext(owner).firestore() })
afterEach(() => cleanup())
afterAll(async () => { await environment?.cleanup() })

describe('card and real repository with authenticated rules', () => {
  it('persists and restores the same disliked version, isolates users and preserves a previous snapshot', async () => {
    await likeInsight(owner, card.insight, card.description, card.headlineTemplate)
    const db = state.db as Firestore
    const snapshotRef = doc(db, 'users', owner, 'savedInsights', savedInsightDocumentId(card.insight.key, card.insight.evidenceVersion))
    const before = (await getDoc(snapshotRef)).data()
    const view = render(React.createElement(Example, { uid: owner }))
    const button = await screen.findByRole('button', { name: 'Dispensar: Nenhum dia.' })
    fireEvent.click(button)
    fireEvent.click(button)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Dispensar: Nenhum dia.' })).toBeNull())
    const result = await getDoc(doc(db, 'users', owner, 'insightFeedback', id))
    expect(result.data()?.action).toBe('disliked')
    expect(result.data()?.hypothesisKey).toBe(card.insight.key)
    expect(result.data()?.evidenceVersion).toBe(card.insight.evidenceVersion)
    expect((await getDoc(snapshotRef)).data()).toEqual(before)
    expect((await getDocs(collection(db, 'users', owner, 'savedInsights'))).size).toBe(1)
    view.unmount()
    render(React.createElement(Example, { uid: owner }))
    await waitFor(() => expect(screen.queryByText('Carregando')).toBeNull())
    expect(screen.queryByText('Nenhum dia.')).toBeNull()
    cleanup()
    state.db = environment.authenticatedContext('other').firestore()
    render(React.createElement(Example, { uid: 'other' }))
    expect(await screen.findByRole('button', { name: 'Dispensar: Nenhum dia.' })).toBeTruthy()
    await expect(dislikeInsight(owner, card.insight)).rejects.toThrow()
  })

  it('creates no snapshot on repeated concurrent dislikes and allows a denied write to be retried', async () => {
    state.db = environment.authenticatedContext('other').firestore()
    await expect(dislikeInsight(owner, card.insight)).rejects.toThrow()
    state.db = environment.authenticatedContext(owner).firestore()
    await Promise.all([dislikeInsight(owner, card.insight), dislikeInsight(owner, card.insight)])
    const db = state.db as Firestore
    const feedback = await getDocs(collection(db, 'users', owner, 'insightFeedback'))
    expect(feedback.size).toBe(1)
    expect(feedback.docs[0].id).toBe(id)
    expect(feedback.docs[0].data().action).toBe('disliked')
    expect((await getDocs(collection(db, 'users', owner, 'savedInsights'))).size).toBe(0)
  })
})
