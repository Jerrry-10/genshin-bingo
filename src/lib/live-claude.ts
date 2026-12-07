import type { Cloud } from './cloud'
import { isCard, parsePlayer, type RemotePlayer, type RoomHandlers, type RoomSession } from './live'

/** Live room over the hosted Claude artifact page's realtime document store. */
export function openClaudeRoom(cloud: Cloud, room: string, h: RoomHandlers): Promise<RoomSession> {
  const myDoc = cloud.db.doc(`games/${room}/players/${cloud.uid}`)
  let gotCard = false
  let gotPlayers = false
  let ready = false
  let writing: Promise<unknown> = Promise.resolve()
  const timer = setTimeout(() => !ready && h.status('reconnecting'), 10000)

  const checkReady = () => {
    if (!ready && gotCard && gotPlayers) {
      ready = true
      clearTimeout(timer)
      h.status('live')
      h.ready()
    }
  }

  /** Writes never overlap: each waits for the previous one. */
  const queue = (fn: () => Promise<void>) => {
    const next = writing.then(fn, fn)
    writing = next.catch(() => undefined)
    return next
  }

  h.status('connecting')
  const stopGame = cloud.db.doc(`games/${room}`).onSnapshot(
    (snap) => {
      const c = snap.data()?.card
      h.card(snap.exists && isCard(c) ? c : null)
      gotCard = true
      checkReady()
    },
    (e) => h.status('error', e.message),
  )
  const stopPlayers = cloud.db.collection(`games/${room}/players`).onSnapshot(
    (snap) => {
      h.players(snap.docs.map((d) => parsePlayer(d.id, d.data(), true)).filter((p): p is RemotePlayer => !!p))
      gotPlayers = true
      checkReady()
    },
    (e) => h.status('error', e.message),
  )

  const close = () => {
    clearTimeout(timer)
    stopGame()
    stopPlayers()
  }

  return Promise.resolve({
    myId: cloud.uid,
    writeCard: (card) => queue(() => cloud.db.doc(`games/${room}`).set({ card, createdAt: Date.now() })),
    writeMe: (state) => queue(() => myDoc.set({ ...state })),
    async leave() {
      await queue(() => myDoc.set({ left: true })).catch(() => undefined)
      close()
    },
    close,
  })
}
