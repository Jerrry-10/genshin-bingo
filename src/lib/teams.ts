// Teams for live games. Players on the same team play as one side: their marks join into one
// team board, which counts together for bingo, full card and lockout. A player without a team is
// a side of their own, which keeps games without teams working exactly as before.
import { completedLines } from './card'
import type { WinMode } from '../types'

export const TEAM_COUNT = 4
export const teamName = (team: number) => `Team ${team}`

/** Player colours to pick from. White text stays readable on each. */
export const PLAYER_COLORS = ['#3a7bd5', '#e0603a', '#2e9e6a', '#9b59d0', '#d6457f', '#1b8fa3', '#b07d0c', '#5c6b80']

export const validColor = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)
export const validTeam = (t: unknown): t is number => typeof t === 'number' && Number.isInteger(t) && t >= 1 && t <= TEAM_COUNT

/** The side a player plays for: their team, or just themselves. */
export const sideOf = (p: { id: string; team?: number | null }) => (p.team ? `team:${p.team}` : `p:${p.id}`)

export interface Member {
  id: string
  marked: boolean[]
  markedAt?: (number | null)[]
  firstBingoAt: number | null
}

const LATE = Number.MAX_SAFE_INTEGER
export const markTime = (p: Member, i: number) => {
  const t = p.markedAt?.[i]
  return typeof t === 'number' ? t : LATE
}

/** One side's board: every square any member finished, and when it was first finished. */
export interface Side {
  id: string
  members: Member[]
  marked: boolean[]
  markedAt: (number | null)[]
}

export function joinSide(id: string, members: Member[], free: boolean[]): Side {
  const marked = free.map((isFree, i) => isFree || members.some((m) => m.marked[i]))
  const markedAt = free.map((isFree, i) => {
    if (isFree) return null
    const times = members.filter((m) => m.marked[i]).map((m) => markTime(m, i))
    if (!times.length) return null
    const t = Math.min(...times)
    return t === LATE ? null : t
  })
  return { id, members, marked, markedAt }
}

/** The member who finished a square first, if any member did. */
export function firstMarker<T extends Member>(members: T[], i: number): T | null {
  let best: T | null = null
  for (const m of members) {
    if (m.marked[i] && (!best || markTime(m, i) < markTime(best, i) || (markTime(m, i) === markTime(best, i) && m.id < best.id))) best = m
  }
  return best
}

/**
 * When a side met the win condition without lockout, or null. A side of one keeps the time its
 * player saved, as before teams. A team's time is worked out from when each square was finished.
 */
export function sideWonAt(size: number, side: Side, free: boolean[], win: WinMode): number | null {
  if (side.members.length === 1) return side.members[0].firstBingoAt
  const at = (i: number) => (free[i] ? 0 : (side.markedAt[i] ?? LATE))
  if (win === 'blackout') return side.marked.every(Boolean) ? Math.max(...side.marked.map((_, i) => at(i))) : null
  const times = completedLines(size, side.marked).map((line) => Math.max(...line.map(at)))
  return times.length ? Math.min(...times) : null
}
