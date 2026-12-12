import { useEffect, useRef, useState } from 'react'
import { hasWon } from './card'
import { resolveLockout } from './lockout'
import { MAX_PLAYERS, openRoom, type GameCard, type LinkStatus, type PlayerState, type RemotePlayer, type RoomSession } from './live'
import { load, save } from './storage'
import { PLAYER_COLORS, firstMarker, joinSide, sideOf, sideWonAt, type Side } from './teams'

export type { GameCard } from './live'

export interface Player extends RemotePlayer {
  color: string
  team: number | null
  /** The side this player plays for: their team, or themselves. Marks and wins are shared per side. */
  side: string
  /** The squares this player finished themselves. `marked` is their whole side's board. */
  ownMarked: boolean[]
  isMe: boolean
}

/** How a player looks in the game: their username, colour and team. */
export interface Profile {
  name: string
  color: string
  team: number | null
}

/** Who finished a square on my board, or who claimed it under lockout. */
export interface SquareClaim {
  player: Player
  /** On my side (me or a teammate). */
  mine: boolean
}

/** The first colour nobody else is using, starting from the one the player asked for. */
export function freeColor(wanted: string, taken: string[]): string {
  if (!taken.includes(wanted)) return wanted
  return PLAYER_COLORS.find((c) => !taken.includes(c)) ?? wanted
}

export type GameStatus = 'idle' | LinkStatus | 'missing'

const freeMarks = (c: GameCard) => c.cells.map((cell) => cell.id === 'free')
const noTimes = (c: GameCard) => c.cells.map(() => null)
const byJoin = (a: RemotePlayer, b: RemotePlayer) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

class GameError extends Error {}

