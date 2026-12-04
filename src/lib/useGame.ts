import { useEffect, useRef, useState } from 'react'
import type { Challenge } from '../types'
import { completedLines } from './card'
import { connect, type Cloud, type Profile } from './cloud'

export interface GameCard {
  code: string
  size: 3 | 4 | 5
  freeCenter: boolean
  cells: Challenge[]
  round: number
}

export interface Player {
  id: string
  marked: boolean[]
  round: number
  firstBingoAt: number | null
  profile?: Profile
}

export type GameStatus = 'idle' | 'connecting' | 'live' | 'slow' | 'missing' | 'error'

const isCard = (v: unknown): v is GameCard => {
  const c = v as GameCard
  return !!c && Array.isArray(c.cells) && [3, 4, 5].includes(c.size) && c.cells.length === c.size * c.size
}

/** Live view of one game room: the shared card plus every player's marks for the current round. */
export function useGame(room: string | null) {
  const [cloud, setCloud] = useState<Cloud | null | undefined>(undefined)
  const [card, setCard] = useState<GameCard | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [status, setStatus] = useState<GameStatus>('idle')
  const [error, setError] = useState('')
  const writing = useRef<Promise<unknown>>(Promise.resolve())

  useEffect(() => {
    let alive = true
    connect().then((c) => alive && setCloud(c))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!cloud || !room) {
      setCard(null)
      setPlayers([])
      setStatus('idle')
      return
    }
    setStatus('connecting')
    const timer = setTimeout(() => setStatus((s) => (s === 'connecting' ? 'slow' : s)), 10000)
    const stopGame = cloud.db.doc(`games/${room}`).onSnapshot(
      (snap) => {
        clearTimeout(timer)
        const c = snap.data()?.card
        if (!snap.exists || !isCard(c)) {
          setStatus('missing')
          setCard(null)
          return
        }
        setCard(c)
        setStatus('live')
      },
      (e) => {
        clearTimeout(timer)
        setStatus('error')
        setError(e.message)
      },
    )
    const stopPlayers = cloud.db.collection(`games/${room}/players`).onSnapshot(
      async (snap) => {
        const list: Player[] = snap.docs.map((d) => {
          const v = d.data() ?? {}
          return {
            id: d.id,
            marked: Array.isArray(v.marked) ? (v.marked as unknown[]).map(Boolean) : [],
            round: typeof v.round === 'number' ? v.round : 0,
            firstBingoAt: typeof v.firstBingoAt === 'number' ? v.firstBingoAt : null,
          }
        })
        const profiles = await cloud.user.profiles(list.map((p) => p.id))
        setPlayers(list.map((p) => ({ ...p, profile: profiles[p.id] })))
      },
      () => setPlayers([]),
    )
    return () => {
      clearTimeout(timer)
      stopGame()
      stopPlayers()
    }
  }, [cloud, room])

  /** Writes to one document never overlap: each waits for the previous one. */
  function queue(fn: () => Promise<unknown>) {
    const next = writing.current.then(fn, fn)
    writing.current = next.catch(() => undefined)
    return next
  }

  const me = cloud ? players.find((p) => p.id === cloud.uid) : undefined
  const freeMarks = (c: GameCard) => c.cells.map((cell) => cell.id === 'free')
  const myMarks = card ? (me && me.round === card.round && me.marked.length === card.cells.length ? me.marked : freeMarks(card)) : []

  async function create(code: string, newCard: Omit<GameCard, 'round'>) {
    if (!cloud) throw new Error('Multiplayer is not available here.')
    const full: GameCard = { ...newCard, round: 1 }
    await queue(() => cloud.db.doc(`games/${code}`).set({ card: full, createdAt: Date.now() }))
    await queue(() =>
      cloud.db.doc(`games/${code}/players/${cloud.uid}`).set({ marked: freeMarks(full), round: 1, firstBingoAt: null }),
    )
  }

  async function join(code: string): Promise<boolean> {
    if (!cloud) throw new Error('Multiplayer is not available here.')
    const snap = await cloud.db.doc(`games/${code}`).get()
    const c = snap.data()?.card
    if (!snap.exists || !isCard(c)) return false
    const mine = await cloud.db.doc(`games/${code}/players/${cloud.uid}`).get()
    if (!mine.exists) {
      await queue(() =>
        cloud.db.doc(`games/${code}/players/${cloud.uid}`).set({ marked: freeMarks(c), round: c.round, firstBingoAt: null }),
      )
    }
    return true
  }

  function toggle(i: number) {
    if (!cloud || !room || !card) return
    const marked = myMarks.map((m, j) => (j === i ? !m : m))
    const hasBingo = completedLines(card.size, marked).length > 0
    const prevFirst = me && me.round === card.round ? me.firstBingoAt : null
    const firstBingoAt = hasBingo ? (prevFirst ?? Date.now()) : null
    queue(() => cloud.db.doc(`games/${room}/players/${cloud.uid}`).set({ marked, round: card.round, firstBingoAt })).catch(
      (e: { message?: string }) => setError(e?.message ?? 'Could not save your mark.'),
    )
  }

  async function newRound(next: Omit<GameCard, 'round'>) {
    if (!cloud || !room || !card) return
    const full: GameCard = { ...next, round: card.round + 1 }
    await queue(() => cloud.db.doc(`games/${room}`).update({ card: full }))
  }

  // Players who haven't marked anything since a new card was dealt start the round blank.
  const roundPlayers = card
    ? players.map((p) =>
        p.round === card.round && p.marked.length === card.cells.length
          ? p
          : { ...p, marked: freeMarks(card), firstBingoAt: null, round: card.round },
      )
    : []
  const winners = roundPlayers.filter((p) => p.firstBingoAt !== null)
  const winner = winners.sort((a, b) => (a.firstBingoAt ?? 0) - (b.firstBingoAt ?? 0))[0]

  return {
    available: cloud ? true : cloud === null ? false : undefined,
    uid: cloud?.uid ?? null,
    status,
    error,
    card,
    players: roundPlayers,
    myMarks,
    winnerId: winner?.id ?? null,
    create,
    join,
    toggle,
    newRound,
  }
}
