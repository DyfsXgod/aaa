import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, initial, scenarios } from '../src/model.ts'
test('Базовый расчёт', () => {
  assert.deepEqual(calculate(initial), {
    revenue: 100000,
    annual: 1200000,
    profit: 50000,
    threshold: 100,
    payback: 6,
  })
})
test('Три сценария при базовой цене', () => {
  const rows = scenarios.map((s) => calculate({ ...initial, ...s }))
  assert.deepEqual(
    rows.map((r) => r.revenue),
    [30000, 100000, 250000],
  )
  assert.deepEqual(
    rows.map((r) => r.profit),
    [-10000, 50000, 170000],
  )
  assert.deepEqual(
    rows.map((r) => r.threshold),
    [80, 100, 160],
  )
  assert.deepEqual(
    rows.map((r) => r.payback),
    [null, 6, 300000 / 170000],
  )
})
test('Нулевая прибыль и нулевая цена', () => {
  assert.equal(calculate({ ...initial, people: 100 }).payback, null)
  assert.equal(calculate({ ...initial, price: 0 }).threshold, null)
  assert.equal(calculate({ ...initial, price: 0, cost: 0 }).threshold, 0)
})
test('Произвольные параметры и округление порога вверх', () => {
  assert.deepEqual(calculate({ people: 150, price: 733, cost: 45301, initial: 500000 }), {
    revenue: 109950,
    annual: 1319400,
    profit: 64649,
    threshold: 62,
    payback: 500000 / 64649,
  })
})
