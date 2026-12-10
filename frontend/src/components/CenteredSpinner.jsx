import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'

export default function CenteredSpinner({ fullPage = false }) {
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', minHeight: fullPage ? '100vh' : 240 }}>
      <CircularProgress color="inherit" aria-label="Loading" />
    </Box>
  )
}
