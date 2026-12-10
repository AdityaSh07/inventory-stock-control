import { useRouteError } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import ErrorOutlineOutlined from '@mui/icons-material/ErrorOutlineOutlined'
import EmptyState from '../components/EmptyState'

// Shown instead of a blank screen if a page crashes while drawing. The details go to the
// browser console for whoever is debugging.
export default function RouteErrorPage() {
  const error = useRouteError()
  console.error(error)
  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Card sx={{ maxWidth: 480, width: '100%' }}>
        <EmptyState
          icon={ErrorOutlineOutlined}
          title="Something went wrong"
          action={
            <Button variant="contained" onClick={() => window.location.assign('/')}>
              Reload the app
            </Button>
          }
        >
          This page ran into a problem. Reloading usually fixes it; nothing you saved is lost.
        </EmptyState>
      </Card>
    </Box>
  )
}
