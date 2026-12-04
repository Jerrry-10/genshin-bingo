import { Alert, Avatar, Box, Button, Chip, Divider, LinearProgress, Stack, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { completedLines } from '../lib/card'
import type { GameCard, GameStatus, Player } from '../lib/useGame'

interface LobbyProps {
  available: boolean | undefined
  onCreate: () => Promise<void>
  onJoin: (code: string) => Promise<void>
}

/** Shown in the options rail while playing solo: start or join a two-player game. */
export function Lobby({ available, onCreate, onJoin }: LobbyProps) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(fn: () => Promise<void>) {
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

  return (
    <Box>
      <Typography sx={{ fontWeight: 700 }}>Play with a friend</Typography>
      {available === false ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Multiplayer works on the shared Teyvat Bingo page when you're signed in.
        </Typography>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1 }}>
            Start a game with this card, then send your friend the game code. You'll both see each other's marks live.
          </Typography>
          <Button fullWidth variant="contained" color="secondary" disabled={busy || !available} onClick={() => run(onCreate)}>
            {available === undefined ? 'Connecting…' : 'Start a game'}
          </Button>
          <Stack
            direction="row"
            spacing={1}
            component="form"
            sx={{ mt: 1.5 }}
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
            <Button type="submit" variant="outlined" disabled={busy || !available}>
              Join
            </Button>
          </Stack>
          {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
        </>
      )}
    </Box>
  )
}

interface GameProps {
  room: string
  uid: string | null
  status: GameStatus
  error: string
  card: GameCard | null
  players: Player[]
  winnerId: string | null
  onNewRound: () => Promise<void>
  onLeave: () => void
}

/** Shown while in a game: the code to share, live scoreboard, and round controls. */
export function GamePanel({ room, uid, status, error, card, players, winnerId, onNewRound, onLeave }: GameProps) {
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const sorted = [...players].sort((a, b) => (a.id === uid ? -1 : b.id === uid ? 1 : 0))

  async function copy() {
    try {
      await navigator.clipboard.writeText(room)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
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
          <Button size="small" variant="outlined" onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
        </Stack>
        <Typography variant="body2" color="text.secondary">Your friend opens this page and joins with this code.</Typography>
      </Box>

      {status === 'connecting' && <LinearProgress aria-label="Connecting to the game" />}
      {status === 'slow' && <Alert severity="warning">Still connecting to the game. Marks may be out of date.</Alert>}
      {status === 'missing' && <Alert severity="error">This game doesn't exist any more. Leave and start a new one.</Alert>}
      {status === 'error' && <Alert severity="error">Lost the connection to the game. {error}</Alert>}

      {card && (
        <Box>
          <Typography sx={{ fontWeight: 700, mb: 1 }}>Players</Typography>
          <Stack spacing={1} divider={<Divider flexItem />}>
            {sorted.map((p) => {
              const done = p.marked.filter(Boolean).length
              const lines = completedLines(card.size, p.marked).length
              const name = p.id === uid ? 'You' : p.profile?.name || 'Friend'
              return (
                <Stack key={p.id} direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                  <Avatar src={p.profile?.avatarUrl} sx={{ width: 32, height: 32, border: `3px solid ${p.profile?.color ?? '#999'}` }} />
                  <Box sx={{ flex: 1 }}>
                    <Typography sx={{ fontWeight: 600, lineHeight: 1.2 }}>{name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {done} of {card.cells.length} · {lines} {lines === 1 ? 'bingo' : 'bingos'}
                    </Typography>
                  </Box>
                  {winnerId === p.id && <Chip size="small" color="warning" label="First bingo" />}
                </Stack>
              )
            })}
          </Stack>
          {sorted.length < 2 && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1, fontStyle: 'italic' }}>
              Waiting for your friend to join…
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
