// Short messages at the bottom of the screen ("Movement recorded").
//
//   const notify = useNotify()
//   notify('Item created')               // green
//   notify('Could not save', 'error')     // red
import { createContext, useContext } from 'react'

export const NotifyContext = createContext(() => {})

export function useNotify() {
  return useContext(NotifyContext)
}
