import { Alert, Avatar, Box, Button, Chip, Divider, LinearProgress, Stack, TextField, Tooltip, Typography } from '@mui/material'
import { useState } from 'react'
import { completedLines } from '../lib/card'
import { MAX_PLAYERS } from '../lib/live'
import type { GameCard, GameStatus, Player } from '../lib/useGame'
import type { WinMode } from '../types'

const NAME_MAX = 20

interface LobbyProps {
  name: string
  onName: (name: string) => void
  /** A game code from a shared link, filled in for the player. */
  invite: string
  onCreate: () => Promise<void>
  onJoin: (code: string) => Promise<void>
  error?: string
}

/** Shown in the options rail while playing solo: pick a username, then start or join a live game. */
export function Lobby({ name, onName, invite, onCreate, onJoin, error: outerError }: LobbyProps) {
  const [code, setCode] = useState(invite)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const trimmed = name.trim()

  async function run(fn: () => Promise<void>) {
    if (!trimmed) return setError('Enter a username first.')
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError((e as Error)?.message || 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const shownError = error || outerError

  return (
    <Box>
      <Typography sx={{ fontWeight: 700 }}>Live bingo</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1.5 }}>
        Play this card with up to {MAX_PLAYERS} players and watch everyone's progress live. No account needed.
      </Typography>
      <TextField
        size="small"
        fullWidth
        label="Your username"
        value={name}
        onChange={(e) => onName(e.target.value.slice(0, NAME_MAX))}
        slotProps={{ htmlInput: { maxLength: NAME_MAX, autoComplete: 'nickname' } }}
        sx={{ mb: 1.5 }}
      />
      <Stack
        direction="row"
        spacing={1}
        component="form"
        sx={{ mb: 1.5 }}
        onSubmit={(e) => {
          e.preventDefault()
          const c = code.trim().toUpperCase()
          if (!/^[A-Z0-9]{4,12}$/.test(c)) return setError('Game codes are 4 to 12 letters and numbers.')
          run(() => onJoin(c))
        }}
      >
        <TextField
          size="small"
          fullWidth
          label="Game code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          slotProps={{ htmlInput: { autoCapitalize: 'characters', style: { letterSpacing: '.06em' } } }}
        />
        <Button type="submit" variant="outlined" disabled={busy}>
          Join
        </Button>
      </Stack>
      <Button fullWidth variant="contained" color="secondary" disabled={busy} onClick={() => run(onCreate)}>
        {busy ? 'Connecting…' : 'Start a live game'}
      </Button>
      {invite && !shownError && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          You were invited to game {invite}. Pick a username and press Join.
        </Typography>
      )}
      {shownError && <Alert severity="error" sx={{ mt: 1 }}>{shownError}</Alert>}
    </Box>
  )
}

/** A small read-only copy of a player's board. */
function MiniBoard({ card, player, win }: { card: GameCard; player: Player; win: WinMode }) {
  const inLine = new Set(win === 'line' ? completedLines(card.size, player.marked).flat() : [])
  const px = card.size === 5 ? 13 : card.size === 4 ? 16 : 21
  return (
    <Box
      role="img"
      aria-label={`${player.name}'s board`}
      sx={{ display: 'grid', gridTemplateColumns: `repeat(${card.size}, ${px}px)`, gap: '2px', flexShrink: 0 }}
    >
      {card.cells.map((cell, i) => (
        <Tooltip key={i} title={`${cell.text}${player.marked[i] ? ' ✓' : ''}`} disableInteractive>
          <Box
            sx={{
              width: px,
              height: px,
              borderRadius: '3px',
              bgcolor: player.marked[i] ? player.color : 'action.hover',
              outline: inLine.has(i) ? '2px solid' : 'none',
              outlineColor: 'warning.main',
              outlineOffset: '-1px',
            }}
          />
        </Tooltip>
      ))}
    </Box>
  )
}

interface GameProps {
  room: string
  status: GameStatus
  error: string
  card: GameCard | null
  players: Player[]
  win: WinMode
  /** Squares belong to whoever finished them first. */
  lockout?: boolean
  winnerId: string | null
  onNewRound: () => Promise<void>
  onLeave: () => void
}

