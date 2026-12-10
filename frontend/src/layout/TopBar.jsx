import { useState } from 'react'
import { Link as RouterLink, useMatches, useNavigate } from 'react-router'
import Badge from '@mui/material/Badge'
import Box from '@mui/material/Box'
import Breadcrumbs from '@mui/material/Breadcrumbs'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Link from '@mui/material/Link'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import HomeOutlined from '@mui/icons-material/HomeOutlined'
import MenuOutlined from '@mui/icons-material/MenuOutlined'
import NotificationsOutlined from '@mui/icons-material/NotificationsOutlined'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import { useAlertCount } from '../alerts/AlertCountContext'

// Breadcrumbs and page title (from the "crumb" each route declares in App.jsx), a search box that
// opens the item list, and the alert bell.
export default function TopBar({ onOpenMenu }) {
  const matches = useMatches()
  const navigate = useNavigate()
  const { count } = useAlertCount()
  const [search, setSearch] = useState('')

  const crumbs = matches.filter((match) => match.handle?.crumb)
  const title = crumbs.at(-1)?.handle.crumb ?? 'Dashboard'

  const submitSearch = (event) => {
    event.preventDefault()
    const text = search.trim()
    navigate(text ? `/items?q=${encodeURIComponent(text)}` : '/items')
    setSearch('')
  }

  return (
    <Box
      component="header"
      sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 3, minHeight: 64 }}
    >
      <IconButton onClick={onOpenMenu} sx={{ display: { md: 'none' } }} aria-label="Open menu" edge="start">
        <MenuOutlined />
      </IconButton>

      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Breadcrumbs aria-label="Breadcrumb" sx={{ fontSize: 14 }}>
          <Link component={RouterLink} to="/" color="text.secondary" sx={{ display: 'flex' }} aria-label="Dashboard">
            <HomeOutlined sx={{ fontSize: 18 }} />
          </Link>
          {crumbs.map((match, index) =>
            index === crumbs.length - 1 ? (
              <Typography key={match.id} color="text.primary" sx={{ fontSize: 14 }}>
                {match.handle.crumb}
              </Typography>
            ) : (
              <Link
                key={match.id}
                component={RouterLink}
                to={match.pathname}
                color="text.secondary"
                underline="hover"
              >
                {match.handle.crumb}
              </Link>
            ),
          )}
        </Breadcrumbs>
        <Typography variant="h6" component="h1" sx={{ fontSize: '1.15rem', mt: 0.25 }}>
          {title}
        </Typography>
      </Box>

      <Box component="form" role="search" onSubmit={submitSearch} sx={{ width: { xs: '100%', sm: 260 }, order: { xs: 3, sm: 0 } }}>
        <TextField
          size="small"
          fullWidth
          placeholder="Search items by name or SKU"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          sx={{ bgcolor: 'background.paper', borderRadius: 1 }}
          slotProps={{
            htmlInput: { 'aria-label': 'Search items' },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlined fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>

      <Tooltip title={count ? `${count} open low-stock alert${count === 1 ? '' : 's'}` : 'No open alerts'}>
        <IconButton component={RouterLink} to="/alerts" aria-label="Low-stock alerts">
          <Badge badgeContent={count} color="error" max={99}>
            <NotificationsOutlined />
          </Badge>
        </IconButton>
      </Tooltip>
    </Box>
  )
}
