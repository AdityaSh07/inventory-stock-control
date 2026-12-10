import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'

// A request failed: say why, and offer to try again.
export default function LoadError({ error, onRetry, sx }) {
  return (
    <Alert
      severity="error"
      sx={sx}
      action={
        onRetry && (
          <Button color="inherit" size="small" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    >
      {error.message}
    </Alert>
  )
}
