import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, onSignedOut } from '../api/client'
import { AuthContext } from './AuthContext'

// Checks the session once when the app opens (GET /auth/me; the cookies travel automatically),
// and offers login, register and logout to the pages.
export default function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined)

  useEffect(() => {
    onSignedOut(() => setUser(null)) // a request found the session over: show the login page
    let cancelled = false
    api('/auth/me').then(
      (me) => {
        if (!cancelled) setUser(me)
      },
      () => {
        if (!cancelled) setUser(null)
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (email, password) => {
    setUser(await api('/auth/login', { method: 'POST', body: { email, password } }))
  }, [])

  // Creates a staff account and signs in as it (that is what POST /auth/register does).
  const register = useCallback(async (fullName, email, password) => {
    setUser(
      await api('/auth/register', {
        method: 'POST',
        body: { full_name: fullName, email, password },
      }),
    )
  }, [])

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' })
    } finally {
      setUser(null)
    }
  }, [])

  const value = useMemo(
    () => ({ user, isManager: user?.role === 'manager', login, register, logout }),
    [user, login, register, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
