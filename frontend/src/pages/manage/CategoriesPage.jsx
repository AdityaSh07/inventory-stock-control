import { useState } from 'react'
import { Link as RouterLink } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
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
import AddOutlined from '@mui/icons-material/AddOutlined'
import CategoryOutlined from '@mui/icons-material/CategoryOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import { api } from '../../api/client'
import CenteredSpinner from '../../components/CenteredSpinner'
import EmptyState from '../../components/EmptyState'
import LoadError from '../../components/LoadError'
import RenameDialog from '../../components/RenameDialog'
import { useApiData } from '../../hooks/useApiData'
import { useNotify } from '../../notify/NotifyContext'
import { formatDate } from '../../utils/format'

export default function CategoriesPage() {
  const notify = useNotify()
  const categories = useApiData('/categories')
  const [name, setName] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [renaming, setRenaming] = useState(null)

  const add = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const created = await api('/categories', { method: 'POST', body: { name } })
      setName('')
      notify(`Category "${created.name}" added`)
      categories.reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const rename = async (newName) => {
    await api(`/categories/${renaming.id}`, { method: 'PATCH', body: { name: newName } })
    notify('Category renamed')
    categories.reload()
  }

  const rows = categories.data ? [...categories.data].sort((a, b) => a.name.localeCompare(b.name)) : []

  return (
    <Card>
      <Box component="form" onSubmit={add} sx={{ display: 'flex', gap: 1.5, p: 2.5, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <TextField
          size="small"
          label="New category"
          placeholder="e.g. Safety equipment"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={Boolean(error)}
          helperText={error ?? 'Names must be unique (upper/lower case counts as the same)'}
          sx={{ flex: '1 1 260px', maxWidth: 420 }}
          slotProps={{ htmlInput: { maxLength: 100 } }}
        />
        <Button type="submit" variant="contained" startIcon={<AddOutlined />} loading={busy} disabled={!name.trim()}>
          Add category
        </Button>
      </Box>

      {categories.error && !categories.data && <LoadError error={categories.error} onRetry={categories.reload} sx={{ mx: 2.5, mb: 2 }} />}
      {!categories.data && !categories.error && <CenteredSpinner />}
      {categories.data?.length === 0 && (
        <EmptyState icon={CategoryOutlined} title="No categories yet">
          Every item belongs to a category, so add at least one before creating items.
        </EmptyState>
      )}
      {rows.length > 0 && (
        <TableContainer>
          <Table aria-label="Categories">
            <TableHead>
              <TableRow>
                <TableCell sx={{ pl: 2.5 }}>Name</TableCell>
                <TableCell>Added</TableCell>
                <TableCell align="right" sx={{ pr: 2.5 }}>
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((category) => (
                <TableRow key={category.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                  <TableCell sx={{ pl: 2.5, fontWeight: 600 }}>
                    <Link component={RouterLink} to={`/items?category_id=${category.id}`} underline="hover" color="text.primary">
                      {category.name}
                    </Link>
                  </TableCell>
                  <TableCell>{formatDate(category.created_at)}</TableCell>
                  <TableCell align="right" sx={{ pr: 2.5 }}>
                    <Tooltip title="Rename">
                      <IconButton onClick={() => setRenaming(category)} aria-label={`Rename ${category.name}`}>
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
        note="Item history keeps the name a category had at the time of each change."
        onSave={rename}
        onClose={() => setRenaming(null)}
      />
    </Card>
  )
}
