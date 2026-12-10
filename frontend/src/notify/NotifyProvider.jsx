import { useCallback, useState } from 'react'
import Alert from '@mui/material/Alert'
import Snackbar from '@mui/material/Snackbar'
import { NotifyContext } from './NotifyContext'

export default function NotifyProvider({ children }) {
  // key makes a second message replace the first one instead of being lost
  const [message, setMessage] = useState(null)

  const notify = useCallback((text, severity = 'success') => {
    setMessage({ text, severity, key: Date.now() })
  }, [])

  const close = (_event, reason) => {
    if (reason !== 'clickaway') setMessage(null)
  }

  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <Snackbar
        key={message?.key}
        open={message !== null}
        autoHideDuration={4000}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        {message ? (
          <Alert severity={message.severity} variant="filled" onClose={close} sx={{ minWidth: 280 }}>
            {message.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </NotifyContext.Provider>
  )
}
