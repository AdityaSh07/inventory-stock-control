import { useState } from 'react'
import { BarChart } from '@mui/x-charts/BarChart'
import Box from '@mui/material/Box'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import BarChartOutlined from '@mui/icons-material/BarChartOutlined'
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined'
import TableRowsOutlined from '@mui/icons-material/TableRowsOutlined'
import SectionCard from '../../components/SectionCard'
import { chartColors } from '../../theme'
import { formatNumber, formatWeek } from '../../utils/format'

// Receipts and issues per week for the last 8 weeks (oldest first, this week last), as grouped
// bars with a legend and tooltips. The same numbers are available as a table.
export default function WeeklyMovementsCard({ weekly }) {
  const [view, setView] = useState('chart')
  const labels = weekly.map((week) => formatWeek(week.week_start))
  const thisWeek = weekly.at(-1)

  const viewSwitch = (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={view}
      onChange={(_event, next) => next && setView(next)}
      aria-label="Show as"
    >
      <Tooltip title="Chart">
        <ToggleButton value="chart" aria-label="Chart">
          <BarChartOutlined fontSize="small" />
        </ToggleButton>
      </Tooltip>
      <Tooltip title="Table">
        <ToggleButton value="table" aria-label="Table">
          <TableRowsOutlined fontSize="small" />
        </ToggleButton>
      </Tooltip>
    </ToggleButtonGroup>
  )

  return (
    <SectionCard
      title="Receipts and issues per week"
      subtitle="Number of movements in each of the last 8 weeks. Weeks start on Monday (IST)."
      action={viewSwitch}
    >
      {view === 'chart' ? (
        <Box sx={{ mx: -1 }}>
          <BarChart
            height={300}
            xAxis={[
              {
                scaleType: 'band',
                data: labels,
                categoryGapRatio: 0.45,
                barGapRatio: 0.15,
                valueFormatter: (value, context) => (context.location === 'tooltip' ? `Week of ${value}` : value),
              },
            ]}
            yAxis={[{ tickMinStep: 1 }]}
            series={[
              { id: 'receipts', label: 'Receipts', data: weekly.map((w) => w.receipts), color: chartColors.receipts },
              { id: 'issues', label: 'Issues', data: weekly.map((w) => w.issues), color: chartColors.issues },
            ]}
            borderRadius={4}
            grid={{ horizontal: true }}
            margin={{ top: 8, right: 8, bottom: 4, left: 0 }}
            slotProps={{
              tooltip: { trigger: 'axis' },
              legend: { position: { vertical: 'top', horizontal: 'end' } },
            }}
          />
        </Box>
      ) : (
        <Table size="small" aria-label="Receipts and issues per week">
          <TableHead>
            <TableRow>
              <TableCell>Week of</TableCell>
              <TableCell align="right">Receipts</TableCell>
              <TableCell align="right">Issues</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {weekly.map((week, index) => (
              <TableRow key={week.week_start}>
                <TableCell>
                  {labels[index]}
                  {index === weekly.length - 1 ? ' (this week)' : ''}
                </TableCell>
                <TableCell align="right">{formatNumber(week.receipts)}</TableCell>
                <TableCell align="right">{formatNumber(week.issues)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 1.5 }}
      >
        <ScheduleOutlined sx={{ fontSize: 18 }} />
        This week so far: {formatNumber(thisWeek.receipts)} receipt{thisWeek.receipts === 1 ? '' : 's'},{' '}
        {formatNumber(thisWeek.issues)} issue{thisWeek.issues === 1 ? '' : 's'}
      </Typography>
    </SectionCard>
  )
}
