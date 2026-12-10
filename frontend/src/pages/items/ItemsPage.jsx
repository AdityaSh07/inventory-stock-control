import { useEffect, useRef, useState } from 'react'
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import FormControlLabel from '@mui/material/FormControlLabel'
import InputAdornment from '@mui/material/InputAdornment'
import LinearProgress from '@mui/material/LinearProgress'
import Link from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import Switch from '@mui/material/Switch'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TablePagination from '@mui/material/TablePagination'
import TableRow from '@mui/material/TableRow'
import TableSortLabel from '@mui/material/TableSortLabel'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import AddOutlined from '@mui/icons-material/AddOutlined'
import FilterAltOffOutlined from '@mui/icons-material/FilterAltOffOutlined'
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import { useAuth } from '../../auth/AuthContext'
import EmptyState from '../../components/EmptyState'
import LoadError from '../../components/LoadError'
import StatusChip from '../../components/StatusChip'
import { useApiData } from '../../hooks/useApiData'
import { formatNumber, formatQuantity } from '../../utils/format'
import ItemFormDialog from './ItemFormDialog'

const PAGE_SIZES = [10, 25, 50, 100]
const SORTS = ['name', 'on_hand', 'reorder_level']
const STATUSES = ['active', 'archived', 'all']

// The filters live in the address bar (?q=glove&low_stock=true&page=2), so a filtered list can
// be bookmarked or shared, and Back returns to the previous filter. Anything invalid in the
// address falls back to the default instead of causing an error.
function readFilters(searchParams) {
  const get = (key) => searchParams.get(key) ?? ''
  const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback)
  const id = (value) => (/^\d+$/.test(value) ? value : '')
  const page = Number(get('page'))
  return {
    q: get('q'),
    category_id: id(get('category_id')),
    location_id: id(get('location_id')),
    archived: pick(get('archived'), STATUSES, 'active'),
    low_stock: get('low_stock') === 'true',
    sort: pick(get('sort'), SORTS, 'name'),
    order: pick(get('order'), ['asc', 'desc'], 'asc'),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    page_size: pick(Number(get('page_size')), PAGE_SIZES, 25),
  }
}

// Typing searches after a short pause, not on every key.
function SearchField({ value, onSearch }) {
  const [draft, setDraft] = useState(null) // null: show the value from the address bar
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const change = (event) => {
    const text = event.target.value
    setDraft(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      onSearch(text)
      setDraft(null)
    }, 300)
  }

  return (
    <TextField
      size="small"
      label="Search"
      placeholder="Name or SKU"
      value={draft ?? value}
      onChange={change}
      sx={{ flex: '1 1 260px', maxWidth: 520 }}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchOutlined fontSize="small" />
            </InputAdornment>
          ),
        },
      }}
    />
  )
}

function SortableHeader({ field, label, filters, onSort, align = 'left' }) {
  const active = filters.sort === field
  return (
    <TableCell align={align} sortDirection={active ? filters.order : false}>
      <TableSortLabel
        active={active}
        direction={active ? filters.order : 'asc'}
        onClick={() => onSort(field, active && filters.order === 'asc' ? 'desc' : 'asc')}
      >
        {label}
      </TableSortLabel>
    </TableCell>
  )
}