/** Shown while in a game: the code to share, everyone's live boards, and round controls. */
export function GamePanel({ room, status, error, card, players, win, lockout = false, winnerId, onNewRound, onLeave }: GameProps) {
  const [copied, setCopied] = useState('')
  const [busy, setBusy] = useState(false)
  const sorted = [...players].sort((a, b) => (a.isMe ? -1 : b.isMe ? 1 : 0))
  const link = `${location.origin}${location.pathname}?game=${room}`

  async function copy(what: 'code' | 'link') {
    try {
      await navigator.clipboard.writeText(what === 'code' ? room : link)
      setCopied(what)
      setTimeout(() => setCopied(''), 1500)
    } catch {
      /* clipboard refused: the code is on screen to read out */
    }
  }

  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="body2" color="text.secondary">Game code</Typography>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography sx={{ fontSize: 30, fontWeight: 700, letterSpacing: '.08em', flex: 1 }}>{room}</Typography>
          <Button size="small" variant="outlined" onClick={() => copy('code')}>{copied === 'code' ? 'Copied' : 'Code'}</Button>
          <Button size="small" variant="outlined" onClick={() => copy('link')}>{copied === 'link' ? 'Copied' : 'Link'}</Button>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          Send friends the link, or the code to type in. Up to {MAX_PLAYERS} players.
        </Typography>
      </Box>

      {status === 'connecting' && <LinearProgress aria-label="Connecting to the game" />}
      {status === 'reconnecting' && <Alert severity="warning">Reconnecting… Marks may be out of date.</Alert>}
      {status === 'missing' && <Alert severity="error">This game doesn't exist any more. Leave and start a new one.</Alert>}
      {status === 'error' && <Alert severity="error">Lost the connection to the game. {error}</Alert>}

      {card && (
        <Box>
          <Typography sx={{ fontWeight: 700, mb: 1 }}>
            Players ({players.length}/{MAX_PLAYERS})
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: -0.75, mb: 1 }}>
            To win: {win === 'blackout' ? (lockout ? 'most squares' : `all ${card.cells.length} squares`) : '1 bingo'}
            {lockout && ' · Lockout on: first to finish a square claims it'}
          </Typography>
          <Stack spacing={1.25} divider={<Divider flexItem />}>
            {sorted.map((p) => {
              const done = p.marked.filter(Boolean).length
              const claimed = p.marked.filter((m, i) => m && card.cells[i].id !== 'free').length
              const lines = completedLines(card.size, p.marked).length
              return (
                <Stack key={p.id} spacing={0.75}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Avatar sx={{ width: 28, height: 28, fontSize: 14, fontWeight: 700, bgcolor: p.color, opacity: p.online || p.isMe ? 1 : 0.45 }}>
                      {p.name.trim().charAt(0).toUpperCase() || '?'}
                    </Avatar>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography noWrap sx={{ fontWeight: 600, lineHeight: 1.2 }}>
                        {p.name}
                        {p.isMe && ' (you)'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {lockout ? `${claimed} claimed` : `${done} of ${card.cells.length}`} {win === 'line' && ` · ${lines} ${lines === 1 ? 'bingo' : 'bingos'}`}
                        {!p.online && !p.isMe && ' · away'}
                      </Typography>
                    </Box>
                    {winnerId === p.id && <Chip size="small" color="warning" label={win === 'blackout' ? (lockout ? 'Most squares' : 'First full card') : 'First bingo'} />}
                  </Stack>
                  {!p.isMe && <MiniBoard card={card} player={p} win={win} />}
                </Stack>
              )
            })}
          </Stack>
          {players.length < 2 && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1, fontStyle: 'italic' }}>
              Waiting for friends to join…
            </Typography>
          )}
        </Box>
      )}

      <Box>
        <Button
          fullWidth
          variant="contained"
          disabled={busy || !card}
          onClick={async () => {
            setBusy(true)
            try {
              await onNewRound()
            } finally {
              setBusy(false)
            }
          }}
        >
          New card for everyone
        </Button>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
          Uses the size and options below, and clears everyone's marks.
        </Typography>
      </Box>
      <Button variant="outlined" color="error" onClick={onLeave}>Leave game</Button>
    </Stack>
  )
}
