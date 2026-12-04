import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, List, ListItem,
  MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material'
import { useMemo, useState } from 'react'
import { DEFAULT_CHALLENGES } from '../data/challenges'
import { CATEGORY_COLORS } from '../theme'
import { CATEGORIES, type Category, type Challenge } from '../types'

interface Props {
  custom: Challenge[]
  onAdd: (text: string, category: Category) => void
  onUpdate: (id: string, text: string) => void
  onDelete: (id: string) => void
}

const Dot = ({ category }: { category: Category }) => (
  <Box component="span" aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', flex: 'none', bgcolor: CATEGORY_COLORS[category] }} />
)

export function ChallengeManager({ custom, onAdd, onUpdate, onDelete }: Props) {
  const [text, setText] = useState('')
  const [category, setCategory] = useState<Category>('Explore')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')

  const trimmed = text.trim()
  const duplicate = [...DEFAULT_CHALLENGES, ...custom].some((c) => c.text.toLowerCase() === trimmed.toLowerCase())

  const builtIn = useMemo(() => {
    const q = query.trim().toLowerCase()
    return DEFAULT_CHALLENGES.filter((c) => !q || c.text.toLowerCase().includes(q))
  }, [query])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!trimmed || duplicate) return
    onAdd(trimmed, category)
    setText('')
  }

  function saveEdit(id: string) {
    const t = draft.trim()
    if (t) onUpdate(id, t)
    setEditing(null)
  }

  return (
    <Box component="section" aria-labelledby="mine-title" sx={{ maxWidth: 1240, mx: 'auto', mt: 4, px: 'max(5vw, 16px)' }}>
      <Typography id="mine-title" variant="h2">Your challenges</Typography>
      <Typography color="text.secondary" sx={{ mt: 0.5 }}>
        Add anything you can finish in game without wishes or spending, and that you can do again even at 100% exploration. They're saved in this browser.
      </Typography>

      <Box component="form" onSubmit={submit} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'minmax(0,1fr) 170px auto' }, gap: 1, mt: 2, maxWidth: 760 }}>
        <TextField
          label="Challenge"
          placeholder="e.g. Glide off the top of Liyue Harbor"
          value={text}
          onChange={(e) => setText(e.target.value)}
          slotProps={{ htmlInput: { maxLength: 80 }, inputLabel: { shrink: true } }}
          error={Boolean(duplicate && trimmed)}
          helperText={duplicate && trimmed ? 'That challenge is already in the list.' : ' '}
          sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}
        />
        <TextField select label="Category" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          {CATEGORIES.map((c) => (
            <MenuItem key={c} value={c}>{c}</MenuItem>
          ))}
        </TextField>
        <Button type="submit" variant="contained" size="large" disabled={!trimmed || duplicate} sx={{ height: 56 }}>
          Add
        </Button>
      </Box>

      {custom.length === 0 ? (
        <Typography color="text.secondary" sx={{ fontStyle: 'italic', my: 2 }}>
          No challenges of your own yet. Add one above and it can show up on your next card.
        </Typography>
      ) : (
        <List sx={{ maxWidth: 760, display: 'grid', gap: 1 }}>
          {custom.map((c) => (
            <Paper key={c.id} component={ListItem} sx={{ gap: 1.5, py: 0.75 }}>
              <Dot category={c.category} />
              {editing === c.id ? (
                <TextField
                  autoFocus
                  size="small"
                  fullWidth
                  aria-label="Edit challenge"
                  value={draft}
                  slotProps={{ htmlInput: { maxLength: 80 } }}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveEdit(c.id)
                    if (e.key === 'Escape') setEditing(null)
                  }}
                  onBlur={() => saveEdit(c.id)}
                />
              ) : (
                <Typography sx={{ flex: 1 }}>{c.text}</Typography>
              )}
              <Stack direction="row" spacing={1}>
                <Button variant="outlined" size="small" onClick={() => { setEditing(c.id); setDraft(c.text) }}>Edit</Button>
                <Button variant="outlined" color="error" size="small" onClick={() => onDelete(c.id)}>Delete</Button>
              </Stack>
            </Paper>
          ))}
        </List>
      )}

      <Accordion disableGutters sx={{ mt: 2, borderRadius: '14px', '&::before': { display: 'none' } }}>
        <AccordionSummary expandIcon={<span aria-hidden>▾</span>}>
          <Typography sx={{ fontWeight: 700 }}>Built-in challenges ({DEFAULT_CHALLENGES.length})</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <TextField type="search" size="small" label="Search" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ mb: 1, width: '100%', maxWidth: 360 }} />
          {CATEGORIES.map((cat) => {
            const items = builtIn.filter((c) => c.category === cat)
            if (!items.length) return null
            return (
              <Box key={cat} sx={{ mt: 2 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Dot category={cat} />
                  <Typography sx={{ fontWeight: 700 }}>{cat}</Typography>
                </Stack>
                <Box component="ul" sx={{ m: 0, pl: 2.5, columns: '2 260px', color: 'text.secondary' }}>
                  {items.map((c) => (
                    <li key={c.id}>{c.text}</li>
                  ))}
                </Box>
              </Box>
            )
          })}
          {builtIn.length === 0 && <Alert severity="info">Nothing matches that search.</Alert>}
        </AccordionDetails>
      </Accordion>
    </Box>
  )
}
