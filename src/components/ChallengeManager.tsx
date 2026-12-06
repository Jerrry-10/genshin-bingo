import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, List, ListItem,
  MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material'
import { useMemo, useState } from 'react'
import { CATEGORY_COLORS } from '../theme'
import { CATEGORIES, type Category, type Challenge } from '../types'

export interface BuiltInChallenge extends Challenge {
  edited: boolean
}

interface Props {
  custom: Challenge[]
  builtIns: BuiltInChallenge[]
  removed: Challenge[]
  onAdd: (text: string, category: Category) => void
  onUpdate: (id: string, text: string) => void
  onDelete: (id: string) => void
  onEditBuiltIn: (id: string, text: string) => void
  onRemoveBuiltIn: (id: string) => void
  onRestoreBuiltIn: (id: string) => void
  onResetBuiltIns: () => void
}

const Dot = ({ category }: { category: Category }) => (
  <Box component="span" aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', flex: 'none', bgcolor: CATEGORY_COLORS[category] }} />
)

interface RowProps {
  challenge: Challenge
  editing: boolean
  note?: string
  removeLabel: string
  onStartEdit: () => void
  onSave: (text: string) => void
  onCancel: () => void
  onRemove: () => void
}

/** One challenge with inline editing. Enter or leaving the field saves; Escape cancels. */
function Row({ challenge, editing, note, removeLabel, onStartEdit, onSave, onCancel, onRemove }: RowProps) {
  const [draft, setDraft] = useState(challenge.text)
  return (
    <Paper component={ListItem} sx={{ gap: 1.5, py: 0.75, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
      <Dot category={challenge.category} />
      {editing ? (
        <TextField
          autoFocus
          size="small"
          fullWidth
          value={draft}
          slotProps={{ htmlInput: { maxLength: 80, 'aria-label': 'Edit challenge' } }}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSave(draft)
            if (e.key === 'Escape') onCancel()
          }}
          onBlur={() => onSave(draft)}
          sx={{ flex: 1, minWidth: 180 }}
        />
      ) : (
        <Typography sx={{ flex: 1, minWidth: 140 }}>{challenge.text}</Typography>
      )}
      {note && <Chip size="small" label={note} variant="outlined" />}
      <Stack direction="row" spacing={1} sx={{ ml: 'auto' }}>
        <Button variant="outlined" size="small" onClick={() => { setDraft(challenge.text); onStartEdit() }}>Edit</Button>
        <Button variant="outlined" color="error" size="small" onClick={onRemove}>{removeLabel}</Button>
      </Stack>
    </Paper>
  )
}

export function ChallengeManager(props: Props) {
  const { custom, builtIns, removed, onAdd, onUpdate, onDelete, onEditBuiltIn, onRemoveBuiltIn, onRestoreBuiltIn, onResetBuiltIns } = props
  const [text, setText] = useState('')
  const [category, setCategory] = useState<Category>('Explore')
  const [editing, setEditing] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const trimmed = text.trim()
  const exists = (t: string, exceptId?: string) =>
    [...builtIns, ...custom].some((c) => c.id !== exceptId && c.text.toLowerCase() === t.toLowerCase())
  const duplicate = Boolean(trimmed) && exists(trimmed)

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return builtIns.filter((c) => !q || c.text.toLowerCase().includes(q))
  }, [query, builtIns])
  const editedCount = builtIns.filter((c) => c.edited).length

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!trimmed || duplicate) return
    onAdd(trimmed, category)
    setText('')
  }

  function save(id: string, draft: string, apply: (id: string, t: string) => void) {
    const t = draft.trim()
    if (t && !exists(t, id)) apply(id, t)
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
          error={duplicate}
          helperText={duplicate ? 'That challenge is already in the list.' : ' '}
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
        <List data-list="mine" sx={{ maxWidth: 760, display: 'grid', gap: 1 }}>
          {custom.map((c) => (
            <Row
              key={c.id}
              challenge={c}
              editing={editing === c.id}
              removeLabel="Delete"
              onStartEdit={() => setEditing(c.id)}
              onSave={(t) => save(c.id, t, onUpdate)}
              onCancel={() => setEditing(null)}
              onRemove={() => onDelete(c.id)}
            />
          ))}
        </List>
      )}

      <Accordion disableGutters sx={{ mt: 2, borderRadius: '14px', '&::before': { display: 'none' } }}>
        <AccordionSummary expandIcon={<span aria-hidden>▾</span>}>
          <Typography sx={{ fontWeight: 700 }}>
            Built-in challenges ({builtIns.length})
            {(editedCount > 0 || removed.length > 0) && (
              <Typography component="span" color="text.secondary" sx={{ fontWeight: 400, ml: 1 }}>
                {[editedCount && `${editedCount} edited`, removed.length && `${removed.length} removed`].filter(Boolean).join(', ')}
              </Typography>
            )}
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Edit or remove any built-in challenge. Changes are saved in this browser and apply to the next card you deal.
          </Typography>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
            <TextField type="search" size="small" label="Search" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ width: '100%', maxWidth: 360 }} />
            {(editedCount > 0 || removed.length > 0) && (
              <Button variant="text" onClick={onResetBuiltIns}>Restore all built-in challenges</Button>
            )}
          </Stack>
          {CATEGORIES.map((cat) => {
            const items = shown.filter((c) => c.category === cat)
            if (!items.length) return null
            return (
              <Box key={cat} sx={{ mt: 2 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Dot category={cat} />
                  <Typography sx={{ fontWeight: 700 }}>{cat}</Typography>
                </Stack>
                <List data-list="builtin" sx={{ display: 'grid', gap: 0.75, maxWidth: 760 }}>
                  {items.map((c) => (
                    <Row
                      key={c.id}
                      challenge={c}
                      editing={editing === c.id}
                      note={c.edited ? 'Edited' : undefined}
                      removeLabel="Remove"
                      onStartEdit={() => setEditing(c.id)}
                      onSave={(t) => save(c.id, t, onEditBuiltIn)}
                      onCancel={() => setEditing(null)}
                      onRemove={() => onRemoveBuiltIn(c.id)}
                    />
                  ))}
                </List>
              </Box>
            )
          })}
          {shown.length === 0 && <Alert severity="info" sx={{ mt: 2 }}>Nothing matches that search.</Alert>}

          {removed.length > 0 && (
            <Box sx={{ mt: 3 }}>
              <Typography sx={{ fontWeight: 700 }}>Removed ({removed.length})</Typography>
              <List data-list="removed" sx={{ display: 'grid', gap: 0.75, maxWidth: 760 }}>
                {removed.map((c) => (
                  <Paper key={c.id} component={ListItem} sx={{ gap: 1.5, py: 0.75, opacity: 0.8 }}>
                    <Dot category={c.category} />
                    <Typography sx={{ flex: 1, textDecoration: 'line-through' }} color="text.secondary">{c.text}</Typography>
                    <Button size="small" variant="outlined" onClick={() => onRestoreBuiltIn(c.id)}>Restore</Button>
                  </Paper>
                ))}
              </List>
            </Box>
          )}
        </AccordionDetails>
      </Accordion>
    </Box>
  )
}
