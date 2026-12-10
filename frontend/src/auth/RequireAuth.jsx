import { Navigate, useLocation } from 'react-router'
import LockOutlined from '@mui/icons-material/LockOutlined'
import Card from '@mui/material/Card'
import CenteredSpinner from '../components/CenteredSpinner'
import EmptyState from '../components/EmptyState'
import { useAuth } from './AuthContext'

// Wraps pages that need a signed-in user. Signed out: go to the login page, remembering where
// you were going. managerOnly: staff see an explanation instead of the page.
// The server checks every request again; this only decides what to show.
export default function RequireAuth({ managerOnly = false, children }) {
  const { user, isManager } = useAuth()
  const location = useLocation()

  if (user === undefined) {
    return <CenteredSpinner fullPage />
  }
  if (user === null) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  if (managerOnly && !isManager) {
    return (
      <Card>
        <EmptyState icon={LockOutlined} title="Managers only">
          This page is for managers. Ask a manager if you need something changed here.
        </EmptyState>
      </Card>
    )
  }
  return children
}
