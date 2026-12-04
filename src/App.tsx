import { useEffect, useState } from 'react'
import { BingoBoard } from './components/BingoBoard'
import { ChallengeManager } from './components/ChallengeManager'
import { HeaderArt } from './components/HeaderArt'
import { DEFAULT_CHALLENGES } from './data/challenges'
import { dealCard, hasCenter } from './lib/card'
import { newCode } from './lib/rng'
import { load, save } from './lib/storage'
import type { Card, Category, Challenge } from './types'

interface Settings {
  size: Card['size']
  freeCenter: boolean
  includeCustom: boolean
}

interface Toast {
  text: string
  undo: () => void
}

const SIZES: Card['size'][] = [3, 4, 5]

function poolFor(includeCustom: boolean, custom: Challenge[]) {
  return includeCustom ? [...DEFAULT_CHALLENGES, ...custom] : DEFAULT_CHALLENGES
}

export default function App() {
  const [custom, setCustom] = useState<Challenge[]>(() => load('gb.custom', []))
  const [settings, setSettings] = useState<Settings>(() =>
    load('gb.settings', { size: 5, freeCenter: true, includeCustom: true }),
  )
  const [card, setCard] = useState<Card>(() => {
    const saved = load<Card | null>('gb.card', null)
    if (saved) return saved
    const s = load('gb.settings', { size: 5 as Card['size'], freeCenter: true, includeCustom: true })
    return dealCard(newCode(), s.size, s.freeCenter, s.includeCustom, poolFor(s.includeCustom, load('gb.custom', []))) as Card
  })
  const [codeInput, setCodeInput] = useState('')
  const [error, setError] = useState('')
  const [toast, setToast] = useState<Toast | null>(null)

  useEffect(() => save('gb.custom', custom), [custom])
  useEffect(() => save('gb.settings', settings), [settings])
  useEffect(() => save('gb.card', card), [card])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(t)
  }, [toast])

  function deal(code: string) {
    const result = dealCard(code, settings.size, settings.freeCenter, settings.includeCustom, poolFor(settings.includeCustom, custom))
    if ('error' in result) {
      setError(result.error)
      return
    }
    const previous = card
    setError('')
    setCard(result)
    if (previous.marked.some((m, i) => m && previous.cells[i].id !== 'free')) {
      setToast({ text: `New card ${code}. Your old card's progress was cleared.`, undo: () => setCard(previous) })
    }
  }

  function loadCode(e: React.FormEvent) {
    e.preventDefault()
    const code = codeInput.trim().toUpperCase()
    if (!/^[A-Z0-9]{1,12}$/.test(code)) {
      setError('Card codes are letters and numbers, up to 12 characters.')
      return
    }
    deal(code)
    setCodeInput('')
  }

  function toggle(i: number) {
    setCard((c) => ({ ...c, marked: c.marked.map((m, j) => (j === i ? !m : m)) }))
  }

  function clearMarks() {
    const previous = card
    setCard((c) => ({ ...c, marked: c.cells.map((cell) => cell.id === 'free') }))
    setToast({ text: 'Marks cleared.', undo: () => setCard(previous) })
  }

  function addChallenge(text: string, category: Category) {
    setCustom((list) => [...list, { id: `custom-${Date.now().toString(36)}`, text, category, custom: true }])
  }

  function updateChallenge(id: string, text: string) {
    setCustom((list) => list.map((c) => (c.id === id ? { ...c, text } : c)))
  }

  function deleteChallenge(id: string) {
    const previous = custom
    const removed = custom.find((c) => c.id === id)
    setCustom((list) => list.filter((c) => c.id !== id))
    setToast({ text: `Deleted “${removed?.text ?? ''}”.`, undo: () => setCustom(previous) })
  }

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }))

  return (
    <div className="app">
      <header className="top">
        <div className="top-text">
          <p className="kicker">Wangsheng Funeral Parlor edition</p>
          <h1>Teyvat Bingo</h1>
          <p>Free-to-play challenges for your next session. Tap a square when you finish it.</p>
        </div>
        <HeaderArt />
      </header>

      <main className="layout">
        <BingoBoard card={card} onToggle={toggle} />

        <aside className="controls" aria-label="Card options">
          <button className="primary big" onClick={() => deal(newCode())}>
            Deal a new card
          </button>

          <fieldset className="sizes">
            <legend>Card size</legend>
            {SIZES.map((n) => (
              <label key={n} className={settings.size === n ? 'seg on' : 'seg'}>
                <input type="radio" name="size" checked={settings.size === n} onChange={() => update({ size: n })} />
                {n}×{n}
              </label>
            ))}
          </fieldset>

          <label className="check">
            <input
              type="checkbox"
              checked={settings.freeCenter}
              disabled={!hasCenter(settings.size)}
              onChange={(e) => update({ freeCenter: e.target.checked })}
            />
            Free center square{!hasCenter(settings.size) && ' (odd sizes only)'}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.includeCustom}
              onChange={(e) => update({ includeCustom: e.target.checked })}
            />
            Mix in my challenges ({custom.length})
          </label>
          <p className="hint">Options apply to the next card you deal.</p>

          <form className="code-form" onSubmit={loadCode}>
            <label htmlFor="code">Play a friend's card</label>
            <div className="row">
              <input
                id="code"
                value={codeInput}
                placeholder="Card code"
                autoCapitalize="characters"
                onChange={(e) => setCodeInput(e.target.value)}
              />
              <button type="submit">Load</button>
            </div>
            <p className="hint">Same code, size and options give the same card. Their own challenges only match if you have them too.</p>
          </form>
          {error && <p className="warn" role="alert">{error}</p>}

          <button className="ghost" onClick={clearMarks}>
            Clear my marks
          </button>
        </aside>
      </main>

      <ChallengeManager custom={custom} onAdd={addChallenge} onUpdate={updateChallenge} onDelete={deleteChallenge} />

      <footer className="foot">Fan-made and unofficial. Not affiliated with HoYoverse.</footer>

      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          <button
            onClick={() => {
              toast.undo()
              setToast(null)
            }}
          >
            Undo
          </button>
        </div>
      )}
    </div>
  )
}
