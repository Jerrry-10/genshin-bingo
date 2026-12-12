import {
  Alert, Box, Button, Checkbox, CssBaseline, Divider, FormControlLabel, LinearProgress, Paper, Snackbar, Stack, Switch, TextField,
  ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BingoBoard, type Claim, type Rival } from './components/BingoBoard'
import { GamePanel, Lobby } from './components/GamePanel'
import { useGame, type Player } from './lib/useGame'
import { PLAYER_COLORS, teamName } from './lib/teams'
import { ChallengeManager, type BuiltInChallenge } from './components/ChallengeManager'
import { DEFAULT_CHALLENGES } from './data/challenges'
import { dealCard, hasCenter, winCount } from './lib/card'
import { fireConfetti } from './lib/confetti'
import { newCode } from './lib/rng'
import { fetchSharedCard, saveSharedCard } from './lib/cloud'
import { CATEGORIES } from './types'
import { load, save } from './lib/storage'
import { makeTheme, useMode } from './theme'
import type { Card, Category, Challenge, WinMode } from './types'

interface Settings {
  size: Card['size']
  freeCenter: boolean
  includeCustom: boolean
  win: WinMode
  /** Live games only: the first player to finish a square locks it for everyone else. */
  lockout: boolean
}

const DEFAULT_SETTINGS: Settings = { size: 5, freeCenter: true, includeCustom: true, win: 'line', lockout: false }

/** What a player achieved, for the win announcement. */
/** What to call a side in messages: "You", "Your team", a team's name, or a player's username. */
const sideLabel = (p: Player, me: Player | undefined) =>
  p.team ? (me && p.side === me.side ? 'Your team' : teamName(p.team)) : p.isMe ? 'You' : p.name

const winNoteFor = (win: WinMode, count: number, who: string, lockout = false) =>
  win === 'blackout'
    ? lockout ? `${who} claimed the most squares!` : `${who} filled the whole card!`
    : count > 1 ? `${who} got bingo #${count}!` : `${who} got a bingo!`

interface Toast {
  text: string
  undo: () => void
}

const SIZES: Card['size'][] = [3, 4, 5]

type Edits = Record<string, string>

/** Built-in challenges after the player's own edits and removals. */
function effectiveBuiltIns(edits: Edits, hidden: string[]): BuiltInChallenge[] {
  return DEFAULT_CHALLENGES.filter((c) => !hidden.includes(c.id)).map((c) => ({
    ...c,
    text: edits[c.id] ?? c.text,
    edited: c.id in edits,
  }))
}

function poolFor(includeCustom: boolean, custom: Challenge[], builtIns: Challenge[]) {
  const base = builtIns.map(({ id, text, category }) => ({ id, text, category }))
  return includeCustom ? [...base, ...custom] : base
}

