import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Grid from '@mui/material/Grid'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import Typography from '@mui/material/Typography'
import CheckOutlined from '@mui/icons-material/CheckOutlined'
import DownloadOutlined from '@mui/icons-material/DownloadOutlined'
import { useAlertCount } from '../../alerts/AlertCountContext'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import SectionCard from '../../components/SectionCard'
import { useNotify } from '../../notify/NotifyContext'
import { filenameFrom, saveFile } from '../../utils/download'
import { APP_TIME_ZONE } from '../../utils/format'
import ImportCard from './ImportCard'

const ITEM_COLUMNS = [
  { name: 'sku', required: true, help: 'Unique code: letters, digits, dot, dash, underscore' },
  { name: 'name', required: true, help: 'Item name' },
  { name: 'description', required: false, help: 'Free text, can be left empty' },
  { name: 'unit', required: true, help: 'e.g. pcs, box, kg' },
  { name: 'reorder_level', required: true, help: 'Whole number, 0 or more' },
  { name: 'category', required: true, help: 'Category NAME (not upper/lower case sensitive). It must exist already.' },
]

const RECEIPT_COLUMNS = [
  { name: 'sku', required: true, help: 'SKU of an existing, active item' },
  { name: 'location', required: true, help: 'Location CODE, e.g. WH' },
  { name: 'quantity', required: true, help: 'Whole number above 0' },
  { name: 'note', required: false, help: 'e.g. supplier delivery note number' },
]

const RULES = [
  'The first row holds the column names; columns can be in any order.',
  'Save from Excel as "CSV UTF-8". Up to 5,000 rows and 2 MB per file.',
  'Each row is checked with the same rules as the forms in this app.',
  'Good rows are saved; refused rows are listed with their row number, as in Excel.',
  'A column the app does not know, or a missing required column, refuses the whole file.',
]

function ExportCard() {
  const notify = useNotify()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)

  const download = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const response = await api('/export/stock')
      // en-CA writes dates as YYYY-MM-DD
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(new Date())
      saveFile(await response.blob(), filenameFrom(response, `stock-${today}.csv`))
      notify('Stock report downloaded')
    } catch (e) {
      setProblem(e.status === 404 ? 'CSV export is not available on this server yet.' : e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionCard title="Export current stock" subtitle="One row per item per location, zeros included, archived items marked.">
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Columns: sku, name, category, unit, location_code, location_name, on_hand, status. Opens directly in Excel.
      </Typography>
      <Button variant="contained" startIcon={<DownloadOutlined />} loading={busy} onClick={download}>
        Download stock CSV
      </Button>
      {problem && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {problem}
        </Alert>
      )}
    </SectionCard>
  )
}

export default function ImportExportPage() {
  const { isManager } = useAuth()
  const { refresh: refreshAlertCount } = useAlertCount()

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, lg: 6 }}>
        <ImportCard
          title="Import items"
          subtitle="Add many new items at once, e.g. when setting up."
          endpoint="/import/items"
          columns={ITEM_COLUMNS}
          example={['GLV-NIT-M', 'Nitrile gloves, size M', 'Box of 100', 'box', '20', 'Safety']}
          templateName="items-template.csv"
          allowed={isManager}
          deniedReason="Only managers can import items."
        />
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <ImportCard
          title="Import receipts"
          subtitle="Record a delivery of many items in one go."
          endpoint="/import/receipts"
          columns={RECEIPT_COLUMNS}
          example={['GLV-NIT-M', 'WH', '50', 'Delivery note 4471']}
          templateName="receipts-template.csv"
          allowed
          onImported={refreshAlertCount}
        />
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <ExportCard />
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <SectionCard title="How CSV files are read">
          <List dense disablePadding>
            {RULES.map((rule) => (
              <ListItem key={rule} disableGutters alignItems="flex-start">
                <ListItemIcon sx={{ minWidth: 30, mt: 0.5 }}>
                  <CheckOutlined fontSize="small" />
                </ListItemIcon>
                <ListItemText primary={rule} />
              </ListItem>
            ))}
          </List>
          {!isManager && (
            <Box sx={{ mt: 1 }}>
              <Alert severity="info" variant="outlined">
                You can import receipts only for the locations you are assigned to; rows for other locations are refused.
              </Alert>
            </Box>
          )}
        </SectionCard>
      </Grid>
    </Grid>
  )
}
