import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import HallOfFameCeremony from '../components/HallOfFameCeremony'
import HofTeamEditor from '../components/HofTeamEditor'
import PageShell from '../components/PageShell'
import Sprite from '../components/Sprite'
import { IconTrophy } from '../components/icons'
import { getSpecies } from '../data/pokedex'
import { db } from '../db/db'
import { backfillHallOfFameAces } from '../db/repository'
import type { HallOfFameEntry } from '../db/types'
import { VARIANT_LABELS } from '../lib/rules'
import { daysLabel, useSettings, useT } from '../lib/settings'
import { spriteStyleForGameId } from '../lib/sprites'

export default function HallOfFame() {
  const t = useT()
  const { lang } = useSettings()
  const entries = useLiveQuery(() => db.hallOfFame.orderBy('enteredAt').reverse().toArray())
  const [replay, setReplay] = useState<{ entry: HallOfFameEntry; postgame?: boolean }>()
  useEffect(() => {
    if (entries) void backfillHallOfFameAces(entries)
  }, [entries])
  if (!entries) return null

  return (
    <PageShell title={`🏆 ${t('hallOfFame')}`}>
      {!entries.length ? (
        <div className="animate-rise-in flex flex-col items-center px-6 pt-16 text-center">
          <IconTrophy size={72} className="text-[#d4a106]" />
          <p className="mt-4 text-lg font-semibold">{t('hofEmpty')}</p>
          <p className="mt-1 text-sm text-text-dim">{t('hofEmptyHint')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {entries.map((entry, i) => (
            <Plaque key={entry.id} entry={entry} number={entries.length - i} lang={lang} onReplay={(postgame) => setReplay({ entry, postgame })} />
          ))}
        </div>
      )}
      {replay && <HallOfFameCeremony entry={replay.entry} postgame={replay.postgame} onClose={() => setReplay(undefined)} />}
    </PageShell>
  )
}

function Plaque({ entry, number, lang, onReplay }: { entry: HallOfFameEntry; number: number; lang: string; onReplay: (postgame?: boolean) => void }) {
  const t = useT()
  const style = spriteStyleForGameId(entry.gameId)
  const days = Math.max(1, Math.round((entry.enteredAt - entry.startedAt) / 86_400_000))
  const [editing, setEditing] = useState(false)
  return (
    <article className="hof-plaque animate-rise-in overflow-hidden rounded-2xl shadow-[0_6px_24px_rgba(184,134,11,0.18)]">
      <div className="bg-[linear-gradient(135deg,#2a2108,#120d02)] px-4 py-3 text-white">
        <div className="hof-gold text-xs font-black">{t('hofEntryNumber', { n: number })}</div>
        <div className="mt-0.5 text-lg font-bold">
          <bdi>{entry.runName}</bdi>
        </div>
        <div className="text-xs text-white/60">
          {entry.gameName} · {t(VARIANT_LABELS[entry.variant])}
          {entry.trainer && (
            <>
              {' '}
              · <bdi>{entry.trainer}</bdi>
            </>
          )}
          {entry.partnerName && <> · 🔗 <bdi>{entry.partnerName}</bdi></>}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1 p-3">
        {entry.team.map((m, i) => (
          <div key={i} className={`relative flex flex-col items-center rounded-xl text-center ${m.ace ? 'ace-card border border-transparent' : ''}`}>
            <Sprite id={m.speciesId} style={style} size={64} shiny={m.shiny} />
            <div className="w-full truncate text-sm font-bold">
              <bdi>{m.nickname || getSpecies(m.speciesId)?.name}</bdi>
            </div>
            <div className="text-[11px] text-text-dim">
              {getSpecies(m.speciesId)?.name}
              {m.level ? ` · ${t('lv')} ${m.level}` : ''}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-4 py-2.5 text-xs text-text-dim">
        <span>{t('hofInducted', { date: new Date(entry.enteredAt).toLocaleDateString(lang) })}</span>
        <span>{daysLabel(t, days)}</span>
        <span>🏅 {entry.stats.badges}</span>
        <span>🪦 {entry.stats.deaths}</span>
      </div>
      {entry.fallen.length > 0 && (
        <div className="flex items-center gap-2 border-t border-border px-4 py-2">
          <span className="text-xs text-text-dim">🕯️ {t('hofFallen')}</span>
          <div className="flex flex-wrap">
            {entry.fallen.map((f, i) => (
              <Sprite key={i} id={f.speciesId} style={style} size={28} dead />
            ))}
          </div>
        </div>
      )}
      {entry.postgame && (
        <button
          type="button"
          onClick={() => onReplay(true)}
          className="flex w-full items-center gap-2 border-t border-[#d4a106]/40 bg-[linear-gradient(90deg,rgba(255,203,5,0.16),rgba(255,203,5,0.04))] px-4 py-2 text-start"
        >
          <span className="text-lg">⭐</span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-[#b8860b]">{t('pgCleared')}</div>
            <div className="text-[11px] text-text-dim">
              {new Date(entry.postgame.at).toLocaleDateString(lang)}
              {entry.postgame.deaths > 0 && ` · 🪦 ${entry.postgame.deaths}`}
            </div>
          </div>
          <div className="flex">
            {entry.postgame.team.map((m, i) => (
              <Sprite key={i} id={m.speciesId} style={style} size={30} shiny={m.shiny} />
            ))}
          </div>
        </button>
      )}
      <div className="flex border-t border-border text-sm">
        <button type="button" onClick={() => onReplay()} className="flex-1 py-2.5 font-semibold text-[#b8860b]">
          ✨ {t('hofReplay')}
        </button>
        {entry.runId && (
          <button type="button" onClick={() => setEditing(true)} className="border-s border-border px-4 py-2.5 text-text-dim">
            ✏️ {t('hofEditTeam')}
          </button>
        )}
        <button
          type="button"
          onClick={() => confirm(t('hofDeleteConfirm')) && db.hallOfFame.delete(entry.id!)}
          className="border-s border-border px-4 py-2.5 text-text-dim"
        >
          {t('delete')}
        </button>
      </div>
      {editing && <HofTeamEditor entry={entry} onClose={() => setEditing(false)} />}
    </article>
  )
}
