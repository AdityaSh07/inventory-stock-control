import { useEffect, useMemo } from 'react'
import { useApiData } from '../hooks/useApiData'
import { AlertCountContext } from './AlertCountContext'

const REFRESH_EVERY_MS = 60_000

export default function AlertCountProvider({ children }) {
  const { data, reload } = useApiData('/alerts/count')

  useEffect(() => {
    const timer = setInterval(reload, REFRESH_EVERY_MS)
    return () => clearInterval(timer)
  }, [reload])

  const value = useMemo(() => ({ count: data?.count ?? 0, refresh: reload }), [data, reload])
  return <AlertCountContext.Provider value={value}>{children}</AlertCountContext.Provider>
}