export default function ItemsPage() {
  const { isManager } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = readFilters(searchParams)
  const [creating, setCreating] = useState(false)

  const categories = useApiData('/categories')
  const locations = useApiData('/locations')
  const list = useApiData(
    '/items',
    { ...filters, low_stock: filters.low_stock || undefined },
    { keepPrevious: true },
  )

  // Change some filters. Any change other than the page goes back to page 1.
  const update = (changes, { replace = false } = {}) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        for (const [key, value] of Object.entries(changes)) {
          if (value === '' || value === false || value === null) next.delete(key)
          else next.set(key, String(value))
        }
        if (!('page' in changes)) next.delete('page')
        return next
      },
      { replace },
    )
  }

  const filtered =
    filters.q || filters.category_id || filters.location_id || filters.low_stock || filters.archived !== 'active'
  // undefined until the lists load, or if the address names one that does not exist
  // (the server then answers "does not exist", shown above the table)
  const category = categories.data?.find((c) => String(c.id) === filters.category_id)
  const location = locations.data?.find((l) => String(l.id) === filters.location_id)
  const data = list.data
  const pastTheEnd = data && data.items.length === 0 && data.total > 0

  return (
    <Card>
      {/* row 1: search and actions; row 2: filters */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', px: 2.5, pt: 2.5, pb: 2 }}>
        <SearchField value={filters.q} onSearch={(q) => update({ q }, { replace: true })} />
        <Box sx={{ flexGrow: 1 }} />
        {filtered && (
          <Button
            color="inherit"
            startIcon={<FilterAltOffOutlined />}
            onClick={() => setSearchParams(new URLSearchParams())}
          >
            Clear filters
          </Button>
        )}
        {isManager && (
          <Button variant="contained" startIcon={<AddOutlined />} onClick={() => setCreating(true)}>
            New item
          </Button>
        )}
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', px: 2.5, pb: 2 }}>
        <TextField
          select
          size="small"
          label="Category"
          value={category ? filters.category_id : ''}
          onChange={(e) => update({ category_id: e.target.value })}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="">All categories</MenuItem>
          {(categories.data ?? []).map((c) => (
            <MenuItem key={c.id} value={String(c.id)}>
              {c.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Location"
          value={location ? filters.location_id : ''}
          onChange={(e) => update({ location_id: e.target.value })}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">All locations</MenuItem>
          {(locations.data ?? []).map((l) => (
            <MenuItem key={l.id} value={String(l.id)}>
              {l.name} ({l.code})
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Show"
          value={filters.archived}
          onChange={(e) => update({ archived: e.target.value === 'active' ? '' : e.target.value })}
          sx={{ minWidth: 140 }}
        >
          <MenuItem value="active">Active items</MenuItem>
          <MenuItem value="archived">Archived items</MenuItem>
          <MenuItem value="all">All items</MenuItem>
        </TextField>
        <FormControlLabel
          control={
            <Switch checked={filters.low_stock} onChange={(e) => update({ low_stock: e.target.checked })} />
          }
          label="At or below reorder level"
          sx={{ mr: 0, ml: 0.5 }}
        />
      </Box>

      {filters.location_id && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, pb: 1.5 }}>
          Showing items with stock at {location ? `${location.name} (${location.code})` : 'this location'}.
        </Typography>
      )}

      {list.error && <LoadError error={list.error} onRetry={list.reload} sx={{ mx: 2.5, mb: 2 }} />}

      <Box sx={{ height: 4 }}>{list.loading && <LinearProgress />}</Box>
      <TableContainer>
        <Table sx={{ minWidth: 760, opacity: list.loading && data ? 0.55 : 1, transition: 'opacity 0.2s' }}>
          <TableHead>
            <TableRow>
              <SortableHeader field="name" label="Item" filters={filters} onSort={(sort, order) => update({ sort, order })} />
              <TableCell>Category</TableCell>
              <SortableHeader
                field="on_hand"
                label="On hand (all locations)"
                align="right"
                filters={filters}
                onSort={(sort, order) => update({ sort, order })}
              />
              {filters.location_id && <TableCell align="right">At {location?.code ?? 'location'}</TableCell>}
              <SortableHeader
                field="reorder_level"
                label="Reorder level"
                align="right"
                filters={filters}
                onSort={(sort, order) => update({ sort, order })}
              />
              <TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {(data?.items ?? []).map((item) => (
              <TableRow
                key={item.id}
                hover
                onClick={() => navigate(`/items/${item.id}`)}
                sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}
              >
                <TableCell>
                  <Link
                    component={RouterLink}
                    to={`/items/${item.id}`}
                    underline="hover"
                    color="text.primary"
                    sx={{ fontWeight: 600 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {item.name}
                  </Link>
                  <Typography variant="caption" color="text.secondary" component="div">
                    {item.sku}
                  </Typography>
                </TableCell>
                <TableCell>{item.category_name}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>
                  {formatQuantity(item.on_hand, item.unit)}
                </TableCell>
                {filters.location_id && (
                  <TableCell align="right">{formatQuantity(item.location_on_hand ?? 0, item.unit)}</TableCell>
                )}
                <TableCell align="right">{formatNumber(item.reorder_level)}</TableCell>
                <TableCell>
                  <StatusChip item={item} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {data && data.total === 0 && (
        <EmptyState
          icon={Inventory2Outlined}
          title={filtered ? 'No items match these filters' : 'No items yet'}
          action={
            filtered ? (
              <Button onClick={() => setSearchParams(new URLSearchParams())}>Clear filters</Button>
            ) : isManager ? (
              <Button variant="contained" startIcon={<AddOutlined />} onClick={() => setCreating(true)}>
                Add the first item
              </Button>
            ) : null
          }
        >
          {filtered ? 'Try a different search or remove a filter.' : 'Items appear here once a manager adds them.'}
        </EmptyState>
      )}
      {pastTheEnd && (
        <EmptyState title="This page is past the last result" action={<Button onClick={() => update({ page: '' })}>Go to page 1</Button>} />
      )}

      {data && data.total > 0 && (
        <TablePagination
          component="div"
          count={data.total}
          page={pastTheEnd ? 0 : filters.page - 1}
          rowsPerPage={filters.page_size}
          rowsPerPageOptions={PAGE_SIZES}
          onPageChange={(_e, page) => update({ page: page + 1 })}
          onRowsPerPageChange={(e) => update({ page_size: Number(e.target.value) })}
        />
      )}

      {isManager && (
        <ItemFormDialog
          open={creating}
          categories={categories.data ?? []}
          onClose={() => setCreating(false)}
          onSaved={(item) => navigate(`/items/${item.id}`)}
        />
      )}
    </Card>
  )
}
