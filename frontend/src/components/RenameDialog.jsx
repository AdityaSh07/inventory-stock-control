import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import TextField from '@mui/material/TextField'

function RenameForm({ title, initial, maxLength, note, onSave, onClose }) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    if (name.trim() === initial) {
      onClose()
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave(name)
      onClose()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <TextField
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          fullWidth
          autoFocus
          sx={{ mt: 1 }}
          slotProps={{ htmlInput: { maxLength } }}
        />
        {note && (
          <Alert severity="info" sx={{ mt: 2 }}>
            {note}
          </Alert>
        )}
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy} color="inherit">
          Cancel
        </Button>
        <Button type="submit" variant="contained" loading={busy} disabled={!name.trim()}>
          Save
        </Button>
      </DialogActions>
    </form>
  )
}

// Change a name. onSave(newName) may be async; its error is shown in the dialog.
export default function RenameDialog({ open, onClose, ...props }) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <RenameForm onClose={onClose} {...props} />
    </Dialog>
  )
}
