import mqtt from 'mqtt'
import { localPlayerId, parsePlayer, isCard, type PlayerState, type RemotePlayer, type RoomHandlers, type RoomSession } from './live'

// A free public broker: no sign-up, reachable from any browser over wss.
// Set VITE_LIVE_BROKER at build time to use your own broker instead.
const BROKER = (import.meta.env.VITE_LIVE_BROKER as string | undefined) || 'wss://broker.hivemq.com:8884/mqtt'
const PREFIX = 'teyvat-bingo/v1'
/** How long to wait for the room's retained messages before treating it as loaded. */
const SETTLE_MS = 900

export function openMqttRoom(room: string, h: RoomHandlers): Promise<RoomSession> {
  const myId = localPlayerId()
  const base = `${PREFIX}/${room}`
  const onlineTopic = `${base}/online/${myId}`
  const client = mqtt.connect(BROKER, {
    clientId: `tb-${myId}-${Math.random().toString(36).slice(2, 8)}`,
    clean: true,
    reconnectPeriod: 2000,
    connectTimeout: 10000,
    keepalive: 30,
    // If this tab vanishes, the broker clears our "online" flag for everyone.
    will: { topic: onlineTopic, payload: '', retain: true, qos: 1 },
  })

  const states = new Map<string, Record<string, unknown>>()
  const online = new Set<string>()
  let ready = false
  let closed = false
  let joined = false
  let settle: ReturnType<typeof setTimeout> | undefined

  const emitPlayers = () => {
    const list = [...states].map(([id, v]) => parsePlayer(id, v, online.has(id))).filter((p): p is RemotePlayer => !!p)
    h.players(list)
  }

  const publish = (topic: string, payload: string) =>
    new Promise<void>((resolve, reject) => {
      client.publish(topic, payload, { retain: true, qos: 1 }, (err) => (err ? reject(err) : resolve()))
    })

  client.on('connect', () => {
    h.status('live')
    // After a dropped connection the will cleared our flag: put it back.
    if (joined) client.publish(onlineTopic, '1', { retain: true, qos: 1 })
    client.subscribe(`${base}/#`, { qos: 1 }, (err) => {
      if (err) return h.status('error', err.message)
      if (!ready) {
        clearTimeout(settle)
        settle = setTimeout(() => {
          ready = true
          h.ready()
        }, SETTLE_MS)
      }
    })
  })
  client.on('reconnect', () => !closed && h.status('reconnecting'))
  client.on('offline', () => !closed && h.status('reconnecting'))
  client.on('error', (e) => h.status('error', e.message))

  client.on('message', (topic, buf) => {
    const rest = topic.slice(base.length + 1)
    const text = buf.toString()
    let value: Record<string, unknown> | undefined
    try {
      value = text ? (JSON.parse(text) as Record<string, unknown>) : undefined
    } catch {
      return
    }
    if (rest === 'card') {
      h.card(isCard(value?.card) ? value.card : null)
    } else if (rest.startsWith('p/')) {
      const id = rest.slice(2)
      if (value) states.set(id, value)
      else states.delete(id)
      emitPlayers()
    } else if (rest.startsWith('online/')) {
      const id = rest.slice(7)
      if (text) online.add(id)
      else online.delete(id)
      emitPlayers()
    }
  })

  const session: RoomSession = {
    myId,
    writeCard: (card) => publish(`${base}/card`, JSON.stringify({ card, updatedAt: Date.now() })),
    async writeMe(state: PlayerState) {
      joined = true
      await publish(`${base}/p/${myId}`, JSON.stringify(state))
      await publish(onlineTopic, '1')
    },
    async leave() {
      joined = false
      await publish(`${base}/p/${myId}`, '').catch(() => undefined)
      await publish(onlineTopic, '').catch(() => undefined)
      session.close()
    },
    close() {
      closed = true
      clearTimeout(settle)
      // A clean disconnect skips the will, so clear our online flag first.
      if (client.connected) client.publish(onlineTopic, '', { retain: true, qos: 0 })
      client.end(false)
    },
  }
  return Promise.resolve(session)
}
