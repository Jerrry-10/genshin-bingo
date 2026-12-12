// Lockout rules for live games. Each player only ever writes their own state, so there is no
// shared "who owns this square" record to fight over. Instead every device works out the owner
// of each square the same way from everyone's claims: the earliest claim time wins, and equal
// times go to the lower player id. Two players who tap a square at nearly the same moment may
// both see it as theirs for a split second; once both updates arrive, every device agrees.
import { completedLines } from './card'
import type { WinMode } from '../types'

export interface Claimant {
  id: string
  marked: boolean[]
  /** When each square was claimed. Missing (older clients) counts as claimed last. */
  markedAt?: (number | null)[]
}

export interface LockoutResult {
  /** The id of the side (player or team) that owns each square, or null. The free space has no owner. */
  owners: (string | null)[]
  /** Each player's squares after lockout: the ones they own, plus the free space. */
  marks: Record<string, boolean[]>
  /** When each player met the win condition, or null if they haven't. */
  wonAt: Record<string, number | null>
}

const LATE = Number.MAX_SAFE_INTEGER

const claimTime = (p: Claimant, i: number) => {
  const t = p.markedAt?.[i]
  return typeof t === 'number' ? t : LATE
}

export function resolveLockout(size: number, free: boolean[], players: Claimant[], win: WinMode = 'line'): LockoutResult {
  const owners = free.map((isFree, i) => {
    if (isFree) return null
    let best: Claimant | null = null
    for (const p of players) {
      if (!p.marked[i]) continue
      if (!best || claimTime(p, i) < claimTime(best, i) || (claimTime(p, i) === claimTime(best, i) && p.id < best.id)) best = p
    }
    return best?.id ?? null
  })

  const marks: Record<string, boolean[]> = {}
  for (const p of players) marks[p.id] = free.map((isFree, i) => isFree || owners[i] === p.id)

  const wonAt: Record<string, number | null> = {}
  const timeOf = (p: Claimant, i: number) => (free[i] ? 0 : claimTime(p, i))

  if (win === 'line') {
    // A line counts from the moment its last square was claimed; a player's bingo is their earliest line.
    for (const p of players) {
      const times = completedLines(size, marks[p.id]).map((line) => Math.max(...line.map((i) => timeOf(p, i))))
      wonAt[p.id] = times.length ? Math.min(...times) : null
    }
    return { owners, marks, wonAt }
  }

  // "Most squares": nobody can fill the whole card under lockout, so the player with the most
  // squares wins. It's decided as soon as nobody else could catch up, even by claiming every
  // square still open. If the card fills up with a tie, whoever reached that count first wins.
  for (const p of players) wonAt[p.id] = null
  const open = owners.filter((o, i) => o === null && !free[i]).length
  const counts = players.map((p) => ({ p, n: owners.filter((o) => o === p.id).length }))
  if (!counts.length) return { owners, marks, wonAt }
  const lastClaim = (p: Claimant) => Math.max(0, ...owners.map((o, i) => (o === p.id ? claimTime(p, i) : 0)))
  const ranked = [...counts].sort((a, b) => b.n - a.n || lastClaim(a.p) - lastClaim(b.p) || a.p.id.localeCompare(b.p.id))
  const [lead, next] = ranked
  if (lead.n === 0) return { owners, marks, wonAt }
  const runnerUp = next?.n ?? 0
  if (lead.n > runnerUp + open || (open === 0 && lead.n >= runnerUp)) wonAt[lead.p.id] = lastClaim(lead.p)
  return { owners, marks, wonAt }
}
