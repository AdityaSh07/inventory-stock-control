import { Link as RouterLink } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutlineOutlined'
import EmptyState from '../../components/EmptyState'
import LoadError from '../../components/LoadError'
import SectionCard from '../../components/SectionCard'
import StatusChip from '../../components/StatusChip'
import { formatNumber } from '../../utils/format'

const SHOWN = 5

// How much of the reorder level is left: 0 = out of stock, 1 = exactly at the level.
function fillRatio(alert) {
  return alert.reorder_level === 0 ? 0 : Math.min(alert.on_hand / alert.reorder_level, 1)
}

// The open low-stock alerts, emptiest first.
export default function NeedsAttentionCard({ alerts, error, onRetry }) {
  const sorted = alerts ? [...alerts].sort((a, b) => fillRatio(a) - fillRatio(b)) : []

  return (
    <SectionCard
      title="Needs attention"
      subtitle="Open low-stock alerts, emptiest first"
      action={
        <Button component={RouterLink} to="/alerts" size="small">
          View all
        </Button>
      }
      noPadding
    >
      {error && <LoadError error={error} onRetry={onRetry} sx={{ mx: 2.5, mb: 2 }} />}
      {!alerts && !error && (
        <Box sx={{ px: 2.5 }}>
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} height={56} />
          ))}
        </Box>
      )}
      {alerts?.length === 0 && (
        <EmptyState icon={CheckCircleOutline} title="All stocked up">
          No item is at or below its reorder level right now.
        </EmptyState>
      )}
      {sorted.length > 0 && (
        <List disablePadding sx={{ pb: 1 }}>
          {sorted.slice(0, SHOWN).map((alert) => (
            <ListItemButton
              key={alert.item_id}
              component={RouterLink}
              to={`/items/${alert.item_id}`}
              sx={{ px: 2.5, py: 1.25, display: 'block' }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, flexGrow: 1 }} noWrap>
                  {alert.name}
                </Typography>
                <StatusChip item={alert} />
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 0.75 }}>
                <LinearProgress
                  variant="determinate"
                  value={fillRatio(alert) * 100}
                  color={alert.on_hand === 0 ? 'error' : 'warning'}
                  sx={{ flexGrow: 1, height: 6, borderRadius: 3 }}
                  aria-label={`${alert.name}: ${alert.on_hand} of reorder level ${alert.reorder_level}`}
                />
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                  {formatNumber(alert.on_hand)} / {formatNumber(alert.reorder_level)} {alert.unit}
                </Typography>
              </Box>
            </ListItemButton>
          ))}
        </List>
      )}
      {sorted.length > SHOWN && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, pb: 2 }}>
          and {sorted.length - SHOWN} more
        </Typography>
      )}
    </SectionCard>
  )
}
