import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useGameData } from '../data/gameData'
import { getSpecies } from '../data/pokedex'
import { db } from '../db/db'
import { displayName } from '../db/repository'
import type { Encounter, HallOfFameEntry } from '../db/types'
import { useSettings, useT } from '../lib/settings'
import { spriteStyleForGameId } from '../lib/sprites'
import Sheet from './Sheet'
import Sprite from './Sprite'
import { Button, Toggle } from './ui'

/**
 * Fixes a plaque's team: pick the Pokémon (and levels) that beat the Champion. When the run's journal knows
 * when the Champion fell, the plaque's date, fallen and stats can be set back to that moment (for a win
 * marked late, after playing on into the post-game).
 */
export default function HofTeamEditor({ entry, onClose }: { entry: HallOfFameEntry; onClose: () => void }) {
  const t = useT()
  const { lang } = useSettings()
  const style = spriteStyleForGameId(entry.gameId)
  const data = useGameData(entry.gameId)
  const loaded = useLiveQuery(async () => ({
    run: await db.runs.get(entry.runId ?? -1),
    encounters: await db.encounters.where({ runId: entry.runId ?? -1 }).toArray(),
    bossEvents: await db.journal.where({ runId: entry.runId ?? -1 }).filter((j) => j.kind === 'boss').toArray(),
  }))
  const [picked, setPicked] = useState<Map<number, string>>()
  const [backdate, setBackdate] = useState(true)

  if (!loaded || data === undefined) return null
  const { run, encounters, bossEvents } = loaded
  const champion = data?.bosses.filter((b) => b.type === 'elite-four').at(-1)
  const championAt = champion ? bossEvents.find((j) => j.bossId === champion.id)?.at : undefined
  const cutoff = backdate ? championAt : undefined

  const candidates = encounters
    .filter((e) => e.status !== 'missed' && e.speciesId && (!cutoff || e.createdAt <= cutoff))
    .sort((a, b) => Number(b.status === 'party') - Number(a.status === 'party') || a.order - b.order)
  // Start from the plaque's current team, matched back to the run's Pokémon (only ones there at the time).
  const allowed = new Set(candidates.map((e) => e.id!))
  const chosen =
    picked ??
    new Map(
      entry.team
        .map((m) => {
          const e = encounters.find((x) => x.speciesId === m.speciesId && (x.nickname ?? '') === (m.nickname ?? '') && x.location === m.location)
          return e ? ([e.id!, String(m.level ?? e.level ?? '')] as const) : undefined
        })
        .filter((x): x is readonly [number, string] => !!x),
    )
  const selected = new Map([...chosen].filter(([id]) => allowed.has(id)))

  const toggle = (e: Encounter) => {
    const next = new Map(selected)
    if (next.has(e.id!)) next.delete(e.id!)
    else if (next.size < 6) next.set(e.id!, String(e.level ?? ''))
    setPicked(next)
  }

  async function save() {
    const team = [...selected].map(([id, level]) => {
      const e = encounters.find((x) => x.id === id)!
      return { speciesId: e.speciesId, nickname: e.nickname, level: Number(level) || undefined, shiny: e.shiny, location: e.location, ace: e.id === run?.aceId || undefined }
    })
    const patch: Partial<HallOfFameEntry> = { team }
    if (cutoff) {
      const fallen = encounters.filter((e) => e.status === 'dead' && (e.death?.at ?? 0) <= cutoff)
      patch.enteredAt = cutoff
      patch.fallen = fallen.map((e) => ({ speciesId: e.speciesId, nickname: e.nickname }))
      patch.stats = { ...entry.stats, deaths: fallen.length, caught: encounters.filter((e) => e.status !== 'missed' && e.createdAt <= cutoff).length }
      if (run) await db.runs.update(run.id!, { endedAt: cutoff })
    }
    await db.hallOfFame.update(entry.id!, patch)
    onClose()
  }

  return (
    <Sheet
      title={`✏️ ${t('hofEditTeam')}`}
      onClose={onClose}
      footer={
        <Button className="flex-1" onClick={save} disabled={!selected.size}>
          {t('save')} ({selected.size}/6)
        </Button>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-text-dim">{t('hofEditHint')}</p>
        {championAt && (
          <Toggle
            checked={backdate}
            onChange={setBackdate}
            label={t('hofBackdate', { date: new Date(championAt).toLocaleDateString(lang) })}
          />
        )}
        {!run && <p className="text-sm text-warn">{t('hofRunGone')}</p>}
        <div className="space-y-1.5">
          {candidates.map((e) => {
            const on = selected.has(e.id!)
            return (
              <div key={e.id} className={`flex items-center gap-2 rounded-xl border p-1.5 ${on ? 'border-[#d4a106] bg-[#ffcb05]/10' : 'border-border'}`}>
                <button type="button" onClick={() => toggle(e)} className="flex min-w-0 flex-1 items-center gap-2 text-start">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${on ? 'border-[#d4a106] bg-[#d4a106] text-white' : 'border-border text-transparent'}`}>
                    ✓
                  </span>
                  <Sprite id={e.speciesId} style={style} size={40} shiny={e.shiny} dead={e.status === 'dead'} />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">
                      {e.id === run?.aceId && '👑 '}
                      <bdi>{displayName(e)}</bdi>
                    </div>
                    <div className="truncate text-xs text-text-dim">
                      {getSpecies(e.speciesId)?.name} · <bdi>{e.location}</bdi>
                    </div>
                  </div>
                </button>
                {on && (
                  <label className="flex shrink-0 items-center gap-1 text-xs text-text-dim">
                    {t('lv')}
                    <input
                      className="field !w-14 !px-2 !py-1 text-center"
                      inputMode="numeric"
                      value={selected.get(e.id!)}
                      onChange={(ev) => setPicked(new Map(selected).set(e.id!, ev.target.value.replace(/\D/g, '').slice(0, 3)))}
                    />
                  </label>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </Sheet>
  )
}
