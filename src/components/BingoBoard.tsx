import { completedLines } from '../lib/card'
import type { Card } from '../types'

interface Props {
  card: Card
  onToggle: (index: number) => void
}

export function BingoBoard({ card, onToggle }: Props) {
  const lines = completedLines(card.size, card.marked)
  const inLine = new Set(lines.flat())
  const done = card.marked.filter(Boolean).length

  return (
    <section className="board-wrap" aria-label="Bingo card">
      <div className="board-meta">
        <span>
          Card <strong className="code">{card.code}</strong>
        </span>
        <span>
          {done} of {card.cells.length} done
        </span>
        <span className={lines.length ? 'bingo-count on' : 'bingo-count'} aria-live="polite">
          {lines.length === 0 ? 'No bingo yet' : lines.length === 1 ? 'Bingo!' : `${lines.length} bingos!`}
        </span>
      </div>
      <div className="board" style={{ ['--n' as string]: card.size }}>
        {card.cells.map((cell, i) => (
          <button
            key={`${cell.id}-${i}`}
            className={[
              'cell',
              `cat-${cell.category.toLowerCase()}`,
              card.marked[i] && 'marked',
              inLine.has(i) && 'in-line',
              cell.id === 'free' && 'free',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-pressed={card.marked[i]}
            onClick={() => onToggle(i)}
          >
            <span className="cell-cat">{cell.custom ? 'Yours' : cell.category}</span>
            <span className="cell-text">{cell.text}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
