import { useState } from 'react'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import AddCircleOutline from '@mui/icons-material/AddCircleOutlineOutlined'
import ArchiveOutlined from '@mui/icons-material/ArchiveOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import StickyNote2Outlined from '@mui/icons-material/StickyNote2Outlined'
import UnarchiveOutlined from '@mui/icons-material/UnarchiveOutlined'
import { api } from '../../api/client'
import { useNotify } from '../../notify/NotifyContext'
import { formatDateTime, formatRelative } from '../../utils/format'

const FIELD_LABELS = {
  name: 'the name',
  description: 'the description',
  unit: 'the unit',
  reorder_level: 'the reorder level',
  category: 'the category',
}

const ICONS = {
  created: AddCircleOutline,
  field_changed: EditOutlined,
  note: StickyNote2Outlined,
  archived: ArchiveOutlined,
  restored: UnarchiveOutlined,
}

function Quote({ children }) {
  return (
    <Box
      sx={{
        mt: 0.75,
        px: 1.5,
        py: 1,
        borderRadius: 1.5,
        bgcolor: 'action.hover',
        typography: 'body2',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
      }}
    >
      {children}
    </Box>
  )
}

function describe(entry) {
  switch (entry.kind) {
    case 'created':
      return { text: 'created the item' }
    case 'archived':
      return { text: 'archived the item' }
    case 'restored':
      return { text: 'restored the item' }
    case 'note':
      return { text: 'added a note', quote: entry.body }
    case 'field_changed': {
      const label = FIELD_LABELS[entry.field] ?? entry.field
      if (entry.field === 'description') {
        return { text: `changed ${label}`, quote: entry.new_value || '(now empty)' }
      }
      return { text: `changed ${label} from “${entry.old_value}” to “${entry.new_value}”` }
    }
    default:
      return { text: entry.kind }
  }
}

// The item's own history (created, every field change with old and new value, notes, archive
// and restore), newest first, with a box to add a note. Rows can never be edited or deleted.
export default function ItemTimeline({ itemId, entries, onAdded }) {
  const notify = useNotify()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const addNote = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api(`/items/${itemId}/notes`, { method: 'POST', body: { body: note } })
      setNote('')
      notify('Note added')
      onAdded()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Box sx={{ px: 2.5, pb: 2.5 }}>
      <Box component="form" onSubmit={addNote} sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', mb: 3 }}>
        <TextField
          fullWidth
          size="small"
          multiline
          maxRows={6}
          label="Add a note"
          placeholder="e.g. Supplier changed, new lead time is two weeks"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={Boolean(error)}
          helperText={error ?? undefined}
          slotProps={{ htmlInput: { maxLength: 2000 } }}
        />
        <Button type="submit" variant="contained" loading={busy} disabled={!note.trim()} sx={{ flexShrink: 0, mt: 0.25 }}>
          Add note
        </Button>
      </Box>

      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {[...entries].reverse().map((entry, index, all) => {
          const Icon = ICONS[entry.kind] ?? EditOutlined
          const { text, quote } = describe(entry)
          return (
            <Box component="li" key={entry.id} sx={{ display: 'flex', gap: 1.5, position: 'relative', pb: 2.5 }}>
              {index < all.length - 1 && (
                <Box
                  aria-hidden
                  sx={{ position: 'absolute', left: 17, top: 40, bottom: 4, width: 2, bgcolor: 'divider' }}
                />
              )}
              <Avatar sx={{ width: 36, height: 36, bgcolor: 'action.hover', color: 'text.secondary' }}>
                <Icon fontSize="small" />
              </Avatar>
              <Box sx={{ minWidth: 0, flexGrow: 1, pt: 0.75 }}>
                <Typography variant="body2">
                  <strong>{entry.actor_name}</strong> {text}
                </Typography>
                <Tooltip title={formatDateTime(entry.created_at)} placement="bottom-start">
                  <Typography variant="caption" color="text.secondary">
                    {formatRelative(entry.created_at)}
                  </Typography>
                </Tooltip>
                {quote && <Quote>{quote}</Quote>}
              </Box>
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}
