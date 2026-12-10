// The number of open low-stock alerts, shown as a badge in the menu and on the bell.
//
//   const { count, refresh } = useAlertCount()
//
// Pages call refresh() after anything that can change it (a movement, a dismissal, an edit of
// the reorder level). It also refreshes by itself every minute, so alerts raised by other people
// show up without reloading the page.
import { createContext, useContext } from 'react'

export const AlertCountContext = createContext({ count: 0, refresh: () => {} })

export function useAlertCount() {
  return useContext(AlertCountContext)
}
