import { useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import Chip from '@mui/material/Chip'
import Grid from '@mui/material/Grid'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import ArchiveOutlined from '@mui/icons-material/ArchiveOutlined'
import ArrowBackOutlined from '@mui/icons-material/ArrowBackOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import EventOutlined from '@mui/icons-material/EventOutlined'
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined'
import SearchOffOutlined from '@mui/icons-material/SearchOffOutlined'
import SwapVertOutlined from '@mui/icons-material/SwapVertOutlined'
import TuneOutlined from '@mui/icons-material/TuneOutlined'
import UnarchiveOutlined from '@mui/icons-material/UnarchiveOutlined'
import { useAlertCount } from '../../alerts/AlertCountContext'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import CenteredSpinner from '../../components/CenteredSpinner'
import ConfirmDialog from '../../components/ConfirmDialog'
import EmptyState from '../../components/EmptyState'
import LoadError from '../../components/LoadError'
import StatCard from '../../components/StatCard'
import StatusChip from '../../components/StatusChip'
import { useApiData } from '../../hooks/useApiData'
import { useNotify } from '../../notify/NotifyContext'
import { formatDate, formatDateTime, formatNumber, formatQuantity, formatRelative } from '../../utils/format'
import ItemFormDialog from './ItemFormDialog'
import ItemTimeline from './ItemTimeline'
import MovementForm from './MovementForm'
import MovementHistory from './MovementHistory'
import StockByLocationCard from './StockByLocationCard'

function NotFound() {
  return (
    <Card>
      <EmptyState
        icon={SearchOffOutlined}
        title="Item not found"
        action={
          <Button component={RouterLink} to="/items" startIcon={<ArrowBackOutlined />}>
            Back to items
          </Button>
        }
      >
        It may have been typed wrong in the address bar.
      </EmptyState>
    </Card>
  )
}

function reorderFooter(total, level, unit) {
  if (total > level) return `${formatQuantity(total - level, unit)} above the level`
  if (total === level) return 'Exactly at the level: needs attention'
  return `${formatQuantity(level - total, unit)} below the level: needs attention`
}

// One item: details, stock per location, recording movements, movement history and timeline.
export default function ItemPage() {
  const { itemId } = useParams()
  const validId = /^\d+$/.test(itemId)
  const base = validId ? `/items/${itemId}` : null
  const { user, isManager } = useAuth()
  const notify = useNotify()
  const { refresh: refreshAlertCount } = useAlertCount()

  const item = useApiData(base)
  const stock = useApiData(base && `${base}/stock`)
  const movements = useApiData(base && `${base}/movements`)
  const timeline = useApiData(base && `${base}/timeline`)
  const categories = useApiData('/categories')
  const locations = useApiData('/locations')
  const myLocations = useApiData(`/users/${user.id}/locations`)

  const [tab, setTab] = useState('history')
  const [editing, setEditing] = useState(false)
  const [archiving, setArchiving] = useState(false)

  if (!validId || item.error?.status === 404) {
    return <NotFound />
  }
  const firstError = [item, stock, movements, timeline, locations, myLocations].find((r) => r.error && !r.data)
  if (firstError) {
    return <LoadError error={firstError.error} onRetry={firstError.reload} />
  }
  if (!item.data || !stock.data || !movements.data || !locations.data || !myLocations.data) {
    return <CenteredSpinner />
  }

  const it = item.data
  const total = stock.data.total
  const category = categories.data?.find((c) => c.id === it.category_id)
  const lastMovement = movements.data.at(-1)
  const placesWithStock = stock.data.locations.filter((row) => row.on_hand > 0).length

  const afterMovement = () => {
    stock.reload()
    movements.reload()
    refreshAlertCount()
  }
  const afterEdit = () => {
    item.reload()
    timeline.reload()
    refreshAlertCount() // a new reorder level can raise or clear the alert
  }
  const archiveOrRestore = async () => {
    const action = it.archived_at ? 'restore' : 'archive'
    await api(`${base}/${action}`, { method: 'POST' })
    notify(it.archived_at ? 'Item restored' : 'Item archived')
    afterEdit()
  }

  return (
    <Grid container spacing={3}>
      <Grid size={12}>
        <Card sx={{ p: { xs: 2, sm: 2.5 } }}>
          <Button component={RouterLink} to="/items" startIcon={<ArrowBackOutlined />} size="small" color="inherit" sx={{ mb: 1 }}>
            All items
          </Button>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 2 }}>
            <Box sx={{ flexGrow: 1, minWidth: 240 }}>
              <Typography variant="h5" component="h2">
                {it.name}
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                <Chip label={`SKU ${it.sku}`} size="small" variant="outlined" />
                <Chip label={category?.name ?? 'Category'} size="small" variant="outlined" />
                <Chip label={`Unit: ${it.unit}`} size="small" variant="outlined" />
                <StatusChip item={{ ...it, on_hand: total }} />
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, whiteSpace: 'pre-wrap', maxWidth: 760 }}>
                {it.description || 'No description.'}
              </Typography>
            </Box>
            {isManager && (
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button variant="outlined" color="inherit" startIcon={<EditOutlined />} onClick={() => setEditing(true)}>
                  Edit
                </Button>
                <Button
                  variant="outlined"
                  color="inherit"
                  startIcon={it.archived_at ? <UnarchiveOutlined /> : <ArchiveOutlined />}
                  onClick={() => setArchiving(true)}
                >
                  {it.archived_at ? 'Restore' : 'Archive'}
                </Button>
              </Box>
            )}
          </Box>
          {it.archived_at && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              Archived on {formatDateTime(it.archived_at)}. It is hidden from the item list and alerts, and no stock can
              move until it is restored. Its history is kept.
            </Alert>
          )}
        </Card>
      </Grid>

      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <StatCard
          icon={Inventory2Outlined}
          label="On hand, all locations"
          value={formatQuantity(total, it.unit)}
          footer={`At ${placesWithStock} of ${stock.data.locations.length} locations`}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <StatCard
          icon={TuneOutlined}
          label="Reorder level"
          value={formatNumber(it.reorder_level)}
          footer={reorderFooter(total, it.reorder_level, it.unit)}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <StatCard
          icon={SwapVertOutlined}
          label="Movements"
          value={formatNumber(movements.data.length)}
          footer={lastMovement ? `Last one ${formatRelative(lastMovement.created_at)}` : 'None recorded yet'}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
        <StatCard
          icon={EventOutlined}
          label="Added"
          value={<Box component="span" sx={{ fontSize: '1.4rem' }}>{formatDate(it.created_at)}</Box>}
          footer={`Details last changed ${formatRelative(it.updated_at)}`}
        />
      </Grid>

      <Grid size={{ xs: 12, lg: 5 }}>
        <StockByLocationCard stock={stock.data} unit={it.unit} />
      </Grid>
      <Grid size={{ xs: 12, lg: 7 }}>
        <MovementForm
          item={it}
          stockRows={stock.data.locations}
          myLocations={myLocations.data}
          isManager={isManager}
          onRecorded={afterMovement}
        />
      </Grid>

      <Grid size={12}>
        <Card>
          <Tabs value={tab} onChange={(_e, next) => setTab(next)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider', mb: 2 }}>
            <Tab label={`Movement history (${movements.data.length})`} value="history" />
            <Tab label="Timeline and notes" value="timeline" />
          </Tabs>
          {tab === 'history' ? (
            <MovementHistory movements={movements.data} locations={locations.data} unit={it.unit} />
          ) : timeline.data ? (
            <ItemTimeline itemId={it.id} entries={timeline.data} onAdded={timeline.reload} />
          ) : timeline.error ? (
            <LoadError error={timeline.error} onRetry={timeline.reload} sx={{ mx: 2.5, mb: 2.5 }} />
          ) : (
            <CenteredSpinner />
          )}
        </Card>
      </Grid>

      {isManager && (
        <>
          <ItemFormDialog
            open={editing}
            item={it}
            categories={categories.data ?? []}
            onClose={() => setEditing(false)}
            onSaved={(saved) => {
              if (saved !== it) notify('Changes saved')
              afterEdit()
            }}
          />
          <ConfirmDialog
            open={archiving}
            title={it.archived_at ? `Restore ${it.name}?` : `Archive ${it.name}?`}
            confirmLabel={it.archived_at ? 'Restore' : 'Archive'}
            onConfirm={archiveOrRestore}
            onClose={() => setArchiving(false)}
          >
            {it.archived_at
              ? 'It comes back to the item list and alerts, and stock can move again.'
              : total > 0
                ? `It still has ${formatQuantity(total, it.unit)} in stock. Archiving hides it from the item list and alerts and stops movements; the stock and history are kept and it can be restored.`
                : 'It will be hidden from the item list and alerts, and no stock can move. The history is kept and it can be restored.'}
          </ConfirmDialog>
        </>
      )}
    </Grid>
  )
}
