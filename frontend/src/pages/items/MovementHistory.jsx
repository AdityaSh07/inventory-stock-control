import { useState } from 'react'
import Chip from '@mui/material/Chip'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TablePagination from '@mui/material/TablePagination'
import TableRow from '@mui/material/TableRow'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import SwapVertOutlined from '@mui/icons-material/SwapVertOutlined'
import EmptyState from '../../components/EmptyState'
import { formatDateTime, formatNumber, formatRelative } from '../../utils/format'
import { MOVEMENT_KINDS, totalChange } from '../../utils/stockStatus'

const PAGE_SIZE = 10

function signed(n) {
  if (n > 0) return `+${formatNumber(n)}`
  if (n < 0) return `−${formatNumber(-n)}`
  return '0'
}

// The API lists movements oldest first: add up the change to the total as we go, then put the
// newest first.
function withRunningTotal(movements) {
  const rows = []
  let total = 0
  for (const movement of movements) {
    total += totalChange(movement)
    rows.push({ ...movement, totalAfter: total })
  }
  return rows.reverse()
}

// Every movement of the item, newest first, with the total on hand after each one: the ledger
// read top to bottom explains exactly how the current stock came about.
export default function MovementHistory({ movements, locations, unit }) {
  const [page, setPage] = useState(0)
  const codeOf = (id) => locations.find((l) => l.id === id)?.code ?? `#${id}`
  const nameOf = (id) => locations.find((l) => l.id === id)?.name ?? ''

  if (movements.length === 0) {
    return (
      <EmptyState icon={SwapVertOutlined} title="No movements yet">
        Stock starts at zero. Record the first receipt to bring some in.
      </EmptyState>
    )
  }

  const rows = withRunningTotal(movements)

  return (
    <>
      <TableContainer>
        <Table size="small" sx={{ minWidth: 820 }} aria-label="Movement history">
          <TableHead>
            <TableRow>
              <TableCell sx={{ pl: 2.5 }}>When</TableCell>
              <TableCell>Type</TableCell>
              <TableCell align="right">Change</TableCell>
              <TableCell>Where</TableCell>
              <TableCell>By</TableCell>
              <TableCell>Reason / note</TableCell>
              <TableCell align="right" sx={{ pr: 2.5 }}>
                Total after
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((m) => {
              const kind = MOVEMENT_KINDS[m.kind] ?? { label: m.kind, color: 'default' }
              return (
                <TableRow key={m.id} hover>
                  <TableCell sx={{ pl: 2.5, whiteSpace: 'nowrap' }}>
                    <Tooltip title={formatDateTime(m.created_at)}>
                      <span>{formatRelative(m.created_at)}</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Chip label={kind.label} color={kind.color} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                    {m.kind === 'transfer' ? `${formatNumber(m.quantity)} moved` : `${signed(totalChange(m))} ${unit}`}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title={m.to_location_id ? `${nameOf(m.location_id)} → ${nameOf(m.to_location_id)}` : nameOf(m.location_id)}>
                      <span>
                        {codeOf(m.location_id)}
                        {m.to_location_id ? ` → ${codeOf(m.to_location_id)}` : ''}
                      </span>
                    </Tooltip>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{m.created_by_name}</TableCell>
                  <TableCell sx={{ maxWidth: 280 }}>
                    {m.reason && (
                      <Typography variant="body2">
                        <strong>Reason:</strong> {m.reason}
                      </Typography>
                    )}
                    {m.note && (
                      <Typography variant="body2" color="text.secondary">
                        {m.note}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right" sx={{ pr: 2.5, whiteSpace: 'nowrap' }}>
                    {formatNumber(m.totalAfter)} {unit}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        count={rows.length}
        page={Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1))}
        rowsPerPage={PAGE_SIZE}
        rowsPerPageOptions={[PAGE_SIZE]}
        onPageChange={(_event, next) => setPage(next)}
      />
    </>
  )
}
