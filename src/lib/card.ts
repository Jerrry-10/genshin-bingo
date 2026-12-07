import { FREE_SPACE } from '../data/challenges'
import type { Card, Challenge, WinMode } from '../types'
import { seeded, shuffle } from './rng'

export const hasCenter = (size: number) => size % 2 === 1

export function dealCard(
  code: string,
  size: Card['size'],
  freeCenter: boolean,
  includeCustom: boolean,
  pool: Challenge[],
): Card | { error: string } {
  const useFree = freeCenter && hasCenter(size)
  const need = size * size - (useFree ? 1 : 0)
  // Sort by id first so a code deals the same card on any device with the same list.
  const sorted = [...pool].sort((a, b) => a.id.localeCompare(b.id))
  if (sorted.length < need) {
    return { error: `This card needs ${need} challenges but only ${sorted.length} are in the pool.` }
  }
  const picks = shuffle(sorted, seeded(`${code}|${size}|${useFree}`)).slice(0, need)
  const cells = [...picks]
  const mid = Math.floor((size * size) / 2)
  if (useFree) cells.splice(mid, 0, FREE_SPACE)
  const marked = cells.map((c) => c.id === FREE_SPACE.id)
  return { code, size, freeCenter: useFree, includeCustom, cells, marked }
}

/** Every completed row, column and diagonal, as lists of cell indexes. */
export function completedLines(size: number, marked: boolean[]): number[][] {
  const lines: number[][] = []
  for (let r = 0; r < size; r++) lines.push([...Array(size)].map((_, c) => r * size + c))
  for (let c = 0; c < size; c++) lines.push([...Array(size)].map((_, r) => r * size + c))
  lines.push([...Array(size)].map((_, i) => i * size + i))
  lines.push([...Array(size)].map((_, i) => i * size + (size - 1 - i)))
  return lines.filter((line) => line.every((i) => marked[i]))
}

/** True once the marks meet the win condition: any full line, or every square for blackout. */
export function hasWon(size: number, marked: boolean[], win: WinMode = 'line'): boolean {
  if (win === 'blackout') return marked.length === size * size && marked.every(Boolean)
  return completedLines(size, marked).length > 0
}

/** How many wins the marks hold: completed lines, or 1 for a full card in blackout. Confetti plays whenever this goes up. */
export function winCount(size: number, marked: boolean[], win: WinMode = 'line'): number {
  if (win === 'blackout') return hasWon(size, marked, win) ? 1 : 0
  return completedLines(size, marked).length
}
