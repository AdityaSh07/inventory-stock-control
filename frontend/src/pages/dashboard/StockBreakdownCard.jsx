import { Link as RouterLink } from 'react-router'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import LinearProgress from '@mui/material/LinearProgress'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import Typography from '@mui/material/Typography'
import SectionCard from '../../components/SectionCard'
import { formatNumber, formatQuantity } from '../../utils/format'

// Stock per location or per category. Each row shows how many active items are in stock there,
// a bar for that number as a share of all active items, and the quantities per unit (adding
// pieces to kilograms would give a meaningless number, so each unit has its own total).
// Clicking a row opens the item list filtered to it.
export default function StockBreakdownCard({ title, subtitle, rows, activeItems, linkFor, codeFor }) {
  return (
    <SectionCard title={title} subtitle={subtitle} noPadding>
      {rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, pb: 2.5 }}>
          Nothing to show yet.
        </Typography>
      ) : (
        <List disablePadding sx={{ pb: 1 }}>
          {rows.map((row) => {
            const share = activeItems ? (row.items_in_stock / activeItems) * 100 : 0
            const code = codeFor?.(row)
            return (
              <ListItemButton
                key={linkFor(row)}
                component={RouterLink}
                to={linkFor(row)}
                sx={{ px: 2.5, py: 1.25, display: 'block' }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                    {row.name}
                  </Typography>
                  {code && <Chip label={code} size="small" variant="outlined" sx={{ height: 20, fontSize: 11 }} />}
                  <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto', whiteSpace: 'nowrap' }}>
                    {formatNumber(row.items_in_stock)} of {formatNumber(activeItems)} items
                  </Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  value={share}
                  color="primary"
                  sx={{ height: 6, borderRadius: 3, my: 0.75, bgcolor: 'action.hover' }}
                  aria-label={`${row.name}: ${row.items_in_stock} of ${activeItems} active items in stock`}
                />
                <Typography variant="caption" color="text.secondary">
                  {row.quantities.length
                    ? row.quantities.map((q) => formatQuantity(q.on_hand, q.unit)).join(' · ')
                    : 'No stock'}
                </Typography>
              </ListItemButton>
            )
          })}
        </List>
      )}
    </SectionCard>
  )
}
