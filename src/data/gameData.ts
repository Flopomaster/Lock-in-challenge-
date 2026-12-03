import { useEffect, useState } from 'react'

export interface BossMon {
  /** Species (national dex) id; absent for fakemon. */
  s?: number
  /** Form's PokeAPI pokemon id (sprite) and types, for regional/alt forms. */
  f?: number
  ty?: string[]
  /** Name for unresolved (fakemon) entries. */
  n?: string
  l: number
  m?: string[]
  a?: string
  i?: string
  /** Only present when the player picked a starter of this type (rival teams). */
  st?: string
  /** Tera type. */
  tt?: string
}

export type BossType = 'gym-leader' | 'elite-four' | 'rival' | 'evil-team' | 'mini-boss' | 'titan' | 'final'

export interface Boss {
  id: string
  name: string
  type: BossType
  loc: string
  /** Index in `locations` the battle comes after. */
  after: number
  /** Fought only after the league (post-game). */
  pg?: 1
  /** The battle that beats the game, when it isn't the last league battle (BW: Ghetsis). */
  end?: 1
  spec?: string
  double?: boolean
  team: BossMon[]
}

export interface GameData {
  /**
   * pg: only reachable after the league (post-game).
   * g: species there that need something you get later — [species, gym badges needed (99 = after the league), method].
   */
  locations: { n: string; e: number[]; pg?: 1; g?: [number, number, string][] }[]
  bosses: Boss[]
  /** The game's starter choices (species ids), used to read the player's starter type. */
  starters: number[]
}

const FILES = import.meta.glob<GameData>('./games/*.json', { import: 'default' })
const cache = new Map<string, GameData | null>()

export function loadGameData(gameId: string): Promise<GameData | null> {
  if (cache.has(gameId)) return Promise.resolve(cache.get(gameId)!)
  const loader = FILES[`./games/${gameId}.json`]
  if (!loader) {
    cache.set(gameId, null)
    return Promise.resolve(null)
  }
  return loader().then((d) => {
    cache.set(gameId, d)
    return d
  })
}

/** `undefined` while loading, `null` when the game has no generated data (custom games, LGPE). */
export function useGameData(gameId: string | undefined): GameData | null | undefined {
  const [state, setState] = useState<{ id?: string; data?: GameData | null }>({})
  useEffect(() => {
    if (!gameId) return
    let alive = true
    void loadGameData(gameId).then((data) => alive && setState({ id: gameId, data }))
    return () => {
      alive = false
    }
  }, [gameId])
  if (!gameId) return null
  if (cache.has(gameId)) return cache.get(gameId)
  return state.id === gameId ? state.data : undefined
}

/** The battle that beats the game (what the community counts as the win): the Champion, unless the game says otherwise. */
export const endBoss = (data: GameData | null | undefined): Boss | undefined =>
  data?.bosses.find((b) => b.end) ?? data?.bosses.filter((b) => b.type === 'elite-four').at(-1)
