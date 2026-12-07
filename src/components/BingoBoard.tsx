import { Box, ButtonBase, Chip, Paper, Stack, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { completedLines } from '../lib/card'
import { CATEGORY_COLORS } from '../theme'
import type { Card, WinMode } from '../types'

export interface Rival {
  id: string
  label: string
  color: string
  marked: boolean[]
}

interface Props {
  card: Card
  onToggle: (index: number) => void
  /** Other players in a multiplayer game; their marks show as small dots. */
  rivals?: Rival[]
  /** The win condition, which changes what the status chip counts. */
  win?: WinMode
}

export function BingoBoard({ card, onToggle, rivals = [], win = 'line' }: Props) {
  const lines = completedLines(card.size, card.marked)
  const inLine = new Set(lines.flat())
  const done = card.marked.filter(Boolean).length
  const total = card.cells.length
  const won = win === 'blackout' ? done === total : lines.length > 0
  const label =
    win === 'blackout'
      ? won ? 'Full card!' : `${total - done} to go`
      : lines.length === 0 ? 'No bingo yet' : lines.length === 1 ? 'Bingo!' : `${lines.length} bingos!`

  return (
    <Paper component="section" aria-label="Bingo card" sx={{ p: { xs: 1, sm: 2 }, borderRadius: '20px', boxShadow: '0 18px 40px -20px rgb(10 30 60 / .45)' }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', px: 0.5, pb: 1.5, rowGap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          Card <Box component="strong" sx={{ color: 'text.primary', letterSpacing: '.06em', fontSize: 16 }}>{card.code}</Box>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {done} of {total} done · {win === 'blackout' ? 'Fill the whole card' : 'Get 1 bingo'}
        </Typography>
        <Box sx={{ flex: 1 }} />
        <Chip
          aria-live="polite"
          label={label}
          color={won ? 'warning' : 'default'}
          variant={won ? 'filled' : 'outlined'}
          sx={{ fontWeight: 700 }}
        />
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${card.size}, minmax(0, 1fr))`, gridAutoRows: '1fr', gap: { xs: 0.5, sm: 1 } }}>
        {card.cells.map((cell, i) => {
          const marked = card.marked[i]
          const free = cell.id === 'free'
          const color = CATEGORY_COLORS[cell.category]
          return (
            <ButtonBase
              key={`${cell.id}-${i}`}
              aria-pressed={marked}
              aria-disabled={free || undefined}
              title={free ? 'Free space: always checked' : undefined}
              onClick={() => !free && onToggle(i)}
              focusRipple
              sx={(t) => ({
                position: 'relative',
                flexDirection: 'column',
                gap: 0.5,
                minHeight: { xs: 72, sm: card.size === 3 ? 140 : 110 },
                p: { xs: '8px 3px 4px', sm: 1.25 },
                borderRadius: { xs: '9px', sm: '14px' },
                border: '2px solid',
                borderColor: inLine.has(i) ? 'warning.main' : marked ? 'secondary.main' : 'divider',
                boxShadow: inLine.has(i) ? `inset 0 0 0 2px ${t.palette.warning.main}` : 'none',
                bgcolor: free ? 'primary.main' : marked ? 'secondary.main' : alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.08 : 0.06),
                color: free || marked ? '#fff' : 'text.primary',
                overflow: 'hidden',
                textAlign: 'center',
                transition: 'transform .15s',
                cursor: free ? 'default' : 'pointer',
                '&:hover': { transform: free ? 'none' : 'translateY(-2px)' },
                '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover': { transform: 'none' } },
                '&::before': { content: '""', position: 'absolute', inset: '0 0 auto', height: 5, bgcolor: color },
              })}
            >
              <Typography
                component="span"
                sx={{ display: { xs: 'none', sm: 'block' }, fontSize: 11, fontWeight: 700, color: marked || free ? 'rgb(255 255 255 / .85)' : color }}
              >
                {cell.custom ? 'Yours' : cell.category}
              </Typography>
              <Typography
                component="span"
                sx={{ fontSize: { xs: 11, sm: card.size === 3 ? 17 : 14 }, lineHeight: 1.25, fontWeight: 500, hyphens: 'auto' }}
              >
                {cell.text}
              </Typography>
              {rivals.some((r) => r.marked[i]) && !free && (
                <Stack direction="row" spacing={0.25} sx={{ position: 'absolute', left: 5, bottom: 4 }}>
                  {rivals
                    .filter((r) => r.marked[i])
                    .map((r) => (
                      <Box
                        key={r.id}
                        component="span"
                        title={`${r.label} finished this`}
                        sx={{ width: { xs: 9, sm: 12 }, height: { xs: 9, sm: 12 }, borderRadius: '50%', bgcolor: r.color, border: '2px solid #fff' }}
                      />
                    ))}
                </Stack>
              )}
              {marked && (
                <Box component="span" aria-hidden sx={{ position: 'absolute', right: 6, bottom: 2, opacity: 0.6, fontSize: { xs: 14, sm: 20 } }}>
                  ✓
                </Box>
              )}
            </ButtonBase>
          )
        })}
      </Box>
    </Paper>
  )
}
