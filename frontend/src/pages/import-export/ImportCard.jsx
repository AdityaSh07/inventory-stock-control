import { useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import DownloadOutlined from '@mui/icons-material/DownloadOutlined'
import InsertDriveFileOutlined from '@mui/icons-material/InsertDriveFileOutlined'
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined'
import { api } from '../../api/client'
import SectionCard from '../../components/SectionCard'
import { useNotify } from '../../notify/NotifyContext'
import { csvBlob, saveFile } from '../../utils/download'
import { formatNumber } from '../../utils/format'

const MAX_FILE_BYTES = 2 * 1024 * 1024 // same limit as the server

function fileSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function friendlyError(error) {
  if (error.status === 404 || error.status === 405) {
    return 'CSV import is not available on this server yet.'
  }
  return error.message
}

// The result of an import: how many rows were saved, and why each failed row was refused.
// Row numbers match the spreadsheet (the header is row 1).
function Report({ report }) {
  return (
    <Box sx={{ mt: 2.5 }}>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
        <Chip label={`${formatNumber(report.total_rows)} rows read`} variant="outlined" />
        <Chip label={`${formatNumber(report.imported)} imported`} color="success" />
        {report.failed > 0 && <Chip label={`${formatNumber(report.failed)} refused`} color="error" />}
      </Box>
      {report.failed > 0 ? (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            The rows below were not imported. Fix them and upload a file with only these rows; the others are already saved.
          </Typography>
          <TableContainer sx={{ maxHeight: 320, border: 1, borderColor: 'divider', borderRadius: 2 }}>
            <Table size="small" stickyHeader aria-label="Refused rows">
              <TableHead>
                <TableRow>
                  <TableCell>Row</TableCell>
                  <TableCell>SKU</TableCell>
                  <TableCell>Problem</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {report.errors.map((problem) => (
                  <TableRow key={`${problem.row}-${problem.error}`}>
                    <TableCell>{problem.row}</TableCell>
                    <TableCell>{problem.sku || '—'}</TableCell>
                    <TableCell>{problem.error}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      ) : (
        <Alert severity="success">Every row was imported.</Alert>
      )}
    </Box>
  )
}

// Upload one kind of CSV file: shows the expected columns, offers a template, checks the file
// before sending it, and shows the server's report.
export default function ImportCard({ title, subtitle, endpoint, columns, example, templateName, allowed, deniedReason, onImported }) {
  const notify = useNotify()
  const input = useRef(null)
  const [file, setFile] = useState(null)
  const [problem, setProblem] = useState(null)
  const [report, setReport] = useState(null)
  const [busy, setBusy] = useState(false)

  const choose = (event) => {
    const chosen = event.target.files[0]
    event.target.value = '' // choosing the same file again still counts as a change
    setReport(null)
    setProblem(null)
    if (!chosen) return
    if (!chosen.name.toLowerCase().endsWith('.csv')) {
      setProblem('Choose a .csv file. In Excel: File › Save As › "CSV UTF-8".')
      return
    }
    if (chosen.size > MAX_FILE_BYTES) {
      setProblem(`The file is ${fileSize(chosen.size)}; the limit is ${fileSize(MAX_FILE_BYTES)}. Split it into smaller files.`)
      return
    }
    setFile(chosen)
  }

  const upload = async () => {
    const form = new FormData()
    form.append('file', file)
    setBusy(true)
    setProblem(null)
    try {
      const result = await api(endpoint, { method: 'POST', form })
      setReport(result)
      setFile(null)
      notify(`${formatNumber(result.imported)} row${result.imported === 1 ? '' : 's'} imported`, result.failed ? 'warning' : 'success')
      onImported?.()
    } catch (e) {
      setProblem(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const downloadTemplate = () =>
    saveFile(csvBlob(columns.map((c) => c.name), [example]), templateName)

  return (
    <SectionCard title={title} subtitle={subtitle}>
      <Typography variant="overline" color="text.secondary">
        Columns
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
        {columns.map((column) => (
          <Tooltip key={column.name} title={column.help}>
            <Chip
              label={column.required ? column.name : `${column.name} (optional)`}
              size="small"
              variant={column.required ? 'filled' : 'outlined'}
              sx={{ fontFamily: 'monospace' }}
            />
          </Tooltip>
        ))}
      </Box>

      {!allowed ? (
        <Alert severity="info">{deniedReason}</Alert>
      ) : (
        <>
          <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={choose} />
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button variant="outlined" color="inherit" startIcon={<InsertDriveFileOutlined />} onClick={() => input.current.click()}>
              Choose file
            </Button>
            <Button variant="contained" startIcon={<UploadFileOutlined />} disabled={!file} loading={busy} onClick={upload}>
              Import
            </Button>
            <Button startIcon={<DownloadOutlined />} onClick={downloadTemplate} sx={{ ml: 'auto' }}>
              Template
            </Button>
          </Box>
          {file && (
            <Typography variant="body2" sx={{ mt: 1.5 }}>
              Ready: <strong>{file.name}</strong> ({fileSize(file.size)})
            </Typography>
          )}
        </>
      )}

      {problem && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {problem}
        </Alert>
      )}
      {report && <Report report={report} />}
    </SectionCard>
  )
}
