import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import LinearProgress from '@mui/material/LinearProgress'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import SectionCard from '../../components/SectionCard'
import { formatQuantity } from '../../utils/format'

// On hand at every location (zeros included, from GET /items/{id}/stock), each with its share
// of the total, and the total across locations.
export default function StockByLocationCard({ stock, unit }) {
  return (
    <SectionCard title="Stock by location" subtitle="Worked out from every movement recorded" noPadding>
      <Table size="small" aria-label="Stock by location">
        <TableHead>
          <TableRow>
            <TableCell sx={{ pl: 2.5 }}>Location</TableCell>
            <TableCell sx={{ width: '35%' }}>Share</TableCell>
            <TableCell align="right" sx={{ pr: 2.5 }}>
              On hand
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {stock.locations.map((row) => {
            const share = stock.total ? (row.on_hand / stock.total) * 100 : 0
            return (
              <TableRow key={row.location_id}>
                <TableCell sx={{ pl: 2.5, color: row.on_hand ? 'text.primary' : 'text.secondary' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {row.name}
                    <Chip label={row.code} size="small" variant="outlined" sx={{ height: 20, fontSize: 11 }} />
                  </Box>
                </TableCell>
                <TableCell>
                  <LinearProgress
                    variant="determinate"
                    value={share}
                    sx={{ height: 6, borderRadius: 3, bgcolor: 'action.hover' }}
                    aria-label={`${row.name}: ${Math.round(share)}% of the total`}
                  />
                </TableCell>
                <TableCell
                  align="right"
                  sx={{ pr: 2.5, fontWeight: row.on_hand ? 600 : 400, color: row.on_hand ? 'text.primary' : 'text.secondary' }}
                >
                  {formatQuantity(row.on_hand, unit)}
                </TableCell>
              </TableRow>
            )
          })}
          <TableRow>
            <TableCell sx={{ pl: 2.5, fontWeight: 700, borderBottom: 0 }} colSpan={2}>
              Total
            </TableCell>
            <TableCell align="right" sx={{ pr: 2.5, fontWeight: 700, borderBottom: 0 }}>
              {formatQuantity(stock.total, unit)}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </SectionCard>
  )
}
