import type { Boss, GameData } from '../data/gameData'
import { GEN_MAX_DEX, getGame } from '../data/games'
import { getSpecies } from '../data/pokedex'
import { db } from './db'
import type { Death, Encounter, EncounterStatus, HallOfFameEntry, Run } from './types'

/**
 * The run's places in order. With `encounters`, post-game places stay hidden until the champion is beaten
 * (or the player opens them), except ones already logged.
 */
export function runLocations(run: Run, data: GameData | null, encounters?: Encounter[]): string[] {
  const hidden = encounters ? lockedPostgame(run, data, encounters) : new Set<string>()
  const base = run.customGame
    ? run.customGame.locations
    : data
      ? data.locations.map((l) => l.n).filter((n) => !hidden.has(n))
      : (getGame(run.gameId)?.locations ?? [])
  const all = [...base, ...run.extraLocations]
  return [...new Set(all)]
}

/** In the post-game: the league is won and the player plays on. */
export const inPostgame = (run: Run) => run.status === 'won' && !!run.postgame && !run.postgame.endedAt

/** Still being played: the main game, or the post-game after the win. */
export const isPlaying = (run: Run) => run.status === 'active' || inPostgame(run)

/** The game has places or battles after the league (so there's a post-game to play on into). */
export const hasPostgame = (data: GameData | null) => !!data && (data.locations.some((l) => l.pg) || data.bosses.some((b) => b.pg))

/** Whether the run has reached the post-game: the champion (the last league battle) is beaten, or the run is over. */
export function postgameReached(run: Run, data: GameData | null) {
  const champion = data?.bosses.filter((b) => b.type === 'elite-four').at(-1)
  return run.status !== 'active' || !champion || !!run.defeatedBosses?.includes(champion.id)
}

/** Whether post-game places and bosses are hidden for now. */
export const postgameHidden = (run: Run, data: GameData | null): data is GameData =>
  !run.customGame && !!data && !run.showPostgame && !postgameReached(run, data)

/** Gym badges won so far (from the bosses marked as beaten); 99 once the post-game is open. */
export function runStage(run: Run, data: GameData | null): number {
  if (!data || !postgameHidden(run, data)) return 99
  return data.bosses.filter((b) => b.type === 'gym-leader' && run.defeatedBosses?.includes(b.id)).length
}

/**
 * The species to offer at a place at the run's current stage, and the ones that come later
 * (they need a rod, Surf, ... that you don't have yet).
 */
export function placeSpecies(run: Run, data: GameData | null, place: string): { now: number[]; later: { s: number; method: string }[] } | undefined {
  const loc = data?.locations.find((l) => l.n === place)
  if (!loc) return undefined
  const stage = runStage(run, data)
  const locked = new Map((loc.g ?? []).filter(([, need]) => need > stage).map(([s, , method]) => [s, method]))
  return { now: loc.e.filter((s) => !locked.has(s)), later: [...locked].map(([s, method]) => ({ s, method })) }
}

/** Post-game places hidden for now (nothing logged there yet). */
export function lockedPostgame(run: Run, data: GameData | null, encounters: Encounter[]): Set<string> {
  if (!postgameHidden(run, data)) return new Set()
  const logged = new Set(encounters.map((e) => e.location))
  return new Set(data.locations.filter((l) => l.pg && !logged.has(l.n)).map((l) => l.n))
}

export const runGameName = (run: Run) => run.customGame?.name ?? getGame(run.gameId)?.name ?? run.gameId

export const runMaxBadges = (run: Run) => (run.customGame ? 8 : (getGame(run.gameId)?.badges ?? 8))

export const displayName = (e: Encounter) => e.nickname || getSpecies(e.speciesId)?.name || '???'

/**
 * Older runs logged the starter at a "Starter" pseudo-location; move it to the place the
 * starter is actually received (when that place is still free).
 */
export async function migrateStarterLocation(encounters: Encounter[], data: GameData) {
  // Place names fixed in later data builds (typos in the source data).
  for (const [from, to] of Object.entries(RENAMED_LOCATIONS)) {
    const e = encounters.find((x) => x.location === from)
    if (e && !encounters.some((x) => x.location === to)) await db.encounters.update(e.id!, { location: to })
  }
  const old = encounters.find((e) => e.location === 'Starter')
  const home = data.locations.find((l) => data.starters.length && data.starters.every((s) => l.e.includes(s)))?.n
  if (!old || !home || encounters.some((e) => e.location === home)) return
  await db.encounters.update(old.id!, { location: home })
}

const RENAMED_LOCATIONS: Record<string, string> = { 'Routes 219': 'Route 219', 'Iccirus City': 'Icirrus City', 'Driftveil Drawbidge': 'Driftveil Drawbridge', 'Tower of Mystery': 'Tower of Mastery' }

export async function toggleBossDefeated(run: Run, boss: Boss) {
  const defeated = new Set(run.defeatedBosses ?? [])
  const beaten = !defeated.has(boss.id)
  if (beaten) defeated.add(boss.id)
  else defeated.delete(boss.id)
  await db.runs.update(run.id!, { defeatedBosses: [...defeated] })
  // Journal: record the win (or take it back when unmarked).
  await db.journal.where({ runId: run.id!, bossId: boss.id }).delete()
  if (beaten)
    await db.journal.add({ runId: run.id!, at: Date.now(), kind: 'boss', bossId: boss.id, bossName: boss.name, gym: boss.type === 'gym-leader' })
}

