import { NavLink } from 'react-router'
import Avatar from '@mui/material/Avatar'
import Badge from '@mui/material/Badge'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Divider from '@mui/material/Divider'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import ListSubheader from '@mui/material/ListSubheader'
import Typography from '@mui/material/Typography'
import LogoutOutlined from '@mui/icons-material/LogoutOutlined'
import Inventory2 from '@mui/icons-material/Inventory2'
import { useAlertCount } from '../alerts/AlertCountContext'
import { useAuth } from '../auth/AuthContext'
import { darkGradient } from '../theme'
import { initials } from '../utils/format'
import { MAIN_LINKS, MANAGE_LINKS } from './navigation'

// The link of the page you are on gets the dark gradient, as in the design. NavLink marks it with
// the class "active" by itself.
const linkStyle = {
  borderRadius: 2,
  mb: 0.5,
  py: 1,
  color: 'text.primary',
  '& .MuiListItemIcon-root': { minWidth: 40, color: 'text.secondary' },
  '&.active': {
    backgroundImage: darkGradient,
    color: '#fff',
    boxShadow: '0 4px 10px rgba(0, 0, 0, 0.18)',
    '& .MuiListItemIcon-root': { color: '#fff' },
  },
}

function MenuLink({ link, alertCount, onNavigate }) {
  const Icon = link.icon
  return (
    <ListItemButton component={NavLink} to={link.to} end={link.end} onClick={onNavigate} sx={linkStyle}>
      <ListItemIcon>
        {link.showAlertCount ? (
          <Badge badgeContent={alertCount} color="error" max={99}>
            <Icon fontSize="small" />
          </Badge>
        ) : (
          <Icon fontSize="small" />
        )}
      </ListItemIcon>
      <ListItemText primary={link.label} slotProps={{ primary: { fontSize: 14.5, fontWeight: 500 } }} />
    </ListItemButton>
  )
}

export default function Sidebar({ onNavigate }) {
  const { user, isManager, logout } = useAuth()
  const { count } = useAlertCount()

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2.5, py: 2.5 }}>
        <Box
          aria-hidden
          sx={{
            width: 36,
            height: 36,
            borderRadius: 2,
            display: 'grid',
            placeItems: 'center',
            color: '#fff',
            backgroundImage: darkGradient,
          }}
        >
          <Inventory2 fontSize="small" />
        </Box>
        <Typography variant="subtitle1" component="p" sx={{ fontWeight: 700 }}>
          Stock Control
        </Typography>
      </Box>
      <Divider sx={{ mx: 2 }} />

      <Box component="nav" aria-label="Main" sx={{ flexGrow: 1, overflowY: 'auto', px: 1.5, pt: 1.5 }}>
        <List disablePadding>
          {MAIN_LINKS.map((link) => (
            <MenuLink key={link.to} link={link} alertCount={count} onNavigate={onNavigate} />
          ))}
        </List>
        {isManager && (
          <List
            disablePadding
            subheader={
              <ListSubheader
                disableSticky
                sx={{ bgcolor: 'transparent', fontSize: 11.5, fontWeight: 700, letterSpacing: '0.08em', lineHeight: 3 }}
              >
                MANAGE
              </ListSubheader>
            }
          >
            {MANAGE_LINKS.map((link) => (
              <MenuLink key={link.to} link={link} onNavigate={onNavigate} />
            ))}
          </List>
        )}
      </Box>

      <Divider sx={{ mx: 2 }} />
      <Box sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
          <Avatar sx={{ width: 38, height: 38, fontSize: 15, backgroundImage: darkGradient }}>
            {initials(user.full_name)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
              {user.full_name}
            </Typography>
            <Chip
              label={isManager ? 'Manager' : 'Staff'}
              size="small"
              variant="outlined"
              sx={{ height: 20, fontSize: 11, mt: 0.25 }}
            />
          </Box>
        </Box>
        <Button fullWidth variant="outlined" color="inherit" startIcon={<LogoutOutlined />} onClick={logout}>
          Log out
        </Button>
      </Box>
    </Box>
  )
}
