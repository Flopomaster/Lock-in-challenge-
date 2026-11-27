import raw from './moves.json'

export interface Move {
  /** PokeAPI slug, e.g. "rock-tomb". */
  n: string
  t: string
  /** Base power; null for status / variable-power moves. */
  p: number | null
  /** Category: physical, special or status. */
  c: 'p' | 's' | 'x'
  /** Generation the move was introduced in. */
  g: number
}

export const MOVES = raw as Move[]
const BY_SLUG = new Map(MOVES.map((m) => [m.n, m]))

export const getMove = (slug: string | undefined) => (slug ? BY_SLUG.get(slug) : undefined)

/** Moves that hit several times: average hits per use (2–5-hit moves land ~3 times). */
const HITS: Record<string, number> = {
  'arm-thrust': 3, 'fury-swipes': 3, 'fury-attack': 3, 'double-slap': 3, 'comet-punch': 3, 'pin-missile': 3, 'spike-cannon': 3, barrage: 3,
  'bullet-seed': 3, 'icicle-spear': 3, 'rock-blast': 3, 'bone-rush': 3, 'tail-slap': 3, 'water-shuriken': 3, 'scale-shot': 3,
  'double-kick': 2, bonemerang: 2, 'double-hit': 2, 'dual-chop': 2, 'gear-grind': 2, twineedle: 2, 'dual-wingbeat': 2,
  'double-iron-bash': 2, 'dragon-darts': 2, 'tachyon-cutter': 2, 'triple-kick': 3, 'triple-axel': 5, 'surging-strikes': 3,
}
/** A usual power for moves whose power depends on weight, speed, happiness... (null in the data). */
const VARIABLE_POWER: Record<string, number> = {
  'low-kick': 80, 'grass-knot': 80, 'heat-crash': 80, 'heavy-slam': 80, 'gyro-ball': 60, 'electro-ball': 60, return: 100, frustration: 100,
  magnitude: 70, flail: 60, reversal: 60, 'crush-grip': 80, 'wring-out': 80, punishment: 60, 'natural-gift': 70, 'hidden-power': 60,
  'trump-card': 60, present: 40, 'stored-power': 40, 'power-trip': 40, 'beat-up': 30, 'spit-up': 60, fling: 50,
}

/** Rough damage per use (multi-hit moves count every hit); 0 for status and fixed-damage moves. */
export function movePower(m: Move | undefined): number {
  if (!m || m.c === 'x') return 0
  const base = m.p ?? VARIABLE_POWER[m.n] ?? 0
  return base > 1 ? base * (HITS[m.n] ?? 1) : 0
}

/** A move that deals type-based damage (status moves and fixed-damage oddities don't count for coverage). */
export const isDamaging = (m: Move | undefined): m is Move => movePower(m) > 0

export const moveName = (slug: string) =>
  slug
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ')

export function searchMoves(query: string, gen: number, limit = 40): Move[] {
  const q = query.toLowerCase().replace(/[^a-z0-9]/g, '')
  const pool = MOVES.filter((m) => m.g <= gen)
  if (!q) return pool.slice(0, limit)
  const key = (m: Move) => m.n.replace(/-/g, '')
  return [...pool.filter((m) => key(m).startsWith(q)), ...pool.filter((m) => !key(m).startsWith(q) && key(m).includes(q))].slice(0, limit)
}
