import { useState } from 'react'
import { Link as RouterLink } from 'react-router'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import Link from '@mui/material/Link'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutlineOutlined'
import NotificationsOffOutlined from '@mui/icons-material/NotificationsOffOutlined'
import { useAlertCount } from '../../alerts/AlertCountContext'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import CenteredSpinner from '../../components/CenteredSpinner'
import EmptyState from '../../components/EmptyState'
import LoadError from '../../components/LoadError'
import StatusChip from '../../components/StatusChip'
import { useApiData } from '../../hooks/useApiData'
import { useNotify } from '../../notify/NotifyContext'
import { formatNumber, formatQuantity } from '../../utils/format'

// Items whose total on hand is at or below their reorder level, not archived and not dismissed.
// Managers can dismiss one; it comes back by itself if the stock goes above the level and then
// falls again (docs/decisions.md, decisions 10 and 11).
export default function AlertsPage() {
  const { isManager } = useAuth()
  const notify = useNotify()
  const { refresh: refreshAlertCount } = useAlertCount()
  const alerts = useApiData('/alerts')
  const [dismissing, setDismissing] = useState(null) // item id while its request runs

  const dismiss = async (alert) => {
    setDismissing(alert.item_id)
    try {
      await api(`/alerts/${alert.item_id}/dismiss`, { method: 'POST' })
      notify(`Alert for ${alert.name} dismissed`)
      alerts.reload()
      refreshAlertCount()
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setDismissing(null)
    }
  }

  if (alerts.error && !alerts.data) {
    return <LoadError error={alerts.error} onRetry={alerts.reload} />
  }
  if (!alerts.data) {
    return <CenteredSpinner />
  }
  const rows = [...alerts.data].sort((a, b) => a.on_hand - a.reorder_level - (b.on_hand - b.reorder_level))

  return (
    <Box sx={{ display: 'grid', gap: 3 }}>
      <Alert severity="info" variant="outlined" sx={{ bgcolor: 'background.paper' }}>
        An item appears here when its total stock across all locations is at or below its reorder level.
        {isManager
          ? ' Dismissing hides the alert until the stock goes back above the level; if it falls again, the alert returns.'
          : ' A manager can dismiss an alert once it is being dealt with.'}
      </Alert>

      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={CheckCircleOutline} title="No open alerts">
            Every active item is above its reorder level, or its alert has been dismissed.
          </EmptyState>
        ) : (
          <TableContainer>
            <Table sx={{ minWidth: 720 }} aria-label="Low-stock alerts">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ pl: 2.5 }}>Item</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell align="right">On hand</TableCell>
                  <TableCell align="right">Reorder level</TableCell>
                  <TableCell align="right">To clear the alert</TableCell>
                  <TableCell>Status</TableCell>
                  {isManager && <TableCell align="right" sx={{ pr: 2.5 }} />}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((alert) => (
                  <TableRow key={alert.item_id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                    <TableCell sx={{ pl: 2.5 }}>
                      <Link component={RouterLink} to={`/items/${alert.item_id}`} underline="hover" color="text.primary" sx={{ fontWeight: 600 }}>
                        {alert.name}
                      </Link>
                      <Typography variant="caption" color="text.secondary" component="div">
                        {alert.sku}
                      </Typography>
                    </TableCell>
                    <TableCell>{alert.category_name}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      {formatQuantity(alert.on_hand, alert.unit)}
                    </TableCell>
                    <TableCell align="right">{formatNumber(alert.reorder_level)}</TableCell>
                    <TableCell align="right">
                      {/* the alert clears once the total is ABOVE the level */}
                      receive {formatQuantity(alert.reorder_level - alert.on_hand + 1, alert.unit)}
                    </TableCell>
                    <TableCell>
                      <StatusChip item={alert} />
                    </TableCell>
                    {isManager && (
                      <TableCell align="right" sx={{ pr: 2.5 }}>
                        <Button
                          size="small"
                          variant="outlined"
                          color="inherit"
                          startIcon={<NotificationsOffOutlined />}
                          loading={dismissing === alert.item_id}
                          disabled={dismissing !== null && dismissing !== alert.item_id}
                          onClick={() => dismiss(alert)}
                        >
                          Dismiss
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Box>
  )
}
