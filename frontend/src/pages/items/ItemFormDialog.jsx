import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import { api } from '../../api/client'

const SKU_PATTERN = /^[A-Z0-9._-]+$/ // same rule as the server

const EDITABLE = ['name', 'description', 'unit', 'reorder_level', 'category_id']

function initialValues(item) {
  return {
    sku: item?.sku ?? '',
    name: item?.name ?? '',
    description: item?.description ?? '',
    unit: item?.unit ?? '',
    reorder_level: item ? String(item.reorder_level) : '',
    category_id: item ? String(item.category_id) : '',
  }
}

// The form lives in its own component so it starts fresh each time the dialog opens
// (the dialog removes its content when closed).
function ItemForm({ item, categories, onClose, onSaved }) {
  const editing = Boolean(item)
  const [values, setValues] = useState(() => initialValues(item))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const set = (field) => (event) => {
    const value = field === 'sku' ? event.target.value.toUpperCase() : event.target.value
    setValues((v) => ({ ...v, [field]: value }))
  }

  const skuProblem = values.sku && !SKU_PATTERN.test(values.sku.trim())
  const reorder = Number(values.reorder_level)
  const reorderProblem = values.reorder_level !== '' && (!Number.isInteger(reorder) || reorder < 0)

  const submit = async (event) => {
    event.preventDefault()
    if (skuProblem || reorderProblem) return
    const body = {
      name: values.name,
      description: values.description,
      unit: values.unit,
      reorder_level: reorder,
      category_id: Number(values.category_id),
    }
    setBusy(true)
    setError(null)
    try {
      let saved
      if (editing) {
        // send only what changed; the server writes one timeline row per changed field
        const changes = Object.fromEntries(EDITABLE.filter((f) => body[f] !== item[f]).map((f) => [f, body[f]]))
        saved = Object.keys(changes).length
          ? await api(`/items/${item.id}`, { method: 'PATCH', body: changes })
          : item
      } else {
        saved = await api('/items', { method: 'POST', body: { ...body, sku: values.sku } })
      }
      onSaved(saved)
      onClose()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <DialogTitle>{editing ? `Edit ${item.name}` : 'New item'}</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ pt: 1 }}>
          <Grid size={{ xs: 12, sm: 5 }}>
            <TextField
              label="SKU"
              value={values.sku}
              onChange={set('sku')}
              required={!editing}
              disabled={editing}
              fullWidth
              autoFocus={!editing}
              error={Boolean(skuProblem)}
              helperText={
                editing
                  ? 'The SKU cannot change'
                  : skuProblem
                    ? 'Only letters, digits, dot, dash and underscore'
                    : 'Unique code, e.g. GLV-NIT-M'
              }
              slotProps={{ htmlInput: { maxLength: 50 } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 7 }}>
            <TextField
              label="Name"
              value={values.name}
              onChange={set('name')}
              required
              fullWidth
              autoFocus={editing}
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              label="Category"
              value={values.category_id}
              onChange={set('category_id')}
              required
              fullWidth
              helperText={categories.length === 0 ? 'Add a category first (Manage › Categories)' : ' '}
            >
              {categories.map((category) => (
                <MenuItem key={category.id} value={String(category.id)}>
                  {category.name}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField
              label="Unit"
              value={values.unit}
              onChange={set('unit')}
              required
              fullWidth
              helperText="pcs, box, kg…"
              slotProps={{ htmlInput: { maxLength: 20 } }}
            />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField
              label="Reorder level"
              type="number"
              value={values.reorder_level}
              onChange={set('reorder_level')}
              required
              fullWidth
              error={reorderProblem}
              helperText={reorderProblem ? 'A whole number, 0 or more' : 'Alert at or below'}
              slotProps={{ htmlInput: { min: 0, step: 1 } }}
            />
          </Grid>
          <Grid size={12}>
            <TextField
              label="Description"
              value={values.description}
              onChange={set('description')}
              fullWidth
              multiline
              minRows={2}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
            />
          </Grid>
        </Grid>
        {editing && Number(values.reorder_level) !== item.reorder_level && (
          <Alert severity="info" sx={{ mt: 2 }}>
            Changing the reorder level can raise or clear this item&apos;s low-stock alert.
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
        <Button type="submit" variant="contained" loading={busy}>
          {editing ? 'Save changes' : 'Create item'}
        </Button>
      </DialogActions>
    </form>
  )
}

// Create an item (item = null) or edit one. Managers only; the server checks this too.
export default function ItemFormDialog({ open, item = null, categories, onClose, onSaved }) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <ItemForm item={item} categories={categories} onClose={onClose} onSaved={onSaved} />
    </Dialog>
  )
}
