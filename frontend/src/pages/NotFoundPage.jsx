import { Link as RouterLink } from 'react-router'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import SearchOffOutlined from '@mui/icons-material/SearchOffOutlined'
import EmptyState from '../components/EmptyState'

export default function NotFoundPage() {
  return (
    <Card>
      <EmptyState
        icon={SearchOffOutlined}
        title="Page not found"
        action={
          <Button component={RouterLink} to="/" variant="contained">
            Go to the dashboard
          </Button>
        }
      >
        The address may be mistyped, or the page has moved.
      </EmptyState>
    </Card>
  )
}
