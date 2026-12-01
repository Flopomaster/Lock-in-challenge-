import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import HallOfFameCeremony from '../components/HallOfFameCeremony'
import { hasPostgame } from '../db/repository'
import type { HallOfFameEntry } from '../db/types'
import { isDefeated } from '../lib/bosses'
import { completePostgame, induct, startPostgame } from '../lib/hallOfFame'
import { useRun } from '../lib/runContext'
import { useSettings, useT } from '../lib/settings'

/**
 * The main win: freezes the team into the Hall of Fame and plays the ceremony, then asks whether to play on
 * into the post-game. With ?postgame: the post-game is done — its ribbon goes on the same plaque.
 */
export default function Induct() {
  const t = useT()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const postgame = params.has('postgame')
  const { playerName } = useSettings()
  const { run, encounters, data } = useRun()
  const [entry, setEntry] = useState<HallOfFameEntry>()
  const started = useRef(false)
  // Asked once, right after the main win, when the game has something after the league.
  const [offerPostgame] = useState(() => !postgame && run.status === 'active' && hasPostgame(data))

  useEffect(() => {
    if (started.current) return
    started.current = true
    if (postgame) {
      void completePostgame(run, encounters).then((e) => (e ? setEntry(e) : navigate('/run', { replace: true })))
      return
    }
    const gyms = data?.bosses.filter((b) => b.type === 'gym-leader') ?? []
    const badges = gyms.length ? gyms.filter((g) => isDefeated(run, g)).length : run.badges
    void induct(run, encounters, playerName, badges).then(setEntry)
  }, [run, encounters, data, playerName, postgame, navigate])

  if (!entry) return null
  const toHof = () => navigate('/hall-of-fame', { replace: true })
  return (
    <HallOfFameCeremony
      entry={entry}
      postgame={postgame}
      onClose={toHof}
      actions={
        offerPostgame ? (
          <>
            <button
              type="button"
              onClick={async () => {
                await startPostgame(run)
                navigate('/run', { replace: true })
              }}
              className="rounded-xl bg-[#ffcb05] px-8 py-3 font-bold text-[#2a2108] shadow-[0_0_24px_rgba(255,203,5,0.5)]"
            >
              ⭐ {t('pgContinue')}
            </button>
            <button type="button" onClick={toHof} className="rounded-xl border border-white/30 px-8 py-2.5 font-semibold text-white/85">
              {t('pgFinishHere')}
            </button>
          </>
        ) : undefined
      }
    />
  )
}
