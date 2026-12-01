export type Variant = 'classic' | 'hardcore' | 'soullink' | 'custom'
export type RunStatus = 'active' | 'won' | 'lost'

export interface RuleSet {
  dupes: boolean
  shiny: boolean
  nicknames: boolean
  levelCaps: boolean
  noItems: boolean
  setMode: boolean
}

export interface CustomGame {
  name: string
  gen: number
  locations: string[]
}

/** One of the Soul Link partner's Pokémon, as imported from their share code. */
export interface PartnerMon {
  speciesId?: number
  nickname?: string
  level?: number
  status: EncounterStatus
}

export interface SoulLinkPartner {
  importedAt: number
  /** Partner's encounters keyed by location — paired with ours by the same location. */
  mons: Record<string, PartnerMon>
}

export interface Run {
  id?: number
  name: string
  gameId: string
  /** Present for ROM hacks / user-defined games; overrides `gameId`'s data. */
  customGame?: CustomGame
  variant: Variant
  rules: RuleSet
  customRules: string[]
  partnerName?: string
  partner?: SoulLinkPartner
  /** The run's ace — its star Pokémon (an encounter id); can change during the run. */
  aceId?: number
  extraLocations: string[]
  /** Post-game places shown before the champion is beaten (the player opened them early). */
  showPostgame?: boolean
  /**
   * The post-game, played on after the main win (status stays 'won'): an extra goal of its own.
   * Ongoing while endedAt is unset; result says how it ended.
   */
  postgame?: { startedAt: number; endedAt?: number; result?: 'won' | 'lost' }
  /** Manual badge count, used only for games without boss data. */
  badges: number
  /** Boss ids (from the game's data) marked as beaten. */
  defeatedBosses?: string[]
  status: RunStatus
  createdAt: number
  endedAt?: number
}

export type EncounterStatus = 'party' | 'box' | 'dead' | 'missed'

export interface Death {
  at: number
  level?: number
  killer?: string
  location?: string
  cause?: string
  epitaph?: string
}

export interface Encounter {
  id?: number
  runId: number
  location: string
  /** Absent when a missed encounter's species is unknown. */
  speciesId?: number
  status: EncounterStatus
  nickname?: string
  level?: number
  nature?: string
  ability?: string
  gender?: 'm' | 'f'
  shiny?: boolean
  notes?: string
  /** Up to four known moves (PokeAPI slugs). */
  moves?: string[]
  /** Sort key within the party / box. */
  order: number
  createdAt: number
  death?: Death
}

/** A champion team, frozen at the moment it entered the Hall of Fame (kept even if the run is deleted). */
export interface HallOfFameEntry {
  id?: number
  runId?: number
  runName: string
  gameId: string
  gameName: string
  variant: Variant
  trainer?: string
  partnerName?: string
  enteredAt: number
  /** How long the run took, from creation to victory. */
  startedAt: number
  team: { speciesId?: number; nickname?: string; level?: number; shiny?: boolean; location: string; ace?: boolean }[]
  stats: { caught: number; deaths: number; badges: number }
  /** The fallen, remembered alongside the champions. */
  fallen: { speciesId?: number; nickname?: string }[]
  /** The post-game, completed after the main win: the ribbon on the same plaque. */
  postgame?: { at: number; team: HallOfFameEntry['team']; deaths: number }
}

/**
 * Journal entries for moments the rest of the data doesn't timestamp: evolutions and boss wins.
 * (Catches, misses, deaths and the run's start/end are read straight from their own records.)
 */
export interface JournalEvent {
  id?: number
  runId: number
  at: number
  kind: 'evolve' | 'trade' | 'boss' | 'ace'
  encounterId?: number
  /** Evolution / in-game trade: species before and after. */
  from?: number
  to?: number
  bossId?: string
  bossName?: string
  /** Boss win: whether it was a gym (a badge). */
  gym?: boolean
}
