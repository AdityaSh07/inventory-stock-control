import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { api } from '../../api/client'
import ConfirmDialog from '../../components/ConfirmDialog'
import SectionCard from '../../components/SectionCard'
import { useNotify } from '../../notify/NotifyContext'
import { formatQuantity } from '../../utils/format'
import { MOVEMENT_KINDS } from '../../utils/stockStatus'

const EMPTY = { locationId: '', toLocationId: '', quantity: '', direction: 'lost', reason: '', note: '' }

// Record a receipt, issue, transfer or (managers) adjustment. The choice of locations is limited
// to where the signed-in person may act: all of them for a manager, their assigned ones for staff
// (a staff transfer needs both ends assigned). The server checks all of this again, and also
// refuses anything that would take a location below zero.
export default function MovementForm({ item, stockRows, myLocations, isManager, onRecorded }) {
  const notify = useNotify()
  const [kind, setKind] = useState('receipt')
  const [values, setValues] = useState(EMPTY)
  const [confirming, setConfirming] = useState(false)
  const [submitted, setSubmitted] = useState(false) // show problems only after the first try

  const set = (field) => (event) => setValues((v) => ({ ...v, [field]: event.target.value }))
  const kinds = isManager ? ['receipt', 'issue', 'transfer', 'adjustment'] : ['receipt', 'issue', 'transfer']

  // With a single location there is nothing to choose.
  const locationId = values.locationId || (myLocations.length === 1 ? String(myLocations[0].id) : '')
  // choosing the destination as the source clears the destination
  const toLocationId = values.toLocationId !== locationId ? values.toLocationId : ''
  const onHandAt = (id) => stockRows.find((row) => String(row.location_id) === String(id))?.on_hand ?? 0
  const describe = (location) => `${location.name} (${location.code}) · ${formatQuantity(onHandAt(location.id), item.unit)}`
  const byId = (id) => myLocations.find((location) => String(location.id) === String(id))

  const quantity = Number(values.quantity)
  const takesStock = kind === 'issue' || kind === 'transfer' || (kind === 'adjustment' && values.direction === 'lost')
  const available = locationId ? onHandAt(locationId) : 0

  const problems = {
    location: !locationId && 'Choose a location',
    toLocation: kind === 'transfer' && !toLocationId && 'Choose where it goes',
    quantity:
      !Number.isInteger(quantity) || quantity <= 0
        ? 'A whole number above 0'
        : takesStock && locationId && quantity > available
          ? `Only ${formatQuantity(available, item.unit)} at ${byId(locationId)?.code}`
          : false,
    reason: kind === 'adjustment' && !values.reason.trim() && 'Say why the count changed',
  }
  const valid = !Object.values(problems).some(Boolean)
  const show = (field) => (submitted ? problems[field] || undefined : undefined)

  if (item.archived_at) {
    return (
      <SectionCard title="Record a movement">
        <Alert severity="info">This item is archived, so no stock can move. A manager can restore it first.</Alert>
      </SectionCard>
    )
  }
  if (myLocations.length === 0) {
    return (
      <SectionCard title="Record a movement">
        <Alert severity="info">
          You are not assigned to any location yet, so you cannot record movements. Ask a manager to give you access.
        </Alert>
      </SectionCard>
    )
  }

  const submit = (event) => {
    event.preventDefault()
    setSubmitted(true)
    if (valid) setConfirming(true)
  }

  const record = async () => {
    const signed = kind === 'adjustment' && values.direction === 'lost' ? -quantity : quantity
    await api(`/items/${item.id}/movements`, {
      method: 'POST',
      body: {
        kind,
        quantity: signed,
        location_id: Number(locationId),
        to_location_id: kind === 'transfer' ? Number(toLocationId) : null,
        reason: kind === 'adjustment' ? values.reason : null,
        note: values.note,
      },
    })
    notify(`${MOVEMENT_KINDS[kind].label} recorded`)
    setValues((v) => ({ ...EMPTY, locationId: v.locationId }))
    setSubmitted(false)
    onRecorded()
  }

  const from = byId(locationId)
  const to = byId(toLocationId)
  const amount = formatQuantity(quantity || 0, item.unit)
  const summary = {
    receipt: `Receive ${amount} of ${item.name} at ${from?.name}.`,
    issue: `Issue ${amount} of ${item.name} from ${from?.name}.`,
    transfer: `Move ${amount} of ${item.name} from ${from?.name} to ${to?.name}.`,
    adjustment: `${values.direction === 'found' ? 'Add' : 'Remove'} ${amount} of ${item.name} at ${from?.name}: ${values.reason.trim()}.`,
  }[kind]

  return (
    <SectionCard title="Record a movement" subtitle={MOVEMENT_KINDS[kind].help}>
      <Box component="form" onSubmit={submit} noValidate>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={kind}
          onChange={(_event, next) => next && setKind(next)}
          aria-label="Movement type"
          sx={{ mb: 2.5 }}
        >
          {kinds.map((k) => (
            <ToggleButton key={k} value={k}>
              {MOVEMENT_KINDS[k].label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        {kind === 'transfer' && myLocations.length < 2 && (
          <Alert severity="info" sx={{ mb: 2 }}>
            A transfer needs two locations you can act at, and you have one.
          </Alert>
        )}

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: kind === 'transfer' ? 6 : 8 }}>
            <TextField
              select
              fullWidth
              label={kind === 'transfer' ? 'From' : 'Location'}
              value={locationId}
              onChange={set('locationId')}
              error={Boolean(show('location'))}
              helperText={show('location') ?? (takesStock && locationId ? `Available: ${formatQuantity(available, item.unit)}` : ' ')}
            >
              {myLocations.map((location) => (
                <MenuItem key={location.id} value={String(location.id)}>
                  {describe(location)}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          {kind === 'transfer' && (
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                select
                fullWidth
                label="To"
                value={toLocationId}
                onChange={set('toLocationId')}
                error={Boolean(show('toLocation'))}
                helperText={show('toLocation') ?? ' '}
              >
                {myLocations
                  .filter((location) => String(location.id) !== locationId)
                  .map((location) => (
                    <MenuItem key={location.id} value={String(location.id)}>
                      {describe(location)}
                    </MenuItem>
                  ))}
              </TextField>
            </Grid>
          )}
          <Grid size={{ xs: 12, sm: kind === 'transfer' ? 6 : 4 }}>
            <TextField
              fullWidth
              label={`Quantity (${item.unit})`}
              type="number"
              value={values.quantity}
              onChange={set('quantity')}
              error={Boolean(show('quantity'))}
              helperText={show('quantity') ?? ' '}
              slotProps={{ htmlInput: { min: 1, step: 1 } }}
            />
          </Grid>
          {kind === 'adjustment' && (
            <Grid size={{ xs: 12, sm: 5 }}>
              <TextField select fullWidth label="Change" value={values.direction} onChange={set('direction')} helperText=" ">
                <MenuItem value="found">Found (+)</MenuItem>
                <MenuItem value="lost">Lost or damaged (−)</MenuItem>
              </TextField>
            </Grid>
          )}
          {kind === 'adjustment' && (
            <Grid size={{ xs: 12, sm: 7 }}>
              <TextField
                fullWidth
                label="Reason"
                placeholder="e.g. Count found 3 damaged"
                value={values.reason}
                onChange={set('reason')}
                error={Boolean(show('reason'))}
                helperText={show('reason') ?? 'Required for adjustments'}
                slotProps={{ htmlInput: { maxLength: 500 } }}
              />
            </Grid>
          )}
          <Grid size={12}>
            <TextField
              fullWidth
              label="Note (optional)"
              placeholder="e.g. Delivery note 4471, or the job it was used for"
              value={values.note}
              onChange={set('note')}
              multiline
              minRows={1}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
            />
          </Grid>
        </Grid>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 2, flexWrap: 'wrap' }}>
          <Typography variant="caption" color="text.secondary" sx={{ flexGrow: 1 }}>
            Movements are permanent. A mistake is corrected with a new movement.
          </Typography>
          <Button type="submit" variant="contained" disabled={kind === 'transfer' && myLocations.length < 2}>
            Record {MOVEMENT_KINDS[kind].label.toLowerCase()}
          </Button>
        </Box>
      </Box>

      <ConfirmDialog
        open={confirming}
        title={`Record this ${MOVEMENT_KINDS[kind].label.toLowerCase()}?`}
        confirmLabel="Record"
        onConfirm={record}
        onClose={() => setConfirming(false)}
      >
        <Typography>{summary}</Typography>
        {values.note.trim() && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Note: {values.note.trim()}
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          This cannot be edited or deleted later.
        </Typography>
      </ConfirmDialog>
    </SectionCard>
  )
}
