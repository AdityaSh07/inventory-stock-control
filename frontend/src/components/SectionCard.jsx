import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import Typography from '@mui/material/Typography'

// A white card with a title row (title, optional subtitle, optional buttons on the right).
// noPadding is for tables, which reach the card's edges.
export default function SectionCard({ title, subtitle, action, noPadding = false, children, sx }) {
  return (
    <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column', ...sx }}>
      {(title || action) && (
        <Box
          sx={{
            px: 2.5,
            pt: 2.25,
            pb: noPadding ? 1.5 : 0.5,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 2,
            flexWrap: 'wrap',
          }}
        >
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            {title && (
              <Typography variant="h6" component="h2">
                {title}
              </Typography>
            )}
            {subtitle && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                {subtitle}
              </Typography>
            )}
          </Box>
          {action}
        </Box>
      )}
      <Box sx={{ flexGrow: 1, ...(noPadding ? {} : { px: 2.5, pt: 1.5, pb: 2.5 }) }}>{children}</Box>
    </Card>
  )
}
