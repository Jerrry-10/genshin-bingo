// Live game rooms. A room holds one shared card and up to MAX_PLAYERS players, each with a
// username and their marks. Two backends implement the same small RoomSession shape:
//  - On the hosted Claude artifact page, the page's realtime document store (`window.claude`).
//  - Everywhere else (GitHub Pages, Netlify, local dev), a public MQTT broker over secure
//    WebSockets. No accounts and no server to run: retained messages hold the room's state.
import type { Challenge, WinMode } from '../types'
import { connect as connectClaude } from './cloud'
import { load, save } from './storage'
import { validColor, validTeam } from './teams'

export const MAX_PLAYERS = 8

export interface GameCard {
  code: string
  size: 3 | 4 | 5
  freeCenter: boolean
  cells: Challenge[]
  round: number
  /** Win condition for this card. Games made before this option existed are 'line'. */
  win?: WinMode
  /** Lockout: the first player to finish a square claims it, and nobody else can mark it. */
  lockout?: boolean
}

/** What each player publishes about themselves. */
export interface PlayerState {
  name: string
  marked: boolean[]
  /** When each square was marked (ms). Used to settle who claimed a square first in lockout. */
  markedAt?: (number | null)[]
  round: number
  /** When this player first met the card's win condition this round. */
  firstBingoAt: number | null
  joinedAt: number
  /** The player's chosen colour (#rrggbb). Missing on older clients: a seat colour is used. */
  color?: string
  /** The team the player is on (1 to 4), or null to play alone. */
  team?: number | null
}

export interface RemotePlayer extends PlayerState {
  id: string
  online: boolean
}

export type LinkStatus = 'connecting' | 'live' | 'reconnecting' | 'error'

export interface RoomHandlers {
  card(card: GameCard | null): void
  players(list: RemotePlayer[]): void
  status(s: LinkStatus, message?: string): void
  /** Called once, after the room's saved state has arrived. */
  ready(): void
}

export interface RoomSession {
  myId: string
  writeCard(card: GameCard): Promise<void>
  writeMe(state: PlayerState): Promise<void>
  /** Removes this player from the room for everyone. */
  leave(): Promise<void>
  /** Stops listening without leaving (page close, switching rooms). */
  close(): void
}

export const isCard = (v: unknown): v is GameCard => {
  const c = v as GameCard
  return !!c && Array.isArray(c.cells) && [3, 4, 5].includes(c.size) && c.cells.length === c.size * c.size && typeof c.round === 'number'
}

export function parsePlayer(id: string, v: Record<string, unknown> | undefined, online: boolean): RemotePlayer | null {
  if (!v || v.left || typeof v.name !== 'string') return null
  return {
    id,
    online,
    name: v.name.slice(0, 20),
    marked: Array.isArray(v.marked) ? (v.marked as unknown[]).map(Boolean) : [],
    markedAt: Array.isArray(v.markedAt) ? (v.markedAt as unknown[]).map((t) => (typeof t === 'number' ? t : null)) : undefined,
    round: typeof v.round === 'number' ? v.round : 0,
    firstBingoAt: typeof v.firstBingoAt === 'number' ? v.firstBingoAt : null,
    joinedAt: typeof v.joinedAt === 'number' ? v.joinedAt : 0,
    color: validColor(v.color) ? v.color.toLowerCase() : undefined,
    team: validTeam(v.team) ? v.team : null,
  }
}

/** A random id kept in this browser, so a refresh rejoins as the same player. */
export function localPlayerId(): string {
  let id = load<string>('gb.playerId', '')
  if (!/^[a-z0-9]{8,32}$/.test(id)) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('')
    save('gb.playerId', id)
  }
  return id
}

export async function openRoom(room: string, handlers: RoomHandlers): Promise<RoomSession> {
  const claude = await connectClaude()
  if (claude) {
    const { openClaudeRoom } = await import('./live-claude')
    return openClaudeRoom(claude, room, handlers)
  }
  const { openMqttRoom } = await import('./live-mqtt')
  return openMqttRoom(room, handlers)
}
