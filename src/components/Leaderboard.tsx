import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { GameName } from '../games/catalog'
import { formatTime } from '../utils/formatTime'
import './Leaderboard.css'

type Entry = { submissionId: string; playerName: string; value: number }
type Result = { value: number; submissionId: string }

export default function Leaderboard({ game, mode, label, metric = 'time', result }: {
  game: GameName; mode: string; label: string; metric?: 'time' | 'score' | 'guesses' | 'moves'; result?: Result
}) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [name, setName] = useState(() => {
    try { return localStorage.getItem('fieldnotes-player-name') ?? '' } catch { return '' }
  })
  const [sending, setSending] = useState(false)
  const [submitted, setSubmitted] = useState('')
  const pending = useRef(false)
  const apiOrigin = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/+$/, '')
  const endpoint = `${apiOrigin}/api/leaderboards/${game}/${encodeURIComponent(mode)}`
  const displayValue = (value: number) => metric === 'time' ? formatTime(value)
    : `${value.toLocaleString()} ${metric === 'score' ? 'pts' : value === 1 ? metric === 'guesses' ? 'guess' : 'move' : metric}`
  const titleId = `leaderboard-${game}`

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      setLoading(true)
      setError('')
      try {
        const response = await fetch(endpoint, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) })
        if (!response.ok) throw new Error()
        const data: Entry[] = await response.json()
        if (!controller.signal.aborted) setEntries(data)
      } catch {
        if (!controller.signal.aborted) setError('Leaderboard unavailable. Try again shortly.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [endpoint, refresh])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!result || pending.current || submitted === result.submissionId) return
    pending.current = true
    setSending(true)
    setError('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...result, playerName: name.trim() }),
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) throw new Error()
      setSubmitted(result.submissionId)
      try { localStorage.setItem('fieldnotes-player-name', name.trim()) } catch { /* Optional preference. */ }
      setRefresh(value => value + 1)
    } catch {
      setError('Your result could not be submitted. Please try again.')
    } finally {
      pending.current = false
      setSending(false)
    }
  }

  return (
    <section className="leaderboard" aria-labelledby={titleId}>
      <span className="aside-kicker">THE TOP TEN</span>
      <h3 id={titleId}>Leaderboard</h3>
      <p>{label} · {metric === 'score' ? 'Highest scores' : metric === 'time' ? 'Fastest clears' : `Fewest ${metric}`}</p>
      {result && (submitted === result.submissionId
        ? <p role="status">Result submitted! The top ten results appear below.</p>
        : <form onSubmit={event => void submit(event)}>
            <label htmlFor="leaderboard-name">Post your result: {displayValue(result.value)}</label>
            <input id="leaderboard-name" value={name} onChange={event => setName(event.target.value)}
              required maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9 _\-]{0,19}"
              title="1–20 characters: letters, numbers, spaces, underscores or hyphens. Start with a letter or number."
              placeholder="Your nickname" autoComplete="nickname" disabled={sending} />
            <button disabled={sending} type="submit">{sending ? 'Submitting…' : 'Submit result'}</button>
          </form>)}
      {error && <p role="alert">{error}</p>}
      <button className="leaderboard-refresh" onClick={() => setRefresh(value => value + 1)} disabled={loading}>Refresh rankings</button>
      <div aria-live="polite" aria-busy={loading}>
        {loading ? <p>Loading rankings…</p> : !error && entries.length === 0 ? <p>No clears yet. Set the first time!</p> : !error && (
          <ol>{entries.map(entry => <li key={entry.submissionId}>
            <span>{entry.playerName}</span><strong>{displayValue(entry.value)}</strong>
          </li>)}</ol>
        )}
      </div>
      <small>Public nicknames · Community submitted results · Practice tools allowed</small>
    </section>
  )
}
