import { Link as RouterLink } from 'react-router'
import Grid from '@mui/material/Grid'
import Link from '@mui/material/Link'
import DateRangeOutlined from '@mui/icons-material/DateRangeOutlined'
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined'
import SwapHorizOutlined from '@mui/icons-material/SwapHorizOutlined'
import WarningAmberOutlined from '@mui/icons-material/WarningAmberOutlined'
import { useAlertCount } from '../../alerts/AlertCountContext'
import CenteredSpinner from '../../components/CenteredSpinner'
import LoadError from '../../components/LoadError'
import StatCard from '../../components/StatCard'
import { useApiData } from '../../hooks/useApiData'
import { formatNumber } from '../../utils/format'
import NeedsAttentionCard from './NeedsAttentionCard'
import StockBreakdownCard from './StockBreakdownCard'
import WeeklyMovementsCard from './WeeklyMovementsCard'

// Everything from GET /dashboard (one request), plus the open alerts from GET /alerts.
export default function DashboardPage() {
  const dashboard = useApiData('/dashboard')
  const alerts = useApiData('/alerts')
  const { count: openAlerts } = useAlertCount()

  if (dashboard.error && !dashboard.data) {
    return <LoadError error={dashboard.error} onRetry={dashboard.reload} />
  }
  if (!dashboard.data) {
    return <CenteredSpinner />
  }
  const { headline, weekly, by_location: byLocation, by_category: byCategory } = dashboard.data
  const low = headline.at_or_below_reorder

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <StatCard
          icon={Inventory2Outlined}
          label="Active items"
          value={formatNumber(headline.active_items)}
          footer={
            <Link component={RouterLink} to="/items" underline="hover" color="inherit">
              Not archived · open the item list
            </Link>
          }
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <StatCard
          icon={WarningAmberOutlined}
          label="Low-stock items"
          value={formatNumber(low)}
          footer={
            low === 0 ? (
              'Every item is above its reorder level'
            ) : (
              <Link component={RouterLink} to="/items?low_stock=true" underline="hover" color="inherit">
                At or below reorder level
                {low > openAlerts ? ` · ${formatNumber(low - openAlerts)} dismissed` : ''}
              </Link>
            )
          }
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <StatCard
          icon={SwapHorizOutlined}
          label="Movements today"
          value={formatNumber(headline.movements_today)}
          footer="All kinds, since midnight (IST)"
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <StatCard
          icon={DateRangeOutlined}
          label="Items moved this week"
          value={formatNumber(headline.items_moved_this_week)}
          footer="Different items, since Monday (IST)"
        />
      </Grid>

      <Grid size={{ xs: 12, lg: 8 }}>
        <WeeklyMovementsCard weekly={weekly} />
      </Grid>
      <Grid size={{ xs: 12, lg: 4 }}>
        <NeedsAttentionCard alerts={alerts.data} error={alerts.error} onRetry={alerts.reload} />
      </Grid>

      <Grid size={{ xs: 12, md: 6 }}>
        <StockBreakdownCard
          title="Stock by location"
          subtitle="Active items with stock above zero at each location"
          rows={byLocation}
          activeItems={headline.active_items}
          linkFor={(row) => `/items?location_id=${row.location_id}`}
          codeFor={(row) => row.code}
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <StockBreakdownCard
          title="Stock by category"
          subtitle="Active items with stock above zero in each category"
          rows={byCategory}
          activeItems={headline.active_items}
          linkFor={(row) => `/items?category_id=${row.category_id}`}
        />
      </Grid>
    </Grid>
  )
}
