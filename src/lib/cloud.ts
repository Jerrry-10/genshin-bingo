// Thin typed wrapper over the hosting page's shared-data runtime (`window.claude`).
// On the hosted Claude artifact it gives a realtime document store and the viewer's id.
// Anywhere else (local dev, another host) `connect()` resolves null and multiplayer is hidden.
// To self-host later, implement the same CloudDB/CloudUser shape over Firebase, Supabase, etc.

export type Unsub = () => void
export interface DbError { code: string; message: string }
export interface DocSnap {
  id: string
  exists: boolean
  data(): Record<string, unknown> | undefined
}
export interface DocRef {
  get(): Promise<DocSnap>
  set(data: Record<string, unknown>): Promise<void>
  update(data: Record<string, unknown>): Promise<void>
  onSnapshot(next: (s: DocSnap) => void, error?: (e: DbError) => void): Unsub
  collection(path: string): ColRef
}
export interface ColRef {
  doc(id?: string): DocRef
  onSnapshot(next: (s: { docs: DocSnap[] }) => void, error?: (e: DbError) => void): Unsub
}
export interface CloudDB {
  doc(path: string): DocRef
  collection(path: string): ColRef
}
export interface Profile { id: string; name: string; avatarUrl: string; color: string; isMe: boolean }
export interface CloudUser {
  id(): Promise<string | null>
  profiles(ids: string[]): Promise<Record<string, Profile>>
}

declare global {
  interface Window { claude?: { use(name: string): Promise<unknown> } }
}

export interface Cloud { db: CloudDB; user: CloudUser; uid: string }

let pending: Promise<Cloud | null> | null = null

export function connect(): Promise<Cloud | null> {
  pending ??= (async () => {
    // The host may attach its runtime a moment after the page starts.
    for (let i = 0; i < 20 && !window.claude; i++) await new Promise((r) => setTimeout(r, 150))
    const host = window.claude
    if (!host) return null
    try {
      const [db, user] = (await Promise.all([host.use('db'), host.use('user')])) as [CloudDB | null, CloudUser | null]
      if (!db || !user) return null
      const uid = await user.id()
      return uid ? { db, user, uid } : null
    } catch {
      return null
    }
  })()
  return pending
}

/** A dealt card saved online under its code, so anyone loading the code gets the same squares. */
export interface SharedCard {
  code: string
  size: 3 | 4 | 5
  freeCenter: boolean
  cells: { id: string; text: string; category: string; custom?: boolean }[]
}

export async function saveSharedCard(card: SharedCard): Promise<boolean> {
  const cloud = await connect()
  if (!cloud) return false
  try {
    const { code, size, freeCenter, cells } = card
    await cloud.db.doc(`cards/${code}`).set({ code, size, freeCenter, cells, savedAt: Date.now() })
    return true
  } catch {
    return false
  }
}

export async function fetchSharedCard(code: string): Promise<SharedCard | null> {
  const cloud = await connect()
  if (!cloud) return null
  try {
    const snap = await cloud.db.doc(`cards/${code}`).get()
    const v = snap.data() as SharedCard | undefined
    if (!snap.exists || !v || ![3, 4, 5].includes(v.size) || !Array.isArray(v.cells) || v.cells.length !== v.size * v.size) return null
    return v
  } catch {
    return null
  }
}
