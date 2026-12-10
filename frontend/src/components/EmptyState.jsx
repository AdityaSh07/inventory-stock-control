import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

// Shown where a list has nothing in it, so the page explains itself instead of looking broken.
export default function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <Box sx={{ textAlign: 'center', py: 5, px: 2 }}>
      {Icon && (
        <Box
          aria-hidden
          sx={{
            width: 56,
            height: 56,
            mx: 'auto',
            mb: 1.5,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            bgcolor: 'action.hover',
            color: 'text.secondary',
          }}
        >
          <Icon />
        </Box>
      )}
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {children && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 420, mx: 'auto' }}>
          {children}
        </Typography>
      )}
      {action && <Box sx={{ mt: 2 }}>{action}</Box>}
    </Box>
  )
}
