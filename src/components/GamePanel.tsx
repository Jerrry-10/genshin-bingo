import {
  Alert, Avatar, Box, Button, ButtonBase, Chip, Divider, LinearProgress, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material'
import { useState } from 'react'
import { completedLines } from '../lib/card'
import { MAX_PLAYERS } from '../lib/live'
import { PLAYER_COLORS, TEAM_COUNT, teamName } from '../lib/teams'
import type { GameCard, GameStatus, Player } from '../lib/useGame'
import type { WinMode } from '../types'

const NAME_MAX = 20

type ProfileChange = { color?: string; team?: number | null }

interface PickerProps {
  color: string
  team: number | null
  onChange: (change: ProfileChange) => void
  /** Colours other players in the game already use, by colour. */
  taken?: Map<string, string>
}

/** Pick a colour and a team (or play solo). */
export function ProfilePicker({ color, team, onChange, taken = new Map() }: PickerProps) {
  return (
    <Stack spacing={1}>
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }} id="color-label">Your color</Typography>
        <Stack direction="row" role="radiogroup" aria-labelledby="color-label" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
          {PLAYER_COLORS.map((c) => {
            const by = taken.get(c)
            const selected = c === color
            return (
              <Tooltip key={c} title={by ? `Taken by ${by}` : selected ? 'Your color' : 'Pick this color'} disableInteractive>
                <span>
                  <ButtonBase
                    role="radio"
                    aria-checked={selected}
                    aria-label={by ? `Color taken by ${by}` : 'Color'}
                    disabled={Boolean(by)}
                    onClick={() => onChange({ color: c })}
                    sx={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      bgcolor: c,
                      opacity: by ? 0.3 : 1,
                      color: '#fff',
                      fontSize: 15,
                      fontWeight: 700,
                      outline: selected ? '3px solid' : 'none',
                      outlineColor: 'text.primary',
                      outlineOffset: '2px',
                    }}
                  >
                    {selected ? '✓' : by ? by.charAt(0).toUpperCase() : ''}
                  </ButtonBase>
                </span>
              </Tooltip>
            )
          })}
        </Stack>
      </Box>
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }} id="team-label">Your team</Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          fullWidth
          aria-labelledby="team-label"
          value={team ?? 0}
          onChange={(_, v: number | null) => v !== null && onChange({ team: v === 0 ? null : v })}
        >
          <ToggleButton value={0}>Solo</ToggleButton>
          {Array.from({ length: TEAM_COUNT }, (_, i) => (
            <ToggleButton key={i + 1} value={i + 1} aria-label={teamName(i + 1)}>
              T{i + 1}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>
    </Stack>
  )
}

interface LobbyProps {
  name: string
  onName: (name: string) => void
  color: string
  team: number | null
  onProfile: (change: ProfileChange) => void
  /** A game code from a shared link, filled in for the player. */
  invite: string
  onCreate: () => Promise<void>
  onJoin: (code: string) => Promise<void>
  error?: string
}

/** Shown in the options rail while playing solo: pick a username, then start or join a live game. */
export function Lobby({ name, onName, color, team, onProfile, invite, onCreate, onJoin, error: outerError }: LobbyProps) {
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
        Play this card with up to {MAX_PLAYERS} players and watch everyone's progress live. Join a team to share squares with
        teammates. No account needed.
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
      <Box sx={{ mb: 1.5 }}>
        <ProfilePicker color={color} team={team} onChange={onProfile} />
      </Box>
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

/** A small read-only copy of a side's board. A team's squares show in the colour of the teammate who finished them. */
function MiniBoard({ card, players, win, label }: { card: GameCard; players: Player[]; win: WinMode; label: string }) {
  const marked = players[0].marked
  const inLine = new Set(win === 'line' ? completedLines(card.size, marked).flat() : [])
  const px = card.size === 5 ? 13 : card.size === 4 ? 16 : 21
  const colorAt = (i: number) => (players.find((p) => p.ownMarked[i]) ?? players[0]).color
  return (
    <Box
      role="img"
      aria-label={`${label}'s board`}
      sx={{ display: 'grid', gridTemplateColumns: `repeat(${card.size}, ${px}px)`, gap: '2px', flexShrink: 0 }}
    >
      {card.cells.map((cell, i) => (
        <Tooltip key={i} title={`${cell.text}${marked[i] ? ' ✓' : ''}`} disableInteractive>
          <Box
            sx={{
              width: px,
              height: px,
              borderRadius: '3px',
              bgcolor: marked[i] ? colorAt(i) : 'action.hover',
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
  /** The side (team or player) that won first. */
  winnerSide: string | null
  onProfile: (change: ProfileChange) => void
  onNewRound: () => Promise<void>
  onLeave: () => void
}

/** Shown while in a game: the code to share, everyone's live boards, and round controls. */
export function GamePanel({ room, status, error, card, players, win, lockout = false, winnerSide, onProfile, onNewRound, onLeave }: GameProps) {
  const [copied, setCopied] = useState('')
  const [busy, setBusy] = useState(false)
  const me = players.find((p) => p.isMe)
  // Group players by side: my side first, then teams in order, then solo players as they joined.
  const sides: Player[][] = []
  for (const p of players) {
    const group = sides.find((g) => g[0].side === p.side)
    if (group) group.push(p)
    else sides.push([p])
  }
  for (const g of sides) g.sort((a, b) => (a.isMe ? -1 : b.isMe ? 1 : 0))
  const rank = (g: Player[]) => (g[0].side === me?.side ? 0 : g[0].team ? g[0].team : TEAM_COUNT + 1)
  sides.sort((a, b) => rank(a) - rank(b))
  const taken = new Map(players.filter((p) => !p.isMe).map((p) => [p.color, p.name]))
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

      {me && <ProfilePicker color={me.color} team={me.team} onChange={onProfile} taken={taken} />}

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
            {sides.map((group) => {
              const lead = group[0]
              const mine = lead.side === me?.side
              const done = lead.marked.filter(Boolean).length
              const claimed = lead.marked.filter((m, i) => m && card.cells[i].id !== 'free').length
              const lines = completedLines(card.size, lead.marked).length
              const progress = `${lockout ? `${claimed} claimed` : `${done} of ${card.cells.length}`}${win === 'line' ? ` · ${lines} ${lines === 1 ? 'bingo' : 'bingos'}` : ''}`
              const chip =
                winnerSide === lead.side ? (
                  <Chip size="small" color="warning" label={win === 'blackout' ? (lockout ? 'Most squares' : 'First full card') : 'First bingo'} />
                ) : null
              const label = lead.team ? teamName(lead.team) : lead.name
              return (
                <Stack key={lead.side} spacing={0.75}>
                  {lead.team && (
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                          {teamName(lead.team)}
                          {mine && ' (your team)'}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">{progress}</Typography>
                      </Box>
                      {chip}
                    </Stack>
                  )}
                  {group.map((p) => (
                    <Stack key={p.id} direction="row" spacing={1} sx={{ alignItems: 'center', pl: lead.team ? 1 : 0 }}>
                      <Avatar sx={{ width: 28, height: 28, fontSize: 14, fontWeight: 700, bgcolor: p.color, opacity: p.online || p.isMe ? 1 : 0.45 }}>
                        {p.name.trim().charAt(0).toUpperCase() || '?'}
                      </Avatar>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography noWrap sx={{ fontWeight: 600, lineHeight: 1.2 }}>
                          {p.name}
                          {p.isMe && ' (you)'}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {lead.team
                            ? `${p.ownMarked.filter((m, i) => m && card.cells[i].id !== 'free').length} finished`
                            : progress}
                          {!p.online && !p.isMe && ' · away'}
                        </Typography>
                      </Box>
                      {!lead.team && chip}
                    </Stack>
                  ))}
                  {!mine && <MiniBoard card={card} players={group} win={win} label={label} />}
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
