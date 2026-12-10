import { useState } from 'react'
import { Link as RouterLink } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import AddOutlined from '@mui/icons-material/AddOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import WarehouseOutlined from '@mui/icons-material/WarehouseOutlined'
import { api } from '../../api/client'
import CenteredSpinner from '../../components/CenteredSpinner'
import EmptyState from '../../components/EmptyState'
import LoadError from '../../components/LoadError'
import RenameDialog from '../../components/RenameDialog'
import { useApiData } from '../../hooks/useApiData'
import { useNotify } from '../../notify/NotifyContext'
import { formatDate } from '../../utils/format'

const CODE_PATTERN = /^[A-Z0-9-]+$/ // same rule as the server

// The staff assigned to one location (managers can act everywhere, so they are not listed).
function AssignedStaff({ locationId }) {
  const { data, error } = useApiData(`/locations/${locationId}/users`)
  if (error) return <Typography variant="body2" color="error">Could not load</Typography>
  if (!data) return <Typography variant="body2" color="text.secondary">…</Typography>
  if (data.length === 0) return <Typography variant="body2" color="text.secondary">No staff yet</Typography>
  return (
    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
      {data.map((person) => (
        <Chip key={person.id} label={person.full_name} size="small" variant="outlined" />
      ))}
    </Box>
  )
}

export default function LocationsPage() {
  const notify = useNotify()
  const locations = useApiData('/locations')
  const [values, setValues] = useState({ name: '', code: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [renaming, setRenaming] = useState(null)

  const codeProblem = values.code && !CODE_PATTERN.test(values.code.trim())

  const add = async (event) => {
    event.preventDefault()
    if (codeProblem) return
    setBusy(true)
    setError(null)
    try {
      const created = await api('/locations', { method: 'POST', body: values })
      setValues({ name: '', code: '' })
      notify(`Location ${created.code} added`)
      locations.reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const rename = async (newName) => {
    await api(`/locations/${renaming.id}`, { method: 'PATCH', body: { name: newName } })
    notify('Location renamed')
    locations.reload()
  }

  const rows = locations.data ? [...locations.data].sort((a, b) => a.name.localeCompare(b.name)) : []

  return (
    <Card>
      <Box component="form" onSubmit={add} sx={{ display: 'flex', gap: 1.5, p: 2.5, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <TextField
          size="small"
          label="Name"
          placeholder="e.g. Main warehouse"
          value={values.name}
          onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
          required
          error={Boolean(error)}
          helperText={error ?? ' '}
          sx={{ flex: '1 1 240px', maxWidth: 360 }}
          slotProps={{ htmlInput: { maxLength: 100 } }}
        />
        <TextField
          size="small"
          label="Code"
          placeholder="e.g. WH"
          value={values.code}
          onChange={(e) => setValues((v) => ({ ...v, code: e.target.value.toUpperCase() }))}
          required
          error={Boolean(codeProblem)}
          helperText={codeProblem ? 'Letters, digits and dashes only' : 'Short, used in CSV files; cannot change later'}
          sx={{ flex: '0 1 220px' }}
          slotProps={{ htmlInput: { maxLength: 20 } }}
        />
        <Button
          type="submit"
          variant="contained"
          startIcon={<AddOutlined />}
          loading={busy}
          disabled={!values.name.trim() || !values.code.trim()}
        >
          Add location
        </Button>
      </Box>

      {locations.error && !locations.data && <LoadError error={locations.error} onRetry={locations.reload} sx={{ mx: 2.5, mb: 2 }} />}
      {!locations.data && !locations.error && <CenteredSpinner />}
      {locations.data?.length === 0 && (
        <EmptyState icon={WarehouseOutlined} title="No locations yet">
          Add the warehouses, stores or sites where stock is kept.
        </EmptyState>
      )}
      {rows.length > 0 && (
        <TableContainer>
          <Table sx={{ minWidth: 640 }} aria-label="Locations">
            <TableHead>
              <TableRow>
                <TableCell sx={{ pl: 2.5 }}>Name</TableCell>
                <TableCell>Code</TableCell>
                <TableCell>Assigned staff</TableCell>
                <TableCell>Added</TableCell>
                <TableCell align="right" sx={{ pr: 2.5 }}>
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((location) => (
                <TableRow key={location.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                  <TableCell sx={{ pl: 2.5, fontWeight: 600 }}>
                    <Link component={RouterLink} to={`/items?location_id=${location.id}`} underline="hover" color="text.primary">
                      {location.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Chip label={location.code} size="small" sx={{ fontFamily: 'monospace' }} />
                  </TableCell>
                  <TableCell>
                    <AssignedStaff locationId={location.id} />
                  </TableCell>
                  <TableCell>{formatDate(location.created_at)}</TableCell>
                  <TableCell align="right" sx={{ pr: 2.5 }}>
                    <Tooltip title="Rename">
                      <IconButton onClick={() => setRenaming(location)} aria-label={`Rename ${location.name}`}>
                        <EditOutlined fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <RenameDialog
        open={renaming !== null}
        title={`Rename ${renaming?.name ?? ''}`}
        initial={renaming?.name ?? ''}
        maxLength={100}
        note={renaming ? `The code ${renaming.code} stays the same, because CSV files refer to it.` : null}
        onSave={rename}
        onClose={() => setRenaming(null)}
      />
    </Card>
  )
}
