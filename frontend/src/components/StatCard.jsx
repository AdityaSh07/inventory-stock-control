import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import Divider from '@mui/material/Divider'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { darkGradient } from '../theme'

// One headline number, as in the design: a dark icon tile, the label and value on the right,
// and a footer line under a divider. value undefined shows a placeholder while loading.
export default function StatCard({ icon: Icon, label, value, footer, tileBackground = darkGradient }) {
  return (
    <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, p: 2.25, pb: 1.5 }}>
        <Box
          aria-hidden
          sx={{
            width: 56,
            height: 56,
            flexShrink: 0,
            borderRadius: 2.5,
            display: 'grid',
            placeItems: 'center',
            color: '#fff',
            background: tileBackground,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.18)',
          }}
        >
          <Icon />
        </Box>
        <Box sx={{ flexGrow: 1, textAlign: 'right', minWidth: 0 }}>
          <Typography variant="body2" color="text.secondary">
            {label}
          </Typography>
          <Typography variant="h4" component="p" sx={{ lineHeight: 1.25 }}>
            {value === undefined ? <Skeleton width={64} sx={{ ml: 'auto' }} /> : value}
          </Typography>
        </Box>
      </Box>
      <Divider sx={{ mx: 2.25, mt: 'auto' }} />
      <Box sx={{ px: 2.25, py: 1.5, typography: 'body2', color: 'text.secondary' }}>{footer}</Box>
    </Card>
  )
}
