import { useMemo, useState } from 'react'
import { DEFAULT_CHALLENGES } from '../data/challenges'
import { CATEGORIES, type Category, type Challenge } from '../types'

interface Props {
  custom: Challenge[]
  onAdd: (text: string, category: Category) => void
  onUpdate: (id: string, text: string) => void
  onDelete: (id: string) => void
}

export function ChallengeManager({ custom, onAdd, onUpdate, onDelete }: Props) {
  const [text, setText] = useState('')
  const [category, setCategory] = useState<Category>('Explore')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')

  const trimmed = text.trim()
  const duplicate = [...DEFAULT_CHALLENGES, ...custom].some(
    (c) => c.text.toLowerCase() === trimmed.toLowerCase(),
  )

  const builtIn = useMemo(() => {
    const q = query.trim().toLowerCase()
    return DEFAULT_CHALLENGES.filter((c) => !q || c.text.toLowerCase().includes(q))
  }, [query])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!trimmed || duplicate) return
    onAdd(trimmed, category)
    setText('')
  }

  function saveEdit(id: string) {
    const t = draft.trim()
    if (t) onUpdate(id, t)
    setEditing(null)
  }

  return (
    <section className="manager" aria-labelledby="mine-title">
      <h2 id="mine-title">Your challenges</h2>
      <p className="hint">
        Add anything you can finish in game without wishes or spending. They're saved in this browser.
      </p>
      <form className="add-form" onSubmit={submit}>
        <label className="sr" htmlFor="new-text">Challenge</label>
        <input
          id="new-text"
          value={text}
          maxLength={80}
          placeholder="e.g. Glide off the top of Liyue Harbor"
          onChange={(e) => setText(e.target.value)}
        />
        <label className="sr" htmlFor="new-cat">Category</label>
        <select id="new-cat" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <button type="submit" className="primary" disabled={!trimmed || duplicate}>
          Add
        </button>
      </form>
      {duplicate && trimmed && <p className="warn">That challenge is already in the list.</p>}

      {custom.length === 0 ? (
        <p className="empty">No challenges of your own yet. Add one above and it can show up on your next card.</p>
      ) : (
        <ul className="mine">
          {custom.map((c) => (
            <li key={c.id}>
              <span className={`dot cat-${c.category.toLowerCase()}`} aria-hidden />
              {editing === c.id ? (
                <input
                  autoFocus
                  aria-label="Edit challenge"
                  value={draft}
                  maxLength={80}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveEdit(c.id)
                    if (e.key === 'Escape') setEditing(null)
                  }}
                  onBlur={() => saveEdit(c.id)}
                />
              ) : (
                <span className="mine-text">{c.text}</span>
              )}
              <button
                className="ghost"
                onClick={() => {
                  setEditing(c.id)
                  setDraft(c.text)
                }}
              >
                Edit
              </button>
              <button className="ghost danger" onClick={() => onDelete(c.id)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}

      <details className="builtin">
        <summary>Built-in challenges ({DEFAULT_CHALLENGES.length})</summary>
        <input
          type="search"
          aria-label="Search built-in challenges"
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {CATEGORIES.map((cat) => {
          const items = builtIn.filter((c) => c.category === cat)
          if (!items.length) return null
          return (
            <div key={cat}>
              <h3>
                <span className={`dot cat-${cat.toLowerCase()}`} aria-hidden /> {cat}
              </h3>
              <ul>
                {items.map((c) => (
                  <li key={c.id}>{c.text}</li>
                ))}
              </ul>
            </div>
          )
        })}
        {builtIn.length === 0 && <p className="empty">Nothing matches that search.</p>}
      </details>
    </section>
  )
}