export default function App() {
  // Challenges saved under a category that no longer exists (such as the old Reactions) move to Explore.
  const [custom, setCustom] = useState<Challenge[]>(() =>
    load<Challenge[]>('gb.custom', []).map((c) => ((CATEGORIES as string[]).includes(c.category) ? c : { ...c, category: 'Explore' })),
  )
  const [settings, setSettings] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...load<Partial<Settings>>('gb.settings', {}) }))
  const [edits, setEdits] = useState<Edits>(() => load('gb.builtinEdits', {}))
  const [hidden, setHidden] = useState<string[]>(() => load('gb.hidden', []))
  const builtIns = useMemo(() => effectiveBuiltIns(edits, hidden), [edits, hidden])
  const removedBuiltIns = DEFAULT_CHALLENGES.filter((c) => hidden.includes(c.id)).map((c) => ({ ...c, text: edits[c.id] ?? c.text }))
  const [card, setCard] = useState<Card>(() => {
    const saved = load<Card | null>('gb.card', null)
    if (saved) return saved
    const s = load('gb.settings', { size: 5 as Card['size'], freeCenter: true, includeCustom: true })
    return dealCard(newCode(), s.size, s.freeCenter, s.includeCustom, poolFor(s.includeCustom, load('gb.custom', []), effectiveBuiltIns(load('gb.builtinEdits', {}), load('gb.hidden', [])))) as Card
  })
  const [codeInput, setCodeInput] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loadingCode, setLoadingCode] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const mode = useMode()
  const theme = useMemo(() => makeTheme(mode), [mode])

  useEffect(() => save('gb.custom', custom), [custom])
  useEffect(() => save('gb.settings', settings), [settings])
  useEffect(() => save('gb.card', card), [card])
  useEffect(() => {
    if (!card.shared) share(card)
    // Only on first load: later cards are shared when they're dealt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => save('gb.builtinEdits', edits), [edits])
  useEffect(() => save('gb.hidden', hidden), [hidden])

  const game = useGame()
  const room = game.room
  const playing = Boolean(room)
  const [playerName, setPlayerName] = useState(() => load('gb.name', ''))
  useEffect(() => save('gb.name', playerName), [playerName])
  // A shared link like ?game=ABC123 fills in the code to join.
  const [invite] = useState(() => {
    const code = new URLSearchParams(location.search).get('game')?.toUpperCase() ?? ''
    return /^[A-Z0-9]{4,12}$/.test(code) ? code : ''
  })
  function clearInvite() {
    if (!location.search.includes('game=')) return
    const url = new URL(location.href)
    url.searchParams.delete('game')
    history.replaceState(null, '', url)
  }

  // The win condition in force: the live game's own (shared by everyone), or this player's setting when solo.
  const activeWin: WinMode = playing ? (game.card?.win ?? 'line') : settings.win
  const [winNote, setWinNote] = useState('')

  // Solo: celebrate every new bingo line (or the full card), including one re-made after unchecking
  // a square. Reloading a card that is already won does not replay it.
  const soloWins = playing ? 0 : winCount(card.size, card.marked, settings.win)
  // Switching the win rule or dealing a card resets the count without celebrating.
  const soloKey = `${card.code}|${settings.win}`
  const soloPrev = useRef({ key: soloKey, wins: soloWins })
  useEffect(() => {
    const prev = soloPrev.current
    if (prev.key === soloKey && soloWins > prev.wins) {
      fireConfetti()
      setWinNote(winNoteFor(settings.win, soloWins, 'You'))
    }
    soloPrev.current = { key: soloKey, wins: soloWins }
  }, [soloKey, soloWins, settings.win])

  // Live: every player sees confetti whenever anyone in the game makes a new bingo this round,
  // including one re-made after unchecking a square. Bingos that already existed when we joined
  // are remembered without celebrating them again.
  const celebrated = useRef<{ room: string | null; wins: Map<string, number> }>({ room: null, wins: new Map() })
  useEffect(() => {
    if (!playing || !game.card || game.status !== 'live') return
    const { round, size } = game.card
    const win = game.card.win ?? 'line'
    const lockout = Boolean(game.card.lockout)
    // Under lockout, "most squares" is won when nobody can catch up, which no single board shows.
    const countFor = (p: (typeof game.players)[number]) =>
      lockout && win === 'blackout' ? (p.firstBingoAt !== null ? 1 : 0) : winCount(size, p.marked, win)
    // Teammates share one board, so each side is celebrated once.
    const me = game.players.find((p) => p.isMe)
    const sides = game.players.filter((p, i, all) => all.findIndex((q) => q.side === p.side) === i)
    const now = sides.map((p) => ({ p, key: `${round}:${p.side}`, count: countFor(p) }))
    const seen = celebrated.current
    if (seen.room !== room) {
      celebrated.current = { room, wins: new Map(now.map((w) => [w.key, w.count])) }
      return
    }
    const fresh = now.filter((w) => w.count > (seen.wins.get(w.key) ?? 0))
    now.forEach((w) => seen.wins.set(w.key, w.count))
    if (!fresh.length) return
    fireConfetti(game.players.filter((p) => fresh.some((w) => w.p.side === p.side)).map((p) => p.color))
    setWinNote(fresh.map((w) => winNoteFor(win, w.count, sideLabel(w.p, me), lockout)).join(' '))
  }, [playing, room, game.card, game.status, game.players])

  const shown: Card | null = playing
    ? game.card && { code: game.card.code, size: game.card.size, freeCenter: game.card.freeCenter, includeCustom: false, cells: game.card.cells, marked: game.myMarks }
    : card
  const myPlayer = game.players.find((p) => p.isMe)
  // Other players' progress shows as dots: everyone not on my side, by their own marks.
  const rivals: Rival[] = playing
    ? game.players
        .filter((p) => p.side !== myPlayer?.side)
        .map((p) => ({ id: p.id, label: p.team ? `${p.name} (${teamName(p.team)})` : p.name, color: p.color, marked: p.ownMarked }))
    : []
  const activeLockout = playing && Boolean(game.card?.lockout)
  const onTeam = Boolean(myPlayer?.team)
  // Who claimed each square (lockout), or which teammate finished it (teams), for the board to show.
  const claims: (Claim | null)[] | undefined =
    playing && (activeLockout || onTeam)
      ? game.claims.map((c) =>
          c
            ? {
                label: c.player.isMe ? 'You' : c.player.team && !c.mine ? `${c.player.name} (${teamName(c.player.team)})` : c.player.name,
                color: c.player.color,
                isMe: c.mine,
                byTeammate: c.mine && !c.player.isMe,
              }
            : null,
        )
      : undefined
  const [myColor, setMyColor] = useState(() => load('gb.color', PLAYER_COLORS[0]))
  const [myTeam, setMyTeam] = useState<number | null>(() => load<number | null>('gb.team', null))
  useEffect(() => save('gb.color', myColor), [myColor])
  useEffect(() => save('gb.team', myTeam), [myTeam])
  const profile = () => ({ name: playerName.trim(), color: myColor, team: myTeam })
  /** Changes colour or team, in the game when playing, and remembers it for the next game. */
  function changeProfile(change: { color?: string; team?: number | null }) {
    if (change.color !== undefined) setMyColor(change.color)
    if (change.team !== undefined) setMyTeam(change.team)
    if (playing) game.setProfile(change)
  }

  async function startGame() {
    const code = newCode()
    await game.create(code, profile(), { code: card.code, size: card.size, freeCenter: card.freeCenter, cells: card.cells, win: settings.win, lockout: settings.lockout })
    clearInvite()
  }

  async function joinGame(code: string) {
    await game.join(code, profile())
    clearInvite()
  }

  async function newRound() {
    const result = dealCard(newCode(), settings.size, settings.freeCenter, settings.includeCustom, poolFor(settings.includeCustom, custom, builtIns))
    if ('error' in result) {
      setError(result.error)
      return
    }
    await game.newRound({ code: result.code, size: result.size, freeCenter: result.freeCenter, cells: result.cells, win: settings.win, lockout: settings.lockout })
  }

  function applyCard(next: Card) {
    const previous = card
    setError('')
    setCard(next)
    if (previous.marked.some((m, i) => m && previous.cells[i].id !== 'free')) {
      setToast({ text: `New card ${next.code}. Your old card's progress was cleared.`, undo: () => setCard(previous) })
    }
  }

  /** Saves a card online so its code loads the exact same squares for anyone. */
  function share(next: Card) {
    saveSharedCard(next).then((ok) => ok && setCard((c) => (c.code === next.code ? { ...c, shared: true } : c)))
  }

  function deal(code: string) {
    const result = dealCard(code, settings.size, settings.freeCenter, settings.includeCustom, poolFor(settings.includeCustom, custom, builtIns))
    if ('error' in result) {
      setError(result.error)
      return
    }
    setNotice('')
    applyCard(result)
    share(result)
  }

  async function loadCode(e: React.FormEvent) {
    e.preventDefault()
    const code = codeInput.trim().toUpperCase()
    if (!/^[A-Z0-9]{1,12}$/.test(code)) {
      setError('Card codes are letters and numbers, up to 12 characters.')
      return
    }
    setLoadingCode(true)
    const saved = await fetchSharedCard(code)
    setLoadingCode(false)
    setCodeInput('')
    if (saved) {
      const cells: Challenge[] = saved.cells.map((c) => ({
        id: String(c.id),
        text: String(c.text),
        category: (CATEGORIES as string[]).includes(c.category) ? (c.category as Category) : 'Explore',
        ...(c.custom ? { custom: true } : {}),
      }))
      setNotice(`Loaded card ${code} exactly as it was dealt.`)
      applyCard({ code, size: saved.size, freeCenter: saved.freeCenter, includeCustom: false, cells, marked: cells.map((c) => c.id === 'free'), shared: true })
      return
    }
    const result = dealCard(code, settings.size, settings.freeCenter, settings.includeCustom, poolFor(settings.includeCustom, custom, builtIns))
    if ('error' in result) {
      setError(result.error)
      return
    }
    setNotice(`Card ${code} isn't saved online, so it was dealt from your own challenge list and may not match your friend's.`)
    applyCard(result)
  }

  function toggle(i: number) {
    // The free space always stays checked.
    setCard((c) => (c.cells[i]?.id === 'free' ? c : { ...c, marked: c.marked.map((m, j) => (j === i ? !m : m)) }))
  }

  function clearMarks() {
    const previous = card
    setCard((c) => ({ ...c, marked: c.cells.map((cell) => cell.id === 'free') }))
    setToast({ text: 'Marks cleared.', undo: () => setCard(previous) })
  }

  function addChallenge(text: string, category: Category) {
    setCustom((list) => [...list, { id: `custom-${Date.now().toString(36)}`, text, category, custom: true }])
  }

  function updateChallenge(id: string, text: string) {
    setCustom((list) => list.map((c) => (c.id === id ? { ...c, text } : c)))
  }

  function deleteChallenge(id: string) {
    const previous = custom
    const removed = custom.find((c) => c.id === id)
    setCustom((list) => list.filter((c) => c.id !== id))
    setToast({ text: `Deleted “${removed?.text ?? ''}”.`, undo: () => setCustom(previous) })
  }

  function editBuiltIn(id: string, text: string) {
    const original = DEFAULT_CHALLENGES.find((c) => c.id === id)?.text
    setEdits(({ [id]: _old, ...rest }) => (text === original ? rest : { ...rest, [id]: text }))
  }

  function removeBuiltIn(id: string) {
    const previous = hidden
    const text = builtIns.find((c) => c.id === id)?.text ?? ''
    setHidden((h) => [...h, id])
    setToast({ text: `Removed \u201c${text}\u201d.`, undo: () => setHidden(previous) })
  }

  function resetBuiltIns() {
    const prevEdits = edits
    const prevHidden = hidden
    setEdits({})
    setHidden([])
    setToast({
      text: 'Built-in challenges restored.',
      undo: () => {
        setEdits(prevEdits)
        setHidden(prevHidden)
      },
    })
  }

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }))

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        component="header"
        sx={{
          background: `linear-gradient(180deg, ${theme.palette.primary.main}, ${theme.palette.background.default})`,
          color: '#fff',
          px: 'max(5vw, 16px)',
          pt: { xs: 3, sm: 5 },
          pb: { xs: 8, sm: 12 },
        }}
      >
        <Typography
          sx={{
            mb: 1,
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            opacity: 0.85,
          }}
        >
          Created by Megumin
        </Typography>
        <Typography variant="h1">Teyvat Bingo</Typography>
        <Typography sx={{ mt: 1, opacity: 0.92, maxWidth: '70ch' }}>
          Free-to-play challenges for your next session. Tap a square when you finish it.
        </Typography>
      </Box>

      <Box
        component="main"
        sx={{
          maxWidth: 1240,
          mx: 'auto',
          mt: { xs: -6, sm: -9 },
          px: 'max(5vw, 16px)',
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 300px' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        {shown ? (
          <BingoBoard
            card={shown}
            win={activeWin}
            onToggle={playing ? game.toggle : toggle}
            rivals={rivals}
            claims={claims}
            lockout={activeLockout}
            won={activeLockout ? game.winnerSide !== null && game.winnerSide === myPlayer?.side : undefined}
          />
        ) : (
          <Paper sx={{ p: 4, borderRadius: '20px', textAlign: 'center' }}>
            <Typography sx={{ mb: 2 }}>Loading game {room}…</Typography>
            <LinearProgress />
          </Paper>
        )}

        <Paper component="aside" aria-label="Card options" sx={{ p: 2.25, borderRadius: '20px', boxShadow: '0 18px 40px -20px rgb(10 30 60 / .45)' }}>
          <Stack spacing={2}>
            {playing && room ? (
              <GamePanel
                room={room}
                status={game.status}
                error={game.error}
                card={game.card}
                players={game.players}
                win={activeWin}
                lockout={activeLockout}
                winnerSide={game.winnerSide}
                onProfile={changeProfile}
                onNewRound={newRound}
                onLeave={() => void game.leave()}
              />
            ) : (
              <>
            <Button variant="contained" size="large" onClick={() => deal(newCode())} sx={{ py: 1.5, fontSize: 17 }}>
              Deal a new card
            </Button>

              </>
            )}
            <Box>
              <Typography id="size-label" sx={{ fontWeight: 700, mb: 1 }}>Card size</Typography>
              <ToggleButtonGroup
                exclusive
                fullWidth
                color="primary"
                aria-labelledby="size-label"
                value={settings.size}
                onChange={(_, v: Card['size'] | null) => v && update({ size: v })}
              >
                {SIZES.map((n) => (
                  <ToggleButton key={n} value={n} sx={{ fontWeight: 700 }}>
                    {n}×{n}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>

            <Box>
              <Typography id="win-label" sx={{ fontWeight: 700, mb: 1 }}>To win</Typography>
              <ToggleButtonGroup
                exclusive
                fullWidth
                color="primary"
                aria-labelledby="win-label"
                value={settings.win}
                onChange={(_, v: WinMode | null) => v && update({ win: v })}
              >
                <ToggleButton value="line" sx={{ fontWeight: 700 }}>1 bingo</ToggleButton>
                <ToggleButton value="blackout" sx={{ fontWeight: 700 }}>
                  {settings.lockout ? 'Most squares' : `All ${settings.size * settings.size} squares`}
                </ToggleButton>
              </ToggleButtonGroup>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                {playing
                  ? 'Used for the next card you deal for everyone.'
                  : 'One full row, column or diagonal, or every square on the card. Live games use this for everyone.'}
              </Typography>
              <FormControlLabel
                sx={{ mt: 1 }}
                control={<Switch checked={settings.lockout} onChange={(e) => update({ lockout: e.target.checked })} />}
                label={<Typography sx={{ fontWeight: 700 }}>Lockout</Typography>}
              />
              <Typography variant="body2" color="text.secondary">
                Live games only. The first player to finish a square claims it and locks it for everyone else. The free space
                counts for everyone.
                {settings.lockout && settings.win === 'blackout' && ' Nobody can fill the card under lockout, so the most squares wins.'}
              </Typography>
            </Box>

            <Box>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={settings.freeCenter}
                    disabled={!hasCenter(settings.size)}
                    onChange={(e) => update({ freeCenter: e.target.checked })}
                  />
                }
                label={`Free center square${hasCenter(settings.size) ? '' : ' (odd sizes only)'}`}
              />
              <FormControlLabel
                control={<Checkbox checked={settings.includeCustom} onChange={(e) => update({ includeCustom: e.target.checked })} />}
                label={`Mix in my challenges (${custom.length})`}
              />
              <Typography variant="body2" color="text.secondary">Options apply to the next card you deal.</Typography>
            </Box>

            {!playing && (
              <>
            <Box component="form" onSubmit={loadCode}>
              <Typography sx={{ fontWeight: 700, mb: 1 }}>Play a friend's card</Typography>
              <Stack direction="row" spacing={1}>
                <TextField
                  size="small"
                  fullWidth
                  label="Card code"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  slotProps={{ htmlInput: { autoCapitalize: 'characters', style: { letterSpacing: '.06em' } } }}
                />
                <Button type="submit" variant="contained" disabled={loadingCode}>{loadingCode ? 'Loading…' : 'Load'}</Button>
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Enter a friend's card code to get the exact same card, including their own challenges.
              </Typography>
            </Box>
            {error && <Alert severity="error">{error}</Alert>}
            {notice && !error && <Alert severity={notice.startsWith('Loaded') ? 'success' : 'warning'} onClose={() => setNotice('')}>{notice}</Alert>}

            <Button variant="outlined" onClick={clearMarks}>Clear my marks</Button>
                <Divider />
                <Lobby name={playerName} onName={setPlayerName} color={myColor} team={myTeam} onProfile={changeProfile} invite={invite} onCreate={startGame} onJoin={joinGame} error={game.error} />
              </>
            )}
          </Stack>
        </Paper>
      </Box>

      <ChallengeManager
        custom={custom}
        builtIns={builtIns}
        removed={removedBuiltIns}
        onAdd={addChallenge}
        onUpdate={updateChallenge}
        onDelete={deleteChallenge}
        onEditBuiltIn={editBuiltIn}
        onRemoveBuiltIn={removeBuiltIn}
        onRestoreBuiltIn={(id) => setHidden((h) => h.filter((x) => x !== id))}
        onResetBuiltIns={resetBuiltIns}
      />

      <Typography component="footer" variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 5 }}>
        Fan-made and unofficial. Not affiliated with HoYoverse.
      </Typography>

      <Snackbar
        open={Boolean(winNote)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        autoHideDuration={5000}
        onClose={(_, reason) => reason !== 'clickaway' && setWinNote('')}
      >
        <Alert severity="success" variant="filled" icon={<span aria-hidden>🎉</span>} onClose={() => setWinNote('')} sx={{ fontWeight: 700, fontSize: 16 }}>
          {winNote}
        </Alert>
      </Snackbar>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={6000}
        onClose={(_, reason) => reason !== 'clickaway' && setToast(null)}
        message={toast?.text}
        action={
          <Button
            color="warning"
            size="small"
            onClick={() => {
              toast?.undo()
              setToast(null)
            }}
          >
            Undo
          </Button>
        }
      />
    </ThemeProvider>
  )
}
