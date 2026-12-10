import { useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import Inventory2 from '@mui/icons-material/Inventory2'
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import { useAuth } from '../../auth/AuthContext'
import CenteredSpinner from '../../components/CenteredSpinner'
import { darkGradient } from '../../theme'

const PASSWORD_MIN_LENGTH = 8 // same rule as the server (backend/app/schemas.py)

function PasswordField({ value, onChange, autoComplete, helperText }) {
  const [visible, setVisible] = useState(false)
  return (
    <TextField
      label="Password"
      type={visible ? 'text' : 'password'}
      value={value}
      onChange={onChange}
      autoComplete={autoComplete}
      helperText={helperText}
      required
      fullWidth
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                onClick={() => setVisible((v) => !v)}
                edge="end"
                aria-label={visible ? 'Hide password' : 'Show password'}
              >
                {visible ? <VisibilityOffOutlined /> : <VisibilityOutlined />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  )
}

// Sign in, or create an account. A new account is always staff with no locations: a manager
// assigns locations afterwards (Manage > Staff & access).
export default function LoginPage() {
  const { user, login, register } = useAuth()
  const location = useLocation()
  const [mode, setMode] = useState('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  if (user === undefined) {
    return <CenteredSpinner fullPage />
  }
  if (user) {
    // signed in (or just signed in): continue to the page the person was trying to open
    return <Navigate to={location.state?.from?.pathname ?? '/'} replace />
  }

  const switchMode = (_event, next) => {
    setMode(next)
    setError(null)
  }

  const submit = async (event) => {
    event.preventDefault()
    setError(null)
    if (mode === 'register' && password.length < PASSWORD_MIN_LENGTH) {
      setError(`The password needs at least ${PASSWORD_MIN_LENGTH} characters.`)
      return
    }
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register(fullName, email, password)
      }
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        p: 2,
        background: 'linear-gradient(180deg, #2b2b30 0, #2b2b30 42vh, #f0f2f5 42vh)',
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 420, overflow: 'visible' }}>
        <Box
          sx={{
            mx: 2,
            mt: -3,
            mb: 1,
            py: 3,
            borderRadius: 3,
            textAlign: 'center',
            color: '#fff',
            backgroundImage: darkGradient,
            boxShadow: '0 6px 16px rgba(0, 0, 0, 0.25)',
          }}
        >
          <Inventory2 sx={{ fontSize: 34, mb: 0.5 }} />
          <Typography variant="h5" component="h1">
            Stock Control
          </Typography>
          <Typography variant="body2" sx={{ opacity: 0.8 }}>
            Inventory across all your locations
          </Typography>
        </Box>

        <Tabs value={mode} onChange={switchMode} variant="fullWidth" sx={{ px: 2 }}>
          <Tab label="Sign in" value="login" />
          <Tab label="Create account" value="register" />
        </Tabs>

        <Box component="form" onSubmit={submit} sx={{ p: 3, display: 'grid', gap: 2 }}>
          {mode === 'register' && (
            <TextField
              label="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
              required
              fullWidth
            />
          )}
          <TextField
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            fullWidth
            autoFocus
          />
          <PasswordField
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            helperText={mode === 'register' ? `At least ${PASSWORD_MIN_LENGTH} characters` : undefined}
          />
          {mode === 'register' && (
            <Alert severity="info" variant="outlined">
              New accounts are staff accounts. A manager then gives you access to your locations.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <Button type="submit" variant="contained" size="large" loading={busy} fullWidth>
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </Button>
        </Box>
      </Card>
    </Box>
  )
}
