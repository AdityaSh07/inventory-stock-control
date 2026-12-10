import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormGroup from '@mui/material/FormGroup'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import KeyOutlined from '@mui/icons-material/KeyOutlined'
import { api } from '../../api/client'
import CenteredSpinner from '../../components/CenteredSpinner'
import LoadError from '../../components/LoadError'
import { useApiData } from '../../hooks/useApiData'
import { useNotify } from '../../notify/NotifyContext'
import { initials } from '../../utils/format'

// Tick the locations a staff member may act at. Saving sends one request per change
// (PUT to assign, DELETE to remove).
function AccessForm({ person, allLocations, assigned, onClose, onSaved }) {
  const [chosen, setChosen] = useState(() => new Set(assigned.map((l) => l.id)))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const toggle = (id) =>
    setChosen((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const save = async () => {
    const before = new Set(assigned.map((l) => l.id))
    const add = [...chosen].filter((id) => !before.has(id))
    const remove = [...before].filter((id) => !chosen.has(id))
    setBusy(true)
    setError(null)
    try {
      for (const id of add) await api(`/users/${person.id}/locations/${id}`, { method: 'PUT' })
      for (const id of remove) await api(`/users/${person.id}/locations/${id}`, { method: 'DELETE' })
      onSaved(add.length + remove.length)
      onClose()
    } catch (e) {
      setError(e.message)
      onSaved(0) // some changes may have been saved: show the current state
      setBusy(false)
    }
  }

  return (
    <>
      <DialogTitle>Locations for {person.full_name}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Staff can record movements and import receipts only at the locations ticked here. A transfer needs both ends.
        </Typography>
        <FormGroup>
          {allLocations.map((location) => (
            <FormControlLabel
              key={location.id}
              control={<Checkbox checked={chosen.has(location.id)} onChange={() => toggle(location.id)} />}
              label={`${location.name} (${location.code})`}
            />
          ))}
        </FormGroup>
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
        <Button variant="contained" onClick={save} loading={busy}>
          Save
        </Button>
      </DialogActions>
    </>
  )
}

function PersonRow({ person, allLocations }) {
  const notify = useNotify()
  const isStaff = person.role === 'staff'
  // managers act everywhere, so only staff assignments are loaded
  const assigned = useApiData(isStaff ? `/users/${person.id}/locations` : null)
  const [editing, setEditing] = useState(false)

  return (
    <TableRow hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
      <TableCell sx={{ pl: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Avatar sx={{ width: 34, height: 34, fontSize: 14, bgcolor: 'action.selected', color: 'text.primary' }}>
            {initials(person.full_name)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {person.full_name}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {person.email}
            </Typography>
          </Box>
        </Box>
      </TableCell>
      <TableCell>
        <Chip label={isStaff ? 'Staff' : 'Manager'} size="small" variant={isStaff ? 'outlined' : 'filled'} />
      </TableCell>
      <TableCell>
        <Chip
          label={person.is_active ? 'Active' : 'Deactivated'}
          size="small"
          color={person.is_active ? 'success' : 'default'}
          variant="outlined"
        />
      </TableCell>
      <TableCell>
        {!isStaff ? (
          <Typography variant="body2" color="text.secondary">
            All locations
          </Typography>
        ) : assigned.error ? (
          <Typography variant="body2" color="error">
            Could not load
          </Typography>
        ) : !assigned.data ? (
          '…'
        ) : assigned.data.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            None yet: cannot record movements
          </Typography>
        ) : (
          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
            {assigned.data.map((location) => (
              <Chip key={location.id} label={location.code} size="small" sx={{ fontFamily: 'monospace' }} />
            ))}
          </Box>
        )}
      </TableCell>
      <TableCell align="right" sx={{ pr: 2.5 }}>
        {isStaff && person.is_active && (
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<KeyOutlined />}
            disabled={!assigned.data}
            onClick={() => setEditing(true)}
          >
            Locations
          </Button>
        )}
      </TableCell>
      {isStaff && (
        <Dialog open={editing} onClose={() => setEditing(false)} maxWidth="xs" fullWidth>
          <AccessForm
            person={person}
            allLocations={allLocations}
            assigned={assigned.data ?? []}
            onClose={() => setEditing(false)}
            onSaved={(changes) => {
              if (changes) notify(`Access updated for ${person.full_name}`)
              assigned.reload()
            }}
          />
        </Dialog>
      )}
    </TableRow>
  )
}

export default function StaffPage() {
  const users = useApiData('/users')
  const locations = useApiData('/locations')
  const [role, setRole] = useState('all')

  if (users.error && !users.data) return <LoadError error={users.error} onRetry={users.reload} />
  if (locations.error && !locations.data) return <LoadError error={locations.error} onRetry={locations.reload} />
  if (!users.data || !locations.data) return <CenteredSpinner />

  const rows = users.data
    .filter((person) => role === 'all' || person.role === role)
    .sort((a, b) => a.role.localeCompare(b.role) * -1 || a.full_name.localeCompare(b.full_name))

  return (
    <Box sx={{ display: 'grid', gap: 3 }}>
      <Alert severity="info" variant="outlined" sx={{ bgcolor: 'background.paper' }}>
        People create their own account on the sign-in page (Create account). Every new account is staff with no locations,
        so it cannot change stock until you give it locations here. Managers can act at every location.
      </Alert>
      <Card>
        <Box sx={{ p: 2.5, pb: 1.5 }}>
          <ToggleButtonGroup size="small" exclusive value={role} onChange={(_e, next) => next && setRole(next)} aria-label="Show">
            <ToggleButton value="all">Everyone ({users.data.length})</ToggleButton>
            <ToggleButton value="staff">Staff</ToggleButton>
            <ToggleButton value="manager">Managers</ToggleButton>
          </ToggleButtonGroup>
        </Box>
        <TableContainer>
          <Table sx={{ minWidth: 760 }} aria-label="People">
            <TableHead>
              <TableRow>
                <TableCell sx={{ pl: 2.5 }}>Person</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Locations</TableCell>
                <TableCell align="right" sx={{ pr: 2.5 }}>
                  Access
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((person) => (
                <PersonRow key={person.id} person={person} allLocations={locations.data} />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Box>
  )
}