/** Live view of one game room: the shared card plus every player's marks for the current round. */
export function useGame() {
  // A saved game is only rejoined when we still know the player's username.
  const [room, setRoom] = useState<string | null>(() => (load('gb.name', '') ? load('gb.room', null) : null))
  const [card, setCard] = useState<GameCard | null>(null)
  const [players, setPlayers] = useState<RemotePlayer[]>([])
  const [status, setStatus] = useState<GameStatus>('idle')
  const [error, setError] = useState('')
  const [myId, setMyId] = useState<string | null>(null)
  const session = useRef<RoomSession | null>(null)
  const attempt = useRef(0)
  const latest = useRef<{ card: GameCard | null; players: RemotePlayer[] }>({ card: null, players: [] })

  useEffect(() => save('gb.room', room), [room])

  /** Opens a room, checks it can be joined, and adds this player to it. */
  async function enter(code: string, profile: Profile, newCard?: Omit<GameCard, 'round'>) {
    const gen = ++attempt.current
    const stale = () => gen !== attempt.current
    session.current?.close()
    session.current = null
    latest.current = { card: null, players: [] }
    setError('')
    setStatus('connecting')
    let markReady: () => void = () => undefined
    const readyNow = new Promise<void>((r) => (markReady = r))
    let mine: RoomSession | null = null
    const isCurrent = () => !stale() && (session.current === mine || session.current === null)

    mine = await openRoom(code, {
      card(c) {
        latest.current.card = c
        if (isCurrent()) setCard(c)
      },
      players(list) {
        latest.current.players = list
        if (isCurrent()) setPlayers(list)
      },
      status(s, message) {
        if (!isCurrent()) return
        setStatus(s)
        if (message) setError(message)
      },
      ready: () => markReady(),
    })
    const s = mine
    try {
      const ok = await Promise.race([readyNow.then(() => true), wait(15000).then(() => false)])
      if (stale()) return s.close()
      if (!ok) throw new GameError("Couldn't reach the live game server. Check your connection and try again.")

      let current = latest.current.card
      if (newCard) {
        current = { ...newCard, round: 1 }
        await s.writeCard(current)
        latest.current.card = current
        setCard(current)
      }
      if (!current) throw new GameError('No game with that code. Check it with your friend.')

      const others = latest.current.players.filter((p) => p.id !== s.myId)
      const me = latest.current.players.find((p) => p.id === s.myId)
      if (!me && others.length >= MAX_PLAYERS) throw new GameError(`That game is full (${MAX_PLAYERS} players).`)

      const keep = me && me.round === current.round && me.marked.length === current.cells.length
      await s.writeMe({
        name: profile.name,
        // Two players can't share a colour: a newcomer whose colour is taken gets the next free one.
        color: freeColor(me?.color ?? profile.color, others.map((p) => p.color).filter((c): c is string => !!c)),
        team: me ? (me.team ?? null) : profile.team,
        marked: keep ? me.marked : freeMarks(current),
        markedAt: keep && me.markedAt?.length === current.cells.length ? me.markedAt : noTimes(current),
        round: current.round,
        firstBingoAt: keep ? me.firstBingoAt : null,
        joinedAt: me?.joinedAt ?? Date.now(),
      })

      // Two people can join the last seat at the same moment: the later one steps back out.
      if (!me) {
        await wait(700)
        const seat = [...latest.current.players].sort(byJoin).findIndex((p) => p.id === s.myId)
        if (seat >= MAX_PLAYERS) {
          await s.leave()
          throw new GameError(`That game is full (${MAX_PLAYERS} players).`)
        }
      }

      if (stale()) return s.close()
      session.current = s
      setMyId(s.myId)
      setCard(latest.current.card)
      setPlayers(latest.current.players)
      setStatus('live')
      setRoom(code)
    } catch (e) {
      s.close()
      if (stale()) return
      setStatus('idle')
      setCard(null)
      setPlayers([])
      if (e instanceof GameError) throw e
      throw new Error((e as Error)?.message || 'Something went wrong. Try again.')
    }
  }

  // Coming back to the page: rejoin the saved game as the same player.
  useEffect(() => {
    const saved = load<string | null>('gb.room', null)
    const name = load<string>('gb.name', '')
    if (!saved || !name) return
    const profile = { name, color: load('gb.color', PLAYER_COLORS[0]), team: load<number | null>('gb.team', null) }
    const t = setTimeout(() =>
      enter(saved, profile).catch((e: Error) => {
        setRoom(null)
        setError(`Left game ${saved}: ${e.message}`)
      }),
    )
    return () => clearTimeout(t)
    // Runs once on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onClose = () => session.current?.close()
    window.addEventListener('pagehide', onClose)
    return () => window.removeEventListener('pagehide', onClose)
  }, [])


  const sorted = [...players].sort(byJoin).slice(0, MAX_PLAYERS)
  // Players who haven't marked anything since a new card was dealt start the round blank.
  const rawPlayers: Player[] = card
    ? sorted.map((p, i) => {
        const fresh = p.round === card.round && p.marked.length === card.cells.length
        const base = fresh ? p : { ...p, marked: freeMarks(card), markedAt: noTimes(card), firstBingoAt: null, round: card.round }
        const team = p.team ?? null
        return {
          ...base,
          // Players from before colours could be picked get one by seat.
          color: p.color ?? PLAYER_COLORS[i % PLAYER_COLORS.length],
          team,
          side: sideOf({ id: p.id, team }),
          ownMarked: base.marked,
          isMe: p.id === myId,
        }
      })
    : []
  const free = card ? freeMarks(card) : []
  // Each side's board: a team's members' marks join together.
  const sides: Side[] = []
  for (const p of rawPlayers) {
    if (!sides.some((s) => s.id === p.side)) sides.push(joinSide(p.side, rawPlayers.filter((q) => q.side === p.side), free))
  }
  // Lockout: each square belongs to the side that claimed it first, and only counts for them.
  const lockout = card?.lockout ? resolveLockout(card.size, free, sides, card.win) : null
  const sideMarks = (id: string) => lockout?.marks[id] ?? sides.find((s) => s.id === id)?.marked ?? free
  const sideWon = (id: string) => {
    if (lockout) return lockout.wonAt[id] ?? null
    const side = sides.find((s) => s.id === id)
    return card && side ? sideWonAt(card.size, side, free, card.win ?? 'line') : null
  }
  const roundPlayers: Player[] = rawPlayers.map((p) => ({ ...p, marked: sideMarks(p.side), firstBingoAt: sideWon(p.side) }))
  const me = roundPlayers.find((p) => p.isMe)
  const rawMe = rawPlayers.find((p) => p.isMe)
  const myMarks = card ? (me?.marked ?? free) : []
  const owners = lockout?.owners ?? null
  const winner = roundPlayers.filter((p) => p.firstBingoAt !== null).sort((a, b) => (a.firstBingoAt ?? 0) - (b.firstBingoAt ?? 0))[0]

  /** Who finished or claimed each square: under lockout every claim, otherwise squares my side has marked. */
  const claims: (SquareClaim | null)[] = card
    ? card.cells.map((_, i) => {
        if (free[i]) return null
        const side = owners ? owners[i] : myMarks[i] ? (me?.side ?? null) : null
        if (!side) return null
        // A square I finished myself shows as mine, so I can unmark it even if a teammate did too.
        if (me && side === me.side && rawMe?.ownMarked[i]) return { player: me, mine: true }
        const player = firstMarker(roundPlayers.filter((p) => p.side === side).map((p) => ({ ...p, marked: p.ownMarked })), i)
        const shown = player && roundPlayers.find((p) => p.id === player.id)
        return shown ? { player: shown, mine: side === me?.side } : null
      })
    : []

  /** My own marks as they count now: under lockout, squares another side got to first are dropped. */
  const myOwnMarks = card && rawMe ? rawMe.ownMarked.map((m, i) => free[i] || (m && (!owners || owners[i] === rawMe.side))) : free

  /** Saves this player's state. Marks default to the current ones. */
  function writeState(change: Partial<PlayerState>) {
    const s = session.current
    if (!s || !card || !me || !rawMe) return
    const next: PlayerState = {
      name: me.name,
      marked: myOwnMarks,
      markedAt: rawMe.markedAt?.length === card.cells.length ? rawMe.markedAt : noTimes(card),
      round: card.round,
      firstBingoAt: rawMe.firstBingoAt,
      joinedAt: me.joinedAt,
      color: me.color,
      team: me.team,
      ...change,
    }
    setPlayers((list) => list.map((p) => (p.id === me.id ? { ...p, ...next } : p)))
    s.writeMe(next).catch((e: { message?: string }) => setError(e?.message ?? 'Could not save your change.'))
  }

  /** Saves this player's marks. Under lockout, squares someone else claimed first are dropped. */
  function writeMarks(marked: boolean[], markedAt: (number | null)[]) {
    if (!card) return
    // A player's own bingo time is kept for older clients and for playing without a team.
    const hasBingo = hasWon(card.size, marked, card.win)
    writeState({ marked, markedAt, firstBingoAt: hasBingo ? (rawMe?.firstBingoAt ?? Date.now()) : null })
  }

  function toggle(i: number) {
    if (!card || !me || !rawMe || card.cells[i]?.id === 'free') return
    // A square another side has claimed is locked.
    if (owners && owners[i] && owners[i] !== me.side) return
    // A square a teammate finished is theirs to unmark.
    if (!myOwnMarks[i] && myMarks[i]) return
    const now = Date.now()
    const times = rawMe.markedAt?.length === card.cells.length ? rawMe.markedAt : noTimes(card)
    // The free space always stays checked, even on marks saved before this rule.
    const marked = myOwnMarks.map((m, j) => (j === i ? !m : m || free[j]))
    const markedAt = marked.map((m, j) => (!m || free[j] ? null : j === i ? now : (times[j] ?? now)))
    writeMarks(marked, markedAt)
  }

  /** Changes this player's colour or team mid-game. */
  function setProfile(change: Partial<Pick<Profile, 'color' | 'team'>>) {
    writeState(change)
  }

  // Lockout: if we tapped a square at the same moment as someone who got there first, let it go,
  // so it doesn't silently become ours later if they unmark it.
  const lostSquares = owners && rawMe ? rawMe.ownMarked.some((m, i) => m && owners[i] !== null && owners[i] !== rawMe.side) : false
  useEffect(() => {
    if (!lostSquares || !card || !rawMe || status !== 'live') return
    const times = rawMe.markedAt?.length === card.cells.length ? rawMe.markedAt : noTimes(card)
    writeMarks(myOwnMarks, myOwnMarks.map((m, j) => (m && !free[j] ? times[j] : null)))
    // Only when a lost square shows up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lostSquares, status])

  async function newRound(next: Omit<GameCard, 'round'>) {
    const s = session.current
    if (!s || !card) return
    await s.writeCard({ ...next, round: card.round + 1 })
  }

  async function leave() {
    const s = session.current
    attempt.current++
    session.current = null
    setRoom(null)
    setCard(null)
    setPlayers([])
    setStatus('idle')
    setMyId(null)
    setError('')
    await s?.leave()
  }

  return {
    room,
    // The card vanished after we joined (someone cleared the room).
    status: room && myId && status === 'live' && card === null ? ('missing' as const) : status,
    error,
    card,
    players: roundPlayers,
    myMarks,
    /** Under lockout, which side owns each square (side id or null). Null when lockout is off. */
    owners,
    claims,
    /** The side that won first: a team, or a single player. */
    winnerSide: winner?.side ?? null,
    create: (code: string, profile: Profile, newCard: Omit<GameCard, 'round'>) => enter(code, profile, newCard),
    join: (code: string, profile: Profile) => enter(code, profile),
    toggle,
    setProfile,
    newRound,
    leave,
  }
}