/** Crowns a Pokémon as the run's ace (or takes the crown away with `undefined`), noting it in the journal. */
export async function setAce(run: Run, encounterId: number | undefined) {
  await db.runs.update(run.id!, { aceId: encounterId })
  if (encounterId !== undefined) await db.journal.add({ runId: run.id!, at: Date.now(), kind: 'ace', encounterId })
  // A run already in the Hall of Fame: crowning (or uncrowning) after the win updates its plaque too.
  const entry = await db.hallOfFame.where({ runId: run.id! }).first()
  if (entry) await markHallOfFameAce(entry, encounterId === undefined ? undefined : await db.encounters.get(encounterId))
}

/**
 * Marks which champion on a Hall of Fame plaque is the ace. The plaque's team is a snapshot, so the
 * Pokémon is matched by where it was caught (unique per encounter in a run) and its species line.
 */
export async function markHallOfFameAce(entry: HallOfFameEntry, ace: Encounter | undefined) {
  const chain = getSpecies(ace?.speciesId)?.chain
  const team = entry.team.map((m) => ({
    ...m,
    ace: (!!ace && m.location === ace.location && getSpecies(m.speciesId)?.chain === chain) || undefined,
  }))
  if (team.some((m, i) => !!m.ace !== !!entry.team[i].ace)) await db.hallOfFame.update(entry.id!, { team })
}

/** Plaques made before the crown existed: take the ace from their run, if the run is still there. */
export async function backfillHallOfFameAces(entries: HallOfFameEntry[]) {
  for (const entry of entries) {
    if (entry.team.some((m) => m.ace) || entry.runId === undefined) continue
    const run = await db.runs.get(entry.runId)
    if (run?.aceId !== undefined) await markHallOfFameAce(entry, await db.encounters.get(run.aceId))
  }
}

export async function createRun(run: Omit<Run, 'id'>): Promise<number> {
  return (await db.runs.add(run as Run)) as number
}

export function updateRun(id: number, patch: Partial<Run>) {
  return db.runs.update(id, patch)
}

export function deleteRun(id: number) {
  return db.transaction('rw', db.runs, db.encounters, db.journal, async () => {
    await db.encounters.where('runId').equals(id).delete()
    await db.journal.where('runId').equals(id).delete()
    await db.runs.delete(id)
  })
}

async function nextOrder(runId: number, status: EncounterStatus) {
  const list = await db.encounters.where({ runId }).filter((e) => e.status === status).toArray()
  return list.reduce((max, e) => Math.max(max, e.order), -1) + 1
}

export async function saveEncounter(enc: Encounter): Promise<void> {
  if (enc.id) {
    const prev = await db.encounters.get(enc.id)
    // Journal: a species change within the same family is an evolution (a different family is a correction).
    const before = getSpecies(prev?.speciesId)
    const after = getSpecies(enc.speciesId)
    if (prev && prev.status !== 'missed' && before && after && before.id !== after.id && before.chain === after.chain)
      await db.journal.add({ runId: enc.runId, at: Date.now(), kind: 'evolve', encounterId: enc.id, from: before.id, to: after.id })
    if (prev && prev.status !== enc.status) enc = { ...enc, order: await nextOrder(enc.runId, enc.status) }
    await db.encounters.put(enc)
  } else {
    await db.encounters.add({ ...enc, order: await nextOrder(enc.runId, enc.status) })
  }
}

/** Journal: an in-game trade — the Pokémon caught here was swapped for another, which takes over the encounter. */
export async function logTrade(enc: Encounter, from: number) {
  if (enc.id) await db.journal.add({ runId: enc.runId, at: Date.now(), kind: 'trade', encounterId: enc.id, from, to: enc.speciesId })
}

export async function moveTo(enc: Encounter, status: EncounterStatus, death?: Death) {
  await db.encounters.update(enc.id!, {
    status,
    order: await nextOrder(enc.runId, status),
    death: status === 'dead' ? death : undefined,
  })
}

export async function deleteEncounter(id: number) {
  await db.journal.where({ encounterId: id }).delete()
  await db.encounters.delete(id)
}

/** Dupes Clause: an already-caught Pokémon (alive or dead) from the same evolution family. */
export function findDupe(encounters: Encounter[], speciesId: number, excludeId?: number): Encounter | undefined {
  const chain = getSpecies(speciesId)?.chain
  return encounters.find(
    (e) => e.id !== excludeId && e.status !== 'missed' && e.speciesId && getSpecies(e.speciesId)?.chain === chain,
  )
}

/** Highest dex number catchable in the run's game (ROM hacks / custom games allow everything). */
export function runMaxDex(run: Run): number {
  const game = getGame(run.gameId)
  if (run.customGame || !game || game.hack) return GEN_MAX_DEX[9]
  return GEN_MAX_DEX[game.gen]
}
