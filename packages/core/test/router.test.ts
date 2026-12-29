import { describe, expect, it } from 'vitest'
import { classify, CLAUDE_MODELS, modelFromOllama, route, type Model } from '../src/index.ts'

const local = modelFromOllama({ name: 'llama3.2:3b', size: 2e9 })
const all: Model[] = [...CLAUDE_MODELS, local]
const hard = 'Design the architecture of a distributed payment system, compare three consistency strategies, prove why the chosen one avoids double spending, and then implement the critical module in Rust with tests.'

describe('classify', () => {
  it.each([
    ['Fix this TypeScript function, it throws an error', 'code'],
    ['Traduis ce texte en anglais', 'translation'],
    ['Résume cet article en trois points', 'summary'],
    ['Écris une histoire sur un dragon', 'creative'],
    ['Compare ces deux stratégies et analyse les risques', 'analysis'],
    ['Rédige un mail à mon propriétaire', 'writing'],
    ['What is the capital of Peru?', 'question']
  ])('%s', (t, k) => expect(classify(t).task).toBe(k))
  it('rates a hard request above a quick one', () => expect(classify(hard).complexity).toBeGreaterThan(classify('What time is it in Lima?').complexity + 0.4))
})

describe('route', () => {
  const pick = (t: string, o = {}) => route(t, all, { enabled: true, priority: 'balanced', blocked: [], ...o })
  it('uses a light model for a quick question and a strong one for a hard task', () => {
    expect(pick('What is the capital of Peru?')!.model.quality).toBeLessThanOrEqual(3)
    expect(pick(hard, { priority: 'quality' })!.model.quality).toBe(Math.max(...all.map(m => m.quality)))
  })
  it('follows the priority', () => {
    expect(pick(hard, { priority: 'economy' })!.model.cost).toBeLessThan(pick(hard, { priority: 'quality' })!.model.cost)
    expect(pick('Say hi', { priority: 'economy' })!.model.id).toBe(local.id)
  })
  it('never picks a blocked model, even by hand or as a fallback', () => {
    const b = CLAUDE_MODELS.map(m => m.id)
    expect(pick(hard, { blocked: b, manual: b[0], fallback: b[1] })!.model.id).toBe(local.id)
  })
  it('returns nothing when no model is allowed', () => {
    expect(pick(hard, { blocked: all.map(m => m.id) })).toBeNull(); expect(route('x', [], { enabled: true, priority: 'speed', blocked: [] })).toBeNull()
  })
  it('respects a manual choice and a disabled router', () => {
    expect(pick('hi', { manual: all[0]!.id })!.how).toBe('manual')
    expect(pick(hard, { enabled: false, fallback: local.id })).toMatchObject({ how: 'off', model: { id: local.id } })
  })
  it('only picks a model that sees images when there are images', () => expect(pick('describe', { needsVision: true, priority: 'economy' })!.model.vision).toBe(true))
  it('explains itself', () => expect(pick(hard)!.reasons.length).toBeGreaterThan(0))
})
