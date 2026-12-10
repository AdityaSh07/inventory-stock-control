// Loads data from the API for a component and reloads it when the path or query changes.
//
//   const { data, error, loading, reload } = useApiData('/items', { q: 'glove' })
//
// - data:    the response (undefined until the first answer arrives)
// - error:   an ApiError if the request failed, otherwise null
// - loading: true while a request is on its way
// - reload:  fetch again, e.g. after recording a movement
//
// Pass null as the path to wait (nothing is fetched). While a new request runs, the previous data
// stays visible if it was for the same path and query (a reload), so the page does not flash
// empty. With keepPrevious, it also stays while the query changes (e.g. paging through a table).
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'

export function useApiData(path, query, { keepPrevious = false } = {}) {
  const queryText = JSON.stringify(query ?? {})
  const target = path === null ? null : `${path}?${queryText}`
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState({ target: null, version: -1, data: undefined, error: null })

  useEffect(() => {
    if (path === null) {
      return undefined
    }
    let cancelled = false // set when the path changes or the page closes before the answer
    const requested = { target: `${path}?${queryText}`, version }
    api(path, { query: JSON.parse(queryText) }).then(
      (data) => {
        if (!cancelled) setResult({ ...requested, data, error: null })
      },
      (error) => {
        // a failed reload keeps the data already on screen
        if (!cancelled) {
          setResult((previous) => ({
            ...requested,
            data: previous.target === requested.target ? previous.data : undefined,
            error,
          }))
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [path, queryText, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])

  const sameTarget = result.target === target
  return {
    data: sameTarget || keepPrevious ? result.data : undefined,
    error: sameTarget ? result.error : null,
    loading: target !== null && (!sameTarget || result.version !== version),
    reload,
  }
}
