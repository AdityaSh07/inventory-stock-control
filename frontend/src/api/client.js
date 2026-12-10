// Every request to the server goes through api(). It:
//  - prefixes /api (forwarded to FastAPI; see vite.config.js),
//  - lets the browser send the auth cookies (the page never sees or stores a token),
//  - turns objects into JSON and JSON responses back into objects,
//  - renews an expired access token once (POST /auth/refresh) and repeats the request,
//  - reports "signed out" when the session has really ended,
//  - turns an error response into one readable message.

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// The sign-in calls themselves must never trigger a token refresh.
const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/register']

// The auth provider registers what to do when the session has ended (show the login page).
let handleSignedOut = () => {}
export function onSignedOut(handler) {
  handleSignedOut = handler
}

// Several requests can expire at the same moment: they share one refresh instead of racing.
let refreshing = null
function refreshAccessToken() {
  if (!refreshing) {
    refreshing = fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshing = null
      })
  }
  return refreshing
}

// The API answers errors as {"detail": "message"}, or for invalid input a list of problems.
async function readError(response) {
  try {
    const data = await response.json()
    if (typeof data.detail === 'string') {
      return data.detail
    }
    if (Array.isArray(data.detail)) {
      return data.detail
        .map((problem) => {
          const field = problem.loc.filter((part) => part !== 'body' && part !== 'query').join('.')
          return field ? `${field}: ${problem.msg}` : problem.msg
        })
        .join('; ')
    }
  } catch {
    // not JSON: use the generic message below
  }
  return `Request failed (${response.status})`
}

function withQuery(path, query) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, value)
    }
  }
  const text = params.toString()
  return text ? `${path}?${text}` : path
}

// api('/items', { query: { q: 'glove' } })              GET with a query string
// api('/items', { method: 'POST', body: { ... } })        JSON body
// api('/import/items', { method: 'POST', form: data })    file upload (FormData)
export async function api(path, { method = 'GET', body, form, query } = {}) {
  const url = '/api' + withQuery(path, query)
  const options = { method, credentials: 'same-origin', headers: {} }
  if (form) {
    options.body = form // the browser sets the multipart header itself
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(url, options)
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  }

  if (response.status === 401 && !NO_REFRESH.includes(path)) {
    if (await refreshAccessToken()) {
      response = await fetch(url, options)
    }
    if (response.status === 401) {
      handleSignedOut()
      throw new ApiError(401, 'Your session has ended. Please sign in again.')
    }
  }

  if (!response.ok) {
    throw new ApiError(response.status, await readError(response))
  }
  if (response.status === 204) {
    return null
  }
  const type = response.headers.get('Content-Type') ?? ''
  return type.includes('application/json') ? response.json() : response // e.g. a CSV download
}
