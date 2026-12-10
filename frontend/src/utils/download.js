// Save data as a file in the browser's downloads.
export function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

// One CSV cell: quoted when it contains a comma, quote or line break.
function cell(value) {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

// A CSV file from a header and rows. Starts with a byte-order mark so Excel reads it as UTF-8.
export function csvBlob(header, rows) {
  const lines = [header, ...rows].map((row) => row.map(cell).join(','))
  return new Blob(['﻿' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' })
}

// The file name the server suggests (Content-Disposition: attachment; filename="x.csv").
export function filenameFrom(response, fallback) {
  const header = response.headers.get('Content-Disposition') ?? ''
  const match = header.match(/filename="?([^";]+)"?/i)
  return match ? match[1] : fallback
}
