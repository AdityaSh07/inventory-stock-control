// Who is signed in, shared with every page. AuthProvider.jsx fills it in.
//
//   const { user, isManager, login, logout } = useAuth()
//
// user is undefined while the app is still checking the session, null when signed out,
// otherwise {id, email, full_name, role, is_active}.
import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

export function useAuth() {
  return useContext(AuthContext)
}
