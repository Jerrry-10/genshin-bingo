import { useEffect, useRef, useState } from 'react'
import { hasWon } from './card'
import { MAX_PLAYERS, openRoom, type GameCard, type LinkStatus, type RemotePlayer, type RoomSession } from './live'
import { load, save } from './storage'

export type { GameCard } from './live'

/** One colour per seat, in the order players joined. */
export const SEAT_COLORS = ['#3a7bd5', '#e0603a', '#2e9e6a', '#9b59d0']

export interface Player extends RemotePlayer {
  color: string
  isMe: boolean
}

export type GameStatus = 'idle' | LinkStatus | 'missing'

const freeMarks = (c: GameCard) => c.cells.map((cell) => cell.id === 'free')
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
  async function enter(code: string, name: string, newCard?: Omit<GameCard, 'round'>) {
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
        name,
        marked: keep ? me.marked : freeMarks(current),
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
    const t = setTimeout(() =>
      enter(saved, name).catch((e: Error) => {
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
  const roundPlayers: Player[] = card
    ? sorted.map((p, i) => {
        const fresh = p.round === card.round && p.marked.length === card.cells.length
        return {
          ...(fresh ? p : { ...p, marked: freeMarks(card), firstBingoAt: null, round: card.round }),
          color: SEAT_COLORS[i % SEAT_COLORS.length],
          isMe: p.id === myId,
        }
      })
    : []
  const me = roundPlayers.find((p) => p.isMe)
  const myMarks = card ? (me?.marked ?? freeMarks(card)) : []
  const winner = roundPlayers.filter((p) => p.firstBingoAt !== null).sort((a, b) => (a.firstBingoAt ?? 0) - (b.firstBingoAt ?? 0))[0]

  function toggle(i: number) {
    const s = session.current
    if (!s || !card || !me || card.cells[i]?.id === 'free') return
    // The free space always stays checked, even on marks saved before this rule.
    const marked = myMarks.map((m, j) => (j === i ? !m : m || card.cells[j].id === 'free'))
    const hasBingo = hasWon(card.size, marked, card.win)
    const firstBingoAt = hasBingo ? (me.firstBingoAt ?? Date.now()) : null
    const next = { name: me.name, marked, round: card.round, firstBingoAt, joinedAt: me.joinedAt }
    setPlayers((list) => list.map((p) => (p.id === me.id ? { ...p, ...next } : p)))
    s.writeMe(next).catch((e: { message?: string }) => setError(e?.message ?? 'Could not save your mark.'))
  }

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
    winnerId: winner?.id ?? null,
    create: (code: string, name: string, newCard: Omit<GameCard, 'round'>) => enter(code, name, newCard),
    join: (code: string, name: string) => enter(code, name),
    toggle,
    newRound,
    leave,
  }
}
