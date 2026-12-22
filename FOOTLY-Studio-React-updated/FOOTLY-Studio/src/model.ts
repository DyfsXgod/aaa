export type Model = { people: number; price: number; cost: number; initial: number }
export const scenarios = [
  { name: 'Консервативный', people: 60, cost: 40000 },
  { name: 'Реалистичный', people: 200, cost: 50000 },
  { name: 'Оптимистичный', people: 500, cost: 80000 },
]
export const initial: Model = { people: 200, price: 500, cost: 50000, initial: 300000 }
export function calculate({ people, price, cost, initial }: Model) {
  const revenue = people * price,
    profit = revenue - cost
  return {
    revenue,
    annual: revenue * 12,
    profit,
    threshold: price > 0 ? Math.ceil(cost / price) : cost === 0 ? 0 : null,
    payback: profit > 0 ? initial / profit : null,
  }
}
